import { NextRequest, NextResponse } from 'next/server';
import { addCreditsToUser, calculateMicroActionCost, checkAndDeductCredits } from '@/lib/credits';
import { checkRateLimit } from '@/lib/rate-limit';
import { createServerSupabase } from '@/lib/supabase-server';
import type { DetailedInsight, TimestampedActionItem } from '@/types';

type AskMode = 'summary' | 'actions';

function normalizeTimestamp(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeInsights(value: unknown): DetailedInsight[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => {
      const record = typeof item === 'object' && item !== null ? (item as Record<string, unknown>) : null;
      const title = typeof record?.title === 'string' ? record.title.trim() : '';
      const description = typeof record?.description === 'string' ? record.description.trim() : '';
      const timestamp = normalizeTimestamp(record?.timestamp);

      if (!title || !description) return null;
      return { title, description, timestamp };
    })
    .filter((item): item is DetailedInsight => Boolean(item))
    .slice(0, 4);
}

function normalizeActionItems(value: unknown): TimestampedActionItem[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => {
      const record = typeof item === 'object' && item !== null ? (item as Record<string, unknown>) : null;
      const text = typeof record?.text === 'string' ? record.text.trim() : '';
      const timestamp = normalizeTimestamp(record?.timestamp);

      if (!text) return null;
      return { text, timestamp };
    })
    .filter((item): item is TimestampedActionItem => Boolean(item))
    .slice(0, 5);
}

async function refundAskCharge(userId: string, reason: string, metadata: Record<string, unknown>) {
  const refund = await addCreditsToUser(userId, 1, reason, metadata);
  if (!refund.ok) {
    console.error('Failed to refund Ask AI credit:', refund.error);
  }
}

export async function POST(request: NextRequest) {
  let chargedUserId: string | null = null;

  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rateLimit = checkRateLimit({
      key: `nexus-ask:${user.id}`,
      limit: 20,
      windowMs: 5 * 60 * 1000,
    });

    if (!rateLimit.ok) {
      return NextResponse.json(
        { error: 'Too many Ask AI requests. Please wait a moment and try again.' },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const nexusId = typeof body?.nexusId === 'string' ? body.nexusId.trim() : '';
    const question = typeof body?.question === 'string' ? body.question.trim() : '';
    const mode: AskMode = body?.mode === 'actions' ? 'actions' : 'summary';

    if (!nexusId || !question) {
      return NextResponse.json({ error: 'Missing nexusId or question.' }, { status: 400 });
    }

    const { data: nexus, error: nexusError } = await supabase
      .from('nexus')
      .select('id, title, source, transcript, summary')
      .eq('id', nexusId)
      .eq('user_id', user.id)
      .single();

    if (nexusError || !nexus) {
      return NextResponse.json({ error: 'Nexus not found.' }, { status: 404 });
    }

    const transcript = typeof nexus.transcript === 'string' ? nexus.transcript.trim() : '';
    const summary = typeof nexus.summary === 'string' ? nexus.summary.trim() : '';
    const context = transcript || summary;

    if (!context) {
      return NextResponse.json(
        { error: 'This Nexus does not have enough context for Ask AI yet.' },
        { status: 400 }
      );
    }

    const cost = calculateMicroActionCost();
    const charge = await checkAndDeductCredits(user.id, cost, 'ask_nexus_ai', {
      nexusId,
      mode,
    });

    if (!charge.ok) {
      return NextResponse.json(
        {
          error: charge.error,
          creditsRequired: charge.creditsRequired,
          creditsAvailable: charge.creditsAvailable,
        },
        { status: charge.status }
      );
    }

    chargedUserId = user.id;

    const geminiKey = process.env.GEMINI_API_KEY;
    if (!geminiKey) {
      await refundAskCharge(user.id, 'ask_nexus_ai_refund', {
        nexusId,
        mode,
        reason: 'missing_gemini_key',
      });

      return NextResponse.json(
        { error: 'Ask AI is temporarily unavailable. Your credit was refunded.' },
        { status: 503 }
      );
    }

    const prompt =
      mode === 'actions'
        ? `You are helping a user extract actionable follow-ups from a Nexus transcript.

The source title is "${nexus.title}" and the source type is "${nexus.source ?? 'unknown'}".
The user request is: "${question}".

Rules:
- Answer in the same language as the user request whenever possible.
- Use only the transcript/context provided below.
- Return 2 to 5 action items that directly answer the request.
- Every action item must include:
  - "text": one concise actionable task
  - "timestamp": the most relevant supporting timestamp in [MM:SS] format when available
- Include a short "summary" sentence explaining what you found.
- If timestamps are unavailable, use an empty string.

Transcript/context:
${context.slice(0, 16000)}`
        : `You are helping a user explore a Nexus transcript more deeply.

The source title is "${nexus.title}" and the source type is "${nexus.source ?? 'unknown'}".
The user request is: "${question}".

Rules:
- Answer in the same language as the user request whenever possible.
- Use only the transcript/context provided below.
- Return 1 to 3 focused detailed insights that directly answer the request.
- Every detailed insight must include:
  - "title": a short label
  - "description": one concise explanatory sentence
  - "timestamp": the most relevant supporting timestamp in [MM:SS] format when available
- Include a short "summary" sentence explaining what you found.
- If timestamps are unavailable, use an empty string.

Transcript/context:
${context.slice(0, 16000)}`;

    const payload = {
      contents: [
        {
          role: 'user',
          parts: [{ text: prompt }],
        },
      ],
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 2048,
        thinkingConfig: { thinkingBudget: 0 },
        responseMimeType: 'application/json',
        responseSchema:
          mode === 'actions'
            ? {
                type: 'OBJECT',
                properties: {
                  summary: { type: 'STRING' },
                  actionItems: {
                    type: 'ARRAY',
                    items: {
                      type: 'OBJECT',
                      properties: {
                        text: { type: 'STRING' },
                        timestamp: { type: 'STRING' },
                      },
                      required: ['text', 'timestamp'],
                    },
                  },
                },
                required: ['summary', 'actionItems'],
              }
            : {
                type: 'OBJECT',
                properties: {
                  summary: { type: 'STRING' },
                  insights: {
                    type: 'ARRAY',
                    items: {
                      type: 'OBJECT',
                      properties: {
                        title: { type: 'STRING' },
                        description: { type: 'STRING' },
                        timestamp: { type: 'STRING' },
                      },
                      required: ['title', 'description', 'timestamp'],
                    },
                  },
                },
                required: ['summary', 'insights'],
              },
      },
    };

    const models = ['gemini-2.5-flash', 'gemini-3-flash-preview'];
    let rawText = '';
    let providerError = '';

    for (const model of models) {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );

      if (response.status === 503) {
        providerError = 'provider_busy';
        continue;
      }

      if (!response.ok) {
        providerError = await response.text();
        continue;
      }

      const data = await response.json();
      rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      if (rawText) break;
    }

    if (!rawText) {
      await refundAskCharge(user.id, 'ask_nexus_ai_refund', {
        nexusId,
        mode,
        reason: providerError || 'empty_ai_response',
      });

      return NextResponse.json(
        { error: 'Ask AI could not complete your request right now. Your credit was refunded.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText);
    const summaryText = typeof parsed?.summary === 'string' ? parsed.summary.trim() : '';

    if (mode === 'actions') {
      return NextResponse.json({
        summary: summaryText,
        actionItems: normalizeActionItems(parsed?.actionItems),
      });
    }

    return NextResponse.json({
      summary: summaryText,
      insights: normalizeInsights(parsed?.insights),
    });
  } catch (error) {
    if (chargedUserId) {
      await refundAskCharge(chargedUserId, 'ask_nexus_ai_refund', {
        reason: 'route_exception',
      });
    }

    console.error('nexus ask error:', error);
    return NextResponse.json(
      { error: 'Ask AI failed before we could finish the response. Your credit was refunded.' },
      { status: 500 }
    );
  }
}
