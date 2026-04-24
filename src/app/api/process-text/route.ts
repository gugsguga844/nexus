import { NextRequest, NextResponse } from 'next/server';
import { GeminiGenerationError, generateInsightsWithGemini, getDemoResponse } from '@/lib/gemini-engine';
import { addCreditsToUser, checkAndDeductCredits, calculatePromptCost } from '@/lib/credits';
import { createServerSupabase } from '@/lib/supabase-server';
import { checkRateLimit } from '@/lib/rate-limit';
import type { OutputLanguage } from '@/lib/output-language';

export async function POST(request: NextRequest) {
  let deductedCredits = false;
  let currentUserId: string | null = null;
  let creditsRequired = 0;

  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    currentUserId = user.id;

    const rateLimit = checkRateLimit({
      key: `process-text:${user.id}`,
      limit: 20,
      windowMs: 5 * 60 * 1000,
    });
    if (!rateLimit.ok) {
      return NextResponse.json({ error: 'Too many requests. Please wait a moment and try again.' }, { status: 429 });
    }

    const body = await request.json().catch(() => null);
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    const outputLanguage: OutputLanguage = ['auto', 'en', 'pt', 'es', 'fr', 'de'].includes(body?.outputLanguage)
      ? body.outputLanguage
      : 'auto';

    if (!text) {
      return NextResponse.json({ error: 'Missing text' }, { status: 400 });
    }

    // --- Credit check & deduction ---
    creditsRequired = calculatePromptCost();
    const creditResult = await checkAndDeductCredits(user.id, creditsRequired, 'generate_from_prompt');
    if (!creditResult.ok) {
      return NextResponse.json(
        { error: creditResult.error, creditsRequired: creditResult.creditsRequired, creditsAvailable: creditResult.creditsAvailable },
        { status: creditResult.status }
      );
    }
    deductedCredits = true;

    const geminiKey = process.env.GEMINI_API_KEY;
    const title = text.split(/\n|\r/)[0]?.slice(0, 60) || 'Text Prompt';

    if (!geminiKey) {
      return NextResponse.json(getDemoResponse(title, text));
    }

    const insights = await generateInsightsWithGemini(text, title, geminiKey, {
      outputLanguage,
      sourceType: 'prompt',
    });
    return NextResponse.json({
      title: insights.title,
      duration: '00:00',
      transcript: text,
      summary: insights.summary,
      detailedInsights: insights.detailedInsights,
      actionItems: insights.actionItems,
      actionItemsData: insights.actionItemsData,
      reactFlowData: insights.reactFlowData,
    });
  } catch (error) {
    console.error('process-text error:', error);

    if (deductedCredits && currentUserId && creditsRequired > 0) {
      const refundResult = await addCreditsToUser(currentUserId, creditsRequired, 'generation_refund_prompt', {
        reason: error instanceof GeminiGenerationError ? error.code : 'unknown_error',
      });

      if (!refundResult.ok) {
        console.error('process-text refund error:', refundResult.error);
      }
    }

    if (error instanceof GeminiGenerationError) {
      if (error.code === 'provider_busy') {
        return NextResponse.json(
          {
            error: 'Our AI provider is under heavy demand right now. Your credit was refunded. Please try again in a moment.',
          },
          { status: 503 }
        );
      }

      if (error.code === 'truncated_response' || error.code === 'invalid_json' || error.code === 'missing_response') {
        return NextResponse.json(
          {
            error: 'The AI returned an incomplete response this time. Your credit was refunded. Please try again.',
          },
          { status: 502 }
        );
      }

      return NextResponse.json(
        {
          error: 'The AI request failed before we could generate your map. Your credit was refunded. Please try again.',
        },
        { status: 502 }
      );
    }

    return NextResponse.json(
      { error: 'We could not process your prompt right now. Your credit was refunded if one was consumed.' },
      { status: 500 }
    );
  }
}
