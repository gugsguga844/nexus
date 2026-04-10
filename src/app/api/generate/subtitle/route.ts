import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { calculateMicroActionCost, checkAndDeductCredits } from '@/lib/credits';

/**
 * POST /api/generate/subtitle
 *
 * Generates a concise subtitle for a mind map node.
 * Body: { nodeLabel: string, rootTitle?: string }
 * Returns: { subtitle: string }
 */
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

    const { nodeLabel, rootTitle } = await request.json();

    if (!nodeLabel) {
      return NextResponse.json({ error: 'Missing nodeLabel' }, { status: 400 });
    }

    const cost = calculateMicroActionCost();
    const charge = await checkAndDeductCredits(user.id, cost);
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
      return NextResponse.json({ subtitle: `About ${nodeLabel.slice(0, 30)}` });
    }

    const context = rootTitle
      ? `The mind map is about: "${rootTitle}". The node to generate a subtitle for is: "${nodeLabel}".`
      : `The node to generate a subtitle for is: "${nodeLabel}".`;

    const body = {
      contents: [
        {
          role: 'user',
          parts: [{
            text: `You are a concise copywriter. Generate a single, short subtitle (5-10 words max) for a mind map node.

${context}

The subtitle should add brief context or a clarifying detail about the node's topic. It should NOT repeat the label. Match the language of the input.

Return ONLY a JSON object: { "subtitle": "your subtitle here" }`,
          }],
        },
      ],
      generationConfig: {
        temperature: 0.5,
        maxOutputTokens: 128,
        thinkingConfig: { thinkingBudget: 0 },
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT' as const,
          properties: {
            subtitle: { type: 'STRING' as const },
          },
          required: ['subtitle'],
        },
      },
    };

    const MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash'];

    for (const model of MODELS) {
      const url =
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=` +
        encodeURIComponent(geminiKey);

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (response.status === 503) {
        console.warn(`Gemini model ${model} returned 503 (high demand), trying next model...`);
        continue;
      }

      if (!response.ok) {
        console.error(`Gemini subtitle error (${model}):`, await response.text());
        if (model === MODELS[MODELS.length - 1]) {
          return NextResponse.json({ error: 'AI generation failed' }, { status: 502 });
        }
        continue;
      }

      const result = await response.json();
      const text = result?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        if (model === MODELS[MODELS.length - 1]) {
          return NextResponse.json({ error: 'Empty AI response' }, { status: 502 });
        }
        continue;
      }

      const parsed = JSON.parse(text);
      return NextResponse.json({ subtitle: parsed.subtitle || '' });
    }

    // All models failed
    return NextResponse.json(
      { error: 'The AI model is experiencing high traffic. Please try again.' },
      { status: 503 }
    );
  } catch (error) {
    console.error('Generate subtitle error:', error);
    return NextResponse.json({ error: 'Subtitle generation failed' }, { status: 500 });
  }
}
