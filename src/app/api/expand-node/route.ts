import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { calculateMicroActionCost, checkAndDeductCredits } from '@/lib/credits';

/**
 * POST /api/expand-node
 *
 * Takes a node's text and its parent context, and asks Gemini to generate
 * 3 child nodes that expand on the topic.
 *
 * Body: { nodeLabel: string, parentLabel?: string, existingChildren?: string[] }
 *
 * Returns: { children: Array<{ label: string, subtitle: string, icon: string, iconColor: string }> }
 */

const GEMINI_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.0-flash',
] as const;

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

    const { nodeLabel, parentLabel, userPrompt, existingChildren } = await request.json();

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
      // Fallback mock if no API key
      return NextResponse.json({
        children: [
          { label: `Key Insight: ${nodeLabel.slice(0, 25)}`, subtitle: 'AI-generated deep analysis', icon: 'auto_awesome', iconColor: 'text-purple-500' },
          { label: `Best Practice for ${nodeLabel.slice(0, 20)}`, subtitle: 'Recommended approach', icon: 'psychology', iconColor: 'text-emerald-500' },
          { label: `Common Pitfall in ${nodeLabel.slice(0, 20)}`, subtitle: 'What to avoid', icon: 'warning', iconColor: 'text-orange-500' },
        ],
      });
    }

    const contextHint = parentLabel
      ? `The parent topic is: "${parentLabel}". The specific sub-topic to expand is: "${nodeLabel}".`
      : `The topic to expand is: "${nodeLabel}".`;

    const userQuestion = userPrompt
      ? `\n\nThe user has a SPECIFIC QUESTION about this topic: "${userPrompt}"\nGenerate 3 child nodes that directly answer or address this question in relation to "${nodeLabel}".`
      : '';

    // Context awareness: tell Gemini about existing children so it doesn't generate duplicates
    const existingChildrenHint = Array.isArray(existingChildren) && existingChildren.length > 0
      ? `\n\nIMPORTANT: This node already has the following child nodes: ${existingChildren.map((c: string) => `"${c}"`).join(', ')}. You MUST generate 3 NEW, DIFFERENT child nodes that do NOT repeat or overlap with these existing ones. Explore completely new angles, perspectives, or sub-aspects.`
      : '';

    const systemPrompt = `You are an expert mind map expander. Given a topic node from a mind map, generate exactly 3 child nodes that drill deeper into the topic.

${contextHint}${userQuestion}${existingChildrenHint}

Generate 3 child insights that are:
- Specific and actionable (not vague)
- Each covers a DIFFERENT angle or aspect
- Labels are concise (3-6 words max)
- Subtitles add brief context (max 10 words)

For each child, also choose:
- icon: a relevant Google Material Symbol name (e.g., "lightbulb", "trending_up", "psychology", "security", "analytics", "code", "groups", "science", "build", "engineering")
- iconColor: one of "text-purple-500", "text-emerald-500", "text-blue-500", "text-orange-500", "text-rose-500"

IMPORTANT: Match the language of the input. If the topic is in Portuguese, respond in Portuguese. If in English, respond in English.`;

    const body = {
      contents: [
        {
          role: 'user',
          parts: [{ text: systemPrompt }],
        },
      ],
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 1024,
        thinkingConfig: { thinkingBudget: 0 },
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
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
          required: ['children'],
        },
      },
    };

    // Try primary model first, then fallback on 503
    for (const model of GEMINI_MODELS) {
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
        const errText = await response.text();
        console.error(`Gemini expand-node error (${model}):`, errText);

        // If it's the last model, return error
        if (model === GEMINI_MODELS[GEMINI_MODELS.length - 1]) {
          return NextResponse.json({ error: 'AI generation failed' }, { status: 502 });
        }
        continue;
      }

      const result = await response.json();
      const text = result?.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!text) {
        if (model === GEMINI_MODELS[GEMINI_MODELS.length - 1]) {
          return NextResponse.json({ error: 'Empty AI response' }, { status: 502 });
        }
        continue;
      }

      const parsed = JSON.parse(text);
      return NextResponse.json(parsed);
    }

    // All models failed with 503
    return NextResponse.json(
      { error: 'The AI model is experiencing high traffic. Please wait a few seconds and try again.' },
      { status: 503 }
    );
  } catch (error) {
    console.error('Expand-node error:', error);
    return NextResponse.json({ error: 'Expansion failed' }, { status: 500 });
  }
}
