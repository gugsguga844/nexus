import { NextRequest, NextResponse } from 'next/server';
import { YoutubeTranscript } from 'youtube-transcript';
import { generateInsightsWithGemini, getDemoResponse } from '@/lib/gemini-engine';
import { checkAndDeductCredits, calculateYouTubeCost } from '@/lib/credits';

/**
 * POST /api/generate/youtube
 *
 * Accepts { url: "https://www.youtube.com/watch?v=...", userId: "..." }
 *
 * 1. Parses video ID from URL
 * 2. Extracts YouTube transcript (captions)
 * 3. Sends transcript to Gemini to generate mind map
 * 4. Returns structured JSON (title, summary, actionItems, reactFlowData)
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const url = typeof body?.url === 'string' ? body.url.trim() : '';
    const userId = typeof body?.userId === 'string' ? body.userId : null;

    if (!url || !userId) {
      return NextResponse.json({ error: 'Missing URL or userId' }, { status: 400 });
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
    const creditsRequired = calculateYouTubeCost(wordCount);

    // --- Credit check & deduction ---
    const creditResult = await checkAndDeductCredits(userId, creditsRequired);
    if (!creditResult.ok) {
      return NextResponse.json(
        { error: creditResult.error, creditsRequired: creditResult.creditsRequired, creditsAvailable: creditResult.creditsAvailable },
        { status: creditResult.status }
      );
    }

    // --- Generate mind map with Gemini ---
    const geminiKey = process.env.GEMINI_API_KEY;
    const title = videoTitle || `YouTube: ${videoId}`;

    if (!geminiKey) {
      return NextResponse.json(getDemoResponse(title, transcript));
    }

    const insights = await generateInsightsWithGemini(transcript, title, geminiKey);
    return NextResponse.json({
      title: insights.title,
      duration: '00:00',
      transcript,
      summary: insights.summary,
      actionItems: insights.actionItems,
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
    const text = chunks.map((c) => c.text).join(' ').trim();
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
