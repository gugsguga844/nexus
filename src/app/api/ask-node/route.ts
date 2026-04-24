import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { calculateMicroActionCost, checkAndDeductCredits } from '@/lib/credits';
import { checkRateLimit } from '@/lib/rate-limit';

export async function POST(request: NextRequest) {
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
      key: `ask-node:${user.id}`,
      limit: 30,
      windowMs: 5 * 60 * 1000,
    });
    if (!rateLimit.ok) {
      return NextResponse.json({ error: 'Too many Ask AI requests. Please wait a moment and try again.' }, { status: 429 });
    }

    const body = await request.json().catch(() => null);
    const nodeLabel = typeof body?.nodeLabel === 'string' ? body.nodeLabel : '';
    const parentLabel = typeof body?.parentLabel === 'string' ? body.parentLabel : undefined;
    const question = typeof body?.question === 'string' ? body.question.trim() : '';
    const rootLabel = typeof body?.rootLabel === 'string' ? body.rootLabel.trim() : '';
    const topicLabels = Array.isArray(body?.topicLabels)
      ? body.topicLabels
          .map((x: unknown) => (typeof x === 'string' ? x.trim() : ''))
          .filter(Boolean)
          .slice(0, 16)
      : [];

    if (!nodeLabel || !question) {
      return NextResponse.json({ error: 'Missing nodeLabel or question' }, { status: 400 });
    }

    const cost = calculateMicroActionCost();
    const charge = await checkAndDeductCredits(user.id, cost, 'ask_node_ai');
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

    const geminiKey = process.env.GEMINI_API_KEY;
    if (!geminiKey) {
      return NextResponse.json({
        answer: `Here is a quick take on "${question.slice(0, 80)}" related to "${nodeLabel.slice(0, 60)}".`,
        children: [],
      });
    }

    const contextHint = parentLabel
      ? `Parent topic: "${parentLabel}". Node topic: "${nodeLabel}".`
      : `Node topic: "${nodeLabel}".`;

    const mapHint = rootLabel
      ? `Mind map root topic: "${rootLabel}".`
      : '';

    const topicsHint = topicLabels.length
      ? `Other existing topics in this mind map (for grounding; do not invent new unrelated domains): ${topicLabels
          .map((t: string) => `"${t}"`)
          .join(', ')}.`
      : '';

    const prompt = `You are an expert assistant helping a user understand and extend a mind map.

${mapHint}
${topicsHint}
${contextHint}

The user question is: "${question}".

1) Answer the question clearly in 2-5 concise sentences.
2) Then propose exactly 3 optional child nodes that could be added to the mind map based on your answer.

Rules for child nodes:
- label: 3-6 words max
- subtitle: 5-10 words max
- icon: a relevant Google Material Symbol name
- iconColor: one of: "text-purple-500", "text-emerald-500", "text-blue-500", "text-orange-500", "text-rose-500"

IMPORTANT: Match the language of the input question.`;

    const payload = {
      contents: [
        {
          role: 'user',
          parts: [{ text: prompt }],
        },
      ],
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 1024,
        thinkingConfig: { thinkingBudget: 0 },
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            answer: { type: 'STRING' },
            children: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  label: { type: 'STRING' },
                  subtitle: { type: 'STRING' },
                  icon: { type: 'STRING' },
                  iconColor: { type: 'STRING' },
                },
                required: ['label', 'subtitle', 'icon', 'iconColor'],
              },
            },
          },
          required: ['answer', 'children'],
        },
      },
    };

    const url =
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' +
      encodeURIComponent(geminiKey);

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      console.error('Gemini ask-node error:', await response.text());
      return NextResponse.json({ error: 'AI generation failed' }, { status: 502 });
    }

    const result = await response.json();
    const text = result?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      return NextResponse.json({ error: 'Empty AI response' }, { status: 502 });
    }

    const parsed = JSON.parse(text);
    return NextResponse.json({
      answer: typeof parsed?.answer === 'string' ? parsed.answer : '',
      children: Array.isArray(parsed?.children) ? parsed.children : [],
    });
  } catch (error) {
    console.error('ask-node error:', error);
    return NextResponse.json({ error: 'Ask AI failed' }, { status: 500 });
  }
}
