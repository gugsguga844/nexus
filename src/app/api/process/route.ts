import { NextRequest, NextResponse } from 'next/server';
import { generateInsightsWithSelectedModel } from '@/lib/selected-map-engine';
import { applyBranchColors, type ReactFlowMapData } from '@/lib/mind-map-generation';
import { applyModelCreditSurcharge, checkAndDeductCredits, calculateAudioCost } from '@/lib/credits';
import { createServerSupabase } from '@/lib/supabase-server';
import { checkRateLimit } from '@/lib/rate-limit';
import { groupTimedTranscript } from '@/lib/transcript-timestamps';
import { parseGeminiMapModelPreference } from '@/lib/gemini-models';
import { canUseGeminiModelPreference } from '@/lib/experimental-access';
import type { OutputLanguage } from '@/lib/output-language';

const MAX_AUDIO_BYTES = 100 * 1024 * 1024;

/**
 * POST /api/process
 *
 * Receives an audio file, transcribes it using Deepgram,
 * then sends the transcript to Gemini to generate
 * Summary + Action Items + Mind Map structure.
 *
 * Required env vars:
 *   DEEPGRAM_API_KEY — Your Deepgram API key
 *   GEMINI_API_KEY   — Your Google Gemini API key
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
      key: `process-audio:${user.id}`,
      limit: 10,
      windowMs: 10 * 60 * 1000,
    });
    if (!rateLimit.ok) {
      return NextResponse.json({ error: 'Too many audio processing requests. Please wait a moment and try again.' }, { status: 429 });
    }

    const formData = await request.formData();
    const audioFile = formData.get('audio') as File | null;
    const rawOutputLanguage = formData.get('outputLanguage');
    const outputLanguage: OutputLanguage =
      typeof rawOutputLanguage === 'string' && ['auto', 'en', 'pt', 'es', 'fr', 'de'].includes(rawOutputLanguage)
        ? rawOutputLanguage as OutputLanguage
        : 'auto';
    const modelPreference = parseGeminiMapModelPreference(formData.get('modelPreference'));

    if (!canUseGeminiModelPreference(user.email, modelPreference)) {
      return NextResponse.json({ error: 'This Gemini model is not available for your account.' }, { status: 403 });
    }

    if (!audioFile) {
      return NextResponse.json({ error: 'Missing audio file' }, { status: 400 });
    }

    if (audioFile.size > MAX_AUDIO_BYTES) {
      return NextResponse.json({ error: 'Audio file is too large. Maximum size is 100 MB.' }, { status: 413 });
    }

    // --- Credit Check & Deduction ---
    // Estimate audio duration: ~16KB/s for compressed audio
    const estimatedSeconds = Math.max(60, audioFile.size / 16000);
    const creditsRequired = applyModelCreditSurcharge(calculateAudioCost(estimatedSeconds), modelPreference);

    const creditResult = await checkAndDeductCredits(user.id, creditsRequired, 'generate_from_audio', {
      estimatedSeconds,
      modelPreference,
    });
    if (!creditResult.ok) {
      return NextResponse.json(
        { error: creditResult.error, creditsRequired: creditResult.creditsRequired, creditsAvailable: creditResult.creditsAvailable },
        { status: creditResult.status }
      );
    }

    const deepgramKey = process.env.DEEPGRAM_API_KEY;

    if (!deepgramKey) {
      // Return demo data when ASR key is not configured
      return NextResponse.json(getDemoResponse(audioFile.name));
    }

    // Step 1: Transcribe + summarize audio with Deepgram
    const { transcript, summary: dgSummary, durationSeconds } = await transcribeWithDeepgram(
      audioFile,
      deepgramKey
    );

    // Validate: require meaningful speech content
    if (!transcript || transcript.trim().length < 15) {
      return NextResponse.json(
        { error: 'No clear speech detected in the audio. Please upload a file with spoken words.' },
        { status: 400 }
      );
    }

    // Step 2: Ask the selected AI profile to build structured insights (if configured)
    let summary = dgSummary;
    let actionItems: string[] = [];
    let detailedInsights: Array<{ title: string; description: string; timestamp: string }> = [];
    let actionItemsData: Array<{ text: string; timestamp: string }> = [];
    let reactFlowData: ReactFlowMapData = { nodes: [], edges: [] };

    if (transcript) {
      try {
        const insights = await generateInsightsWithSelectedModel(transcript, audioFile.name, {
          sourceType: 'audio',
          outputLanguage,
          modelPreference,
          telemetry: {
            userId: user.id,
            sourceType: 'audio',
            route: '/api/process',
            metadata: {
              estimatedSeconds,
              durationSeconds,
              fileSize: audioFile.size,
            },
          },
        });
        if (insights) {
          summary = insights.summary || dgSummary;
          actionItems = insights.actionItems || [];
          detailedInsights = insights.detailedInsights || [];
          actionItemsData = insights.actionItemsData || [];
          reactFlowData = (insights.reactFlowData || { nodes: [], edges: [] }) as ReactFlowMapData;
        }
      } catch (err) {
        console.error('AI insights failed, falling back to heuristics:', err);
      }
    }

    // Fallback to local heuristics if Gemini is not used or failed
    if (!reactFlowData.nodes?.length || !reactFlowData.edges?.length) {
      actionItems = extractActionItems(transcript);
      reactFlowData = buildMindMapFromTranscript(transcript, audioFile.name) as ReactFlowMapData;
    }

    // Apply branch colors for visual grouping
    applyBranchColors(reactFlowData);

    return NextResponse.json({
      transcript,
      duration: typeof durationSeconds === 'number' ? formatDurationSeconds(durationSeconds) : formatDuration(audioFile.size),
      summary,
      detailedInsights,
      actionItems,
      actionItemsData,
      reactFlowData,
    });
  } catch (error) {
    console.error('Processing error:', error);
    return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
  }
}

async function transcribeWithDeepgram(
  file: File,
  apiKey: string
): Promise<{ transcript: string; summary: string; durationSeconds: number | null }> {
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const response = await fetch(
    'https://api.deepgram.com/v1/listen?model=nova-2&smart_format=true&summarize=v2&detect_language=true&utterances=true',
    {
      method: 'POST',
      headers: {
        Authorization: `Token ${apiKey}`,
        'Content-Type': file.type || 'audio/mpeg',
      },
      body: buffer,
    }
  );

  if (!response.ok) {
    const errBody = await response.text();
    throw new Error(`Deepgram API error: ${response.status} — ${errBody}`);
  }

  const data = await response.json();
  const utterances = Array.isArray(data?.results?.utterances) ? data.results.utterances : [];
  const timedTranscript = utterances.length > 0
    ? groupTimedTranscript(
      utterances.map((utterance: { start?: number; transcript?: string }) => ({
        startSeconds: typeof utterance.start === 'number' ? utterance.start : 0,
        text: utterance.transcript ?? '',
      }))
    )
    : '';

  const fallbackTranscript = data?.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? '';
  const transcript: string = timedTranscript || fallbackTranscript;
  const summary: string = data?.summary?.short ?? '';

  const durationSeconds: number | null =
    typeof data?.metadata?.duration === 'number'
      ? data.metadata.duration
      : typeof data?.results?.metadata?.duration === 'number'
        ? data.results.metadata.duration
        : null;

  return { transcript, summary, durationSeconds };
}

function extractActionItems(transcript: string): string[] {
  if (!transcript) return [];

  const lines = transcript.split('\n').map((l) => l.trim()).filter(Boolean);
  const keywords = [
    'action item',
    'we need to',
    'we should',
    'let\'s ',
    'todo',
    'follow up',
    'assign',
    'deadline',
  ];

  const items = new Set<string>();

  for (const line of lines) {
    const lower = line.toLowerCase();
    if (keywords.some((k) => lower.includes(k))) {
      items.add(line);
    }
  }

  // Fallback: pick imperative-like sentences (start with verb)
  if (items.size === 0) {
    for (const line of lines) {
      const firstWord = line.split(/\s+/)[0]?.toLowerCase();
      if (firstWord && ['review', 'create', 'update', 'draft', 'schedule', 'prepare'].includes(firstWord)) {
        items.add(line);
      }
    }
  }

  return Array.from(items);
}

function buildMindMapFromTranscript(
  transcript: string,
  filename: string
): { nodes: object[]; edges: object[] } {
  if (!transcript) {
    return getDemoResponse(filename).reactFlowData;
  }

  const baseTitle = filename.replace(/\.[^.]+$/, '');

  const blocks = transcript
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  const coreLabel =
    blocks[0]?.split('\n')[0]?.slice(0, 80) ||
    baseTitle ||
    'Session Mind Map';

  const nodes: object[] = [
    {
      id: 'core',
      type: 'core',
      position: { x: 250, y: 250 },
      data: { label: coreLabel, icon: 'rocket_launch' },
    },
  ];
  const edges: object[] = [];

  const subBlocks = blocks.slice(1, 4);

  subBlocks.forEach((block, index) => {
    const id = `sub-${index + 1}`;
    const y = 100 + index * 200;
    const firstLine = block.split('\n')[0] || `Topic ${index + 1}`;

    nodes.push({
      id,
      type: 'sub',
      position: { x: 650, y },
      data: {
        label: firstLine.slice(0, 60),
        icon: index % 2 === 0 ? 'campaign' : 'engineering',
        iconColor: index % 2 === 0 ? 'text-purple-500' : 'text-orange-500',
      },
    });

    edges.push({
      id: `e-core-${id}`,
      source: 'core',
      target: id,
      type: 'default',
      style: { stroke: '#94a3b8', strokeWidth: 2 },
    });

    const sentences = block.split(/(?<=[.!?])\s+/).filter((s) => s.length > 20);
    sentences.slice(0, 3).forEach((sentence, sIndex) => {
      const leafId = `${id}-leaf-${sIndex + 1}`;
      nodes.push({
        id: leafId,
        type: 'leaf',
        position: { x: 1000, y: y - 40 + sIndex * 40 },
        data: { label: sentence.slice(0, 80) },
      });
      edges.push({
        id: `e-${id}-${leafId}`,
        source: id,
        target: leafId,
        type: 'default',
        style: { stroke: '#94a3b8', strokeWidth: 2 },
      });
    });
  });

  if (nodes.length === 1) {
    return getDemoResponse(filename).reactFlowData;
  }

  return { nodes, edges };
}

function formatDuration(fileSize: number): string {
  const estimatedMinutes = Math.max(1, Math.round((fileSize / (1024 * 1024)) * 2));
  const mins = Math.floor(estimatedMinutes);
  const secs = Math.floor((estimatedMinutes - mins) * 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDurationSeconds(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getDemoResponse(filename: string) {
  return {
    transcript: `[00:00] Speaker 1: "Welcome everyone to the Q3 strategy meeting."
[00:15] Speaker 2: "Thanks. Let's dive into the marketing expansion plan."
[01:00] Speaker 1: "We've seen a 15% increase in lead generation from EMEA."
[02:00] Speaker 3: "Product dev needs to align with the new security compliance."
[03:00] Speaker 2: "Let's reallocate the travel surplus to AI tool licensing."
[04:00] Speaker 1: "Action items: Sarah drafts influencer contracts by the 12th."`,
    duration: '04:30',
    summary: `The Q3 strategy focuses on aggressive marketing expansion and streamlining product development. The team agreed to allocate 40% more budget to influencer campaigns. Key discussions covered EMEA market growth, product roadmap delays, and budget reallocation for AI tools.`,
    detailedInsights: [
      { title: 'Lead growth', description: 'EMEA lead generation increased by 15%, shaping the regional focus.', timestamp: '[01:00]' },
      { title: 'Compliance dependency', description: 'Product development timelines depend on updated security compliance work.', timestamp: '[02:00]' },
      { title: 'Budget shift', description: 'Travel surplus is being redirected toward AI tooling and execution support.', timestamp: '[03:00]' },
    ],
    actionItems: [
      'Draft influencer contracts — @Sarah — Due Oct 12',
      'Finalize product roadmap v2.0 — @Dev Team — Due Oct 20',
      'Submit budget reallocation proposal — @Finance — Due Oct 15',
      'Review security compliance requirements — @CTO — Due Oct 10',
    ],
    actionItemsData: [
      { text: 'Draft influencer contracts — @Sarah — Due Oct 12', timestamp: '[04:00]' },
      { text: 'Finalize product roadmap v2.0 — @Dev Team — Due Oct 20', timestamp: '[02:00]' },
      { text: 'Submit budget reallocation proposal — @Finance — Due Oct 15', timestamp: '[03:00]' },
      { text: 'Review security compliance requirements — @CTO — Due Oct 10', timestamp: '[02:00]' },
    ],
    reactFlowData: {
      nodes: [
        { id: 'core', type: 'core', position: { x: 250, y: 250 }, data: { label: filename.replace(/\.[^.]+$/, ''), icon: 'rocket_launch' } },
        { id: 'marketing', type: 'sub', position: { x: 650, y: 100 }, data: { label: 'Marketing Push', icon: 'campaign', iconColor: 'text-purple-500' } },
        { id: 'product', type: 'sub', position: { x: 650, y: 400 }, data: { label: 'Product Dev', icon: 'engineering', iconColor: 'text-orange-500' } },
        { id: 'influencer', type: 'leaf', position: { x: 1000, y: 50 }, data: { label: 'Influencer Outreach' } },
        { id: 'paid-ads', type: 'leaf', position: { x: 1000, y: 180 }, data: { label: 'Paid Ads Budget' } },
        { id: 'roadmap', type: 'leaf', position: { x: 1000, y: 370 }, data: { label: 'v2.0 Roadmap' } },
        { id: 'compliance', type: 'leaf', position: { x: 1000, y: 470 }, data: { label: 'Security Compliance' } },
      ],
      edges: [
        { id: 'e-core-marketing', source: 'core', target: 'marketing', type: 'default', style: { stroke: '#94a3b8', strokeWidth: 2 } },
        { id: 'e-core-product', source: 'core', target: 'product', type: 'default', style: { stroke: '#94a3b8', strokeWidth: 2 } },
        { id: 'e-marketing-influencer', source: 'marketing', target: 'influencer', type: 'default', style: { stroke: '#94a3b8', strokeWidth: 2 } },
        { id: 'e-marketing-paid', source: 'marketing', target: 'paid-ads', type: 'default', style: { stroke: '#94a3b8', strokeWidth: 2 } },
        { id: 'e-product-roadmap', source: 'product', target: 'roadmap', type: 'default', style: { stroke: '#94a3b8', strokeWidth: 2 } },
        { id: 'e-product-compliance', source: 'product', target: 'compliance', type: 'default', style: { stroke: '#94a3b8', strokeWidth: 2 } },
      ],
    },
  };
}
