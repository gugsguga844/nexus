import { NextRequest, NextResponse } from 'next/server';
import { generateInsightsWithGemini, getDemoResponse } from '@/lib/gemini-engine';
import { checkAndDeductCredits, calculatePromptCost } from '@/lib/credits';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const userId = typeof body?.userId === 'string' ? body.userId : null;
    const text = typeof body?.text === 'string' ? body.text.trim() : '';

    if (!userId || !text) {
      return NextResponse.json({ error: 'Missing userId or text' }, { status: 400 });
    }

    // --- Credit check & deduction ---
    const creditsRequired = calculatePromptCost();
    const creditResult = await checkAndDeductCredits(userId, creditsRequired);
    if (!creditResult.ok) {
      return NextResponse.json(
        { error: creditResult.error, creditsRequired: creditResult.creditsRequired, creditsAvailable: creditResult.creditsAvailable },
        { status: creditResult.status }
      );
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    const title = text.split(/\n|\r/)[0]?.slice(0, 60) || 'Text Prompt';

    if (!geminiKey) {
      return NextResponse.json(getDemoResponse(title, text));
    }

    const insights = await generateInsightsWithGemini(text, title, geminiKey);
    return NextResponse.json({
      title: insights.title,
      duration: '00:00',
      transcript: text,
      summary: insights.summary,
      actionItems: insights.actionItems,
      reactFlowData: insights.reactFlowData,
    });
  } catch (error) {
    console.error('process-text error:', error);
    return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
  }
}
