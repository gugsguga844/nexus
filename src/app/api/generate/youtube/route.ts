import { NextRequest, NextResponse } from 'next/server';
import { YoutubeTranscript } from 'youtube-transcript';
import { getDemoResponse } from '@/lib/gemini-engine';
import { generateInsightsWithSelectedModel } from '@/lib/selected-map-engine';
import { applyModelCreditSurcharge, checkAndDeductCredits, calculateYouTubeCost } from '@/lib/credits';
import { createServerSupabase } from '@/lib/supabase-server';
import { checkRateLimit } from '@/lib/rate-limit';
import { groupTimedTranscript } from '@/lib/transcript-timestamps';
import { parseGeminiMapModelPreference } from '@/lib/gemini-models';
import { canUseGeminiModelPreference } from '@/lib/experimental-access';
import type { OutputLanguage } from '@/lib/output-language';

/**
 * POST /api/generate/youtube
 *
 * Accepts { url: "https://www.youtube.com/watch?v=..." }
 *
 * 1. Parses video ID from URL
 * 2. Extracts YouTube transcript (captions)
 * 3. Sends transcript to Gemini to generate mind map
 * 4. Returns structured JSON (title, summary, actionItems, reactFlowData)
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

    const rateLimit = checkRateLimit({
      key: `generate-youtube:${user.id}`,
      limit: 10,
      windowMs: 10 * 60 * 1000,
    });
    if (!rateLimit.ok) {
      return NextResponse.json({ error: 'Too many YouTube requests. Please wait a moment and try again.' }, { status: 429 });
    }

    const body = await request.json().catch(() => null);
    const url = typeof body?.url === 'string' ? body.url.trim() : '';
    const outputLanguage: OutputLanguage = ['auto', 'en', 'pt', 'es', 'fr', 'de'].includes(body?.outputLanguage)
      ? body.outputLanguage
      : 'auto';
    const modelPreference = parseGeminiMapModelPreference(body?.modelPreference);

    if (!canUseGeminiModelPreference(user.email, modelPreference)) {
      return NextResponse.json({ error: 'This Gemini model is not available for your account.' }, { status: 403 });
    }

    if (!url) {
      return NextResponse.json({ error: 'Missing URL' }, { status: 400 });
    }

    // --- Parse video ID ---
    const videoId = extractVideoId(url);
    if (!videoId) {
      return NextResponse.json(
        { error: 'Invalid YouTube URL. Please paste a valid YouTube video link.' },
        { status: 400 }
      );
    }

    // --- Fetch transcript + video title in parallel ---
    const [transcriptResult, videoTitle] = await Promise.all([
      fetchTranscript(videoId),
      fetchVideoTitle(url),
    ]);

    if (transcriptResult.error) {
      return NextResponse.json({ error: transcriptResult.error }, { status: 422 });
    }

    const transcript = transcriptResult.text!;

    // --- Dynamic credit cost based on transcript word count ---
    const wordCount = transcript.split(/\s+/).filter(Boolean).length;
    const creditsRequired = applyModelCreditSurcharge(calculateYouTubeCost(wordCount), modelPreference);

    // --- Credit check & deduction ---
    const creditResult = await checkAndDeductCredits(user.id, creditsRequired, 'generate_from_youtube', {
      videoId,
      wordCount,
      modelPreference,
    });
    if (!creditResult.ok) {
      return NextResponse.json(
        { error: creditResult.error, creditsRequired: creditResult.creditsRequired, creditsAvailable: creditResult.creditsAvailable },
        { status: creditResult.status }
      );
    }

    // --- Generate mind map with the selected AI profile ---
    const title = videoTitle || `YouTube: ${videoId}`;

    const insights = await generateInsightsWithSelectedModel(transcript, title, {
      outputLanguage,
      modelPreference,
      telemetry: {
        userId: user.id,
        sourceType: 'youtube',
        route: '/api/generate/youtube',
        metadata: {
          videoId,
          wordCount,
        },
      },
    });

    if (!insights) {
      return NextResponse.json(getDemoResponse(title, transcript));
    }
    return NextResponse.json({
      title: insights.title,
      duration: '00:00',
      transcript,
      summary: insights.summary,
      detailedInsights: insights.detailedInsights,
      actionItems: insights.actionItems,
      actionItemsData: insights.actionItemsData,
      reactFlowData: insights.reactFlowData,
    });
  } catch (error) {
    console.error('generate/youtube error:', error);
    return NextResponse.json({ error: 'YouTube processing failed' }, { status: 500 });
  }
}

/**
 * Fetch the video transcript. Returns { text } on success or { error } on failure.
 */
async function fetchTranscript(videoId: string): Promise<{ text?: string; error?: string }> {
  try {
    const chunks = await YoutubeTranscript.fetchTranscript(videoId);
    if (!chunks || chunks.length === 0) {
      return { error: 'Transcript not available for this video. The video may not have captions enabled.' };
    }
    const text = groupTimedTranscript(
      chunks.map((chunk) => ({
        startSeconds: typeof chunk.offset === 'number'
          ? chunk.offset / 1000
          : Number(chunk.offset) / 1000,
        text: chunk.text,
      }))
    );
    if (!text) {
      return { error: 'Extracted transcript is empty. The video may not have meaningful captions.' };
    }
    return { text };
  } catch (err) {
    console.error('YouTube transcript extraction error:', err);
    return { error: 'Transcript not available for this video. The video may not have captions enabled, or the URL may be incorrect.' };
  }
}

/**
 * Fetch the real video title via YouTube's public oEmbed API (no API key required).
 * Returns null on failure so the caller can fall back gracefully.
 */
async function fetchVideoTitle(youtubeUrl: string): Promise<string | null> {
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(youtubeUrl)}&format=json`;
    const res = await fetch(oembedUrl, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data.title === 'string' && data.title.trim() ? data.title.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Extract YouTube video ID from various URL formats:
 * - https://www.youtube.com/watch?v=VIDEO_ID
 * - https://youtu.be/VIDEO_ID
 * - https://www.youtube.com/embed/VIDEO_ID
 * - https://www.youtube.com/v/VIDEO_ID
 * - https://m.youtube.com/watch?v=VIDEO_ID
 */
function extractVideoId(url: string): string | null {
  try {
    const parsed = new URL(url);

    // youtu.be short links
    if (parsed.hostname === 'youtu.be') {
      return parsed.pathname.slice(1) || null;
    }

    // youtube.com variants
    if (parsed.hostname.includes('youtube.com')) {
      // /watch?v=...
      const vParam = parsed.searchParams.get('v');
      if (vParam) return vParam;

      // /embed/... or /v/...
      const pathMatch = parsed.pathname.match(/\/(embed|v)\/([^/?]+)/);
      if (pathMatch?.[2]) return pathMatch[2];
    }

    return null;
  } catch {
    return null;
  }
}
