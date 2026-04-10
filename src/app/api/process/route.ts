import { NextRequest, NextResponse } from 'next/server';
import { applyBranchColors } from '@/lib/gemini-engine';
import { checkAndDeductCredits, calculateAudioCost } from '@/lib/credits';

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
    const formData = await request.formData();
    const audioFile = formData.get('audio') as File | null;
    const userId = formData.get('userId') as string | null;

    if (!audioFile || !userId) {
      return NextResponse.json({ error: 'Missing audio file or userId' }, { status: 400 });
    }

    // --- Credit Check & Deduction ---
    // Estimate audio duration: ~16KB/s for compressed audio
    const estimatedSeconds = Math.max(60, audioFile.size / 16000);
    const creditsRequired = calculateAudioCost(estimatedSeconds);

    const creditResult = await checkAndDeductCredits(userId, creditsRequired);
    if (!creditResult.ok) {
      return NextResponse.json(
        { error: creditResult.error, creditsRequired: creditResult.creditsRequired, creditsAvailable: creditResult.creditsAvailable },
        { status: creditResult.status }
      );
    }

    const deepgramKey = process.env.DEEPGRAM_API_KEY;
    const geminiKey = process.env.GEMINI_API_KEY;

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

    // Step 2: Ask Gemini to build structured insights (if configured)
    let summary = dgSummary;
    let actionItems: string[] = [];
    let reactFlowData: { nodes: object[]; edges: object[] } = { nodes: [], edges: [] };

    if (geminiKey && transcript) {
      try {
        const insights = await generateInsightsWithGemini(transcript, geminiKey, audioFile.name);
        summary = insights.summary || dgSummary;
        actionItems = insights.actionItems || [];
        reactFlowData = insights.reactFlowData || { nodes: [], edges: [] };
      } catch (err) {
        console.error('Gemini insights failed, falling back to heuristics:', err);
      }
    }

    // Fallback to local heuristics if Gemini is not used or failed
    if (!reactFlowData.nodes?.length || !reactFlowData.edges?.length) {
      actionItems = extractActionItems(transcript);
      reactFlowData = buildMindMapFromTranscript(transcript, audioFile.name);
    }

    // Apply branch colors for visual grouping
    applyBranchColors(reactFlowData as { nodes: any[]; edges: any[] });

    return NextResponse.json({
      transcript,
      duration: typeof durationSeconds === 'number' ? formatDurationSeconds(durationSeconds) : formatDuration(audioFile.size),
      summary,
      actionItems,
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
    'https://api.deepgram.com/v1/listen?model=nova-2&smart_format=true&summarize=v2&detect_language=true',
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
  const transcript: string =
    data?.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? '';
  const summary: string = data?.summary?.short ?? '';

  const durationSeconds: number | null =
    typeof data?.metadata?.duration === 'number'
      ? data.metadata.duration
      : typeof data?.results?.metadata?.duration === 'number'
        ? data.results.metadata.duration
        : null;

  return { transcript, summary, durationSeconds };
}

/**
 * Remove repetition loops from a string.
 * Detects when a short pattern (2-20 chars) repeats 3+ times consecutively
 * and collapses it to a single occurrence.
 */
function sanitizeRepetition(text: string): string {
  return text.replace(/(.{2,20}?)\1{3,}/g, '$1');
}

async function callGeminiAPI(
  transcript: string,
  apiKey: string,
  filename: string
): Promise<string> {
  const cleanFilename = filename.replace(/\.[^.]+$/, '').slice(0, 60);

  // Estimate transcript density to guide mind map complexity
  const wordCount = transcript.split(/\s+/).length;
  const densityHint =
    wordCount > 2000
      ? 'VERY DENSE — create a large, deep mind map with 5-8 sub-topics and 3-5 leaves each.'
      : wordCount > 800
        ? 'MODERATELY DENSE — create a detailed mind map with 4-6 sub-topics and 2-4 leaves each.'
        : 'CONCISE — create a focused mind map with 2-4 sub-topics and 1-3 leaves each.';

  const systemPrompt = `You are an expert content analyst. Analyze the transcript and produce structured JSON.

CRITICAL LANGUAGE INSTRUCTION: First, identify the language of the provided transcript. You MUST generate the ENTIRE JSON output (summary, actionItems, and ALL mind map labels/subtitles) in the EXACT SAME LANGUAGE as the original transcript. If the transcript is in Portuguese, ALL output must be in Portuguese. If in English, output in English. If in Spanish, output in Spanish. Never mix languages.

=== SUMMARY ===
Write a concise 2-4 sentence executive summary capturing the key points, decisions, and outcomes.

=== ACTION ITEMS ===
Extract actionable tasks based on the audio context:
1. FOR MEETINGS: If explicit tasks are discussed, extract them using the format: "Task description — @Owner — Due/Timeline" (omit owner/date if not mentioned).
2. FOR EDUCATIONAL/SOLO CONTENT: If no explicit tasks are assigned, INFER 3 to 5 practical application steps the listener can take to implement the knowledge shared (e.g., "Implement a project skill for code review").
3. CRITICAL SPONSOR FILTER: Strictly IGNORE any sponsor ads, promotional segments, affiliate pitches, or calls to action for products/services being advertised. NEVER create tasks based on ads.

=== MIND MAP (reactFlowData) ===
Build a rich, hierarchical mind map that reflects the actual structure and depth of the content.

Transcript density: ${densityHint}

Node types:
- "core": The central topic (exactly 1). Use the provided label.
- "sub": Major themes/sections branching from core. Create as many as the content warrants.
- "leaf": Specific details, examples, or key points under each sub-topic. Scale quantity to match content richness.

Layout rules:
- Core node: position at (400, 300).
- Sub nodes: position at x=800, spaced vertically ~120-160px apart, centered around y=300.
- Leaf nodes: position at x=1200, clustered near their parent sub node, spaced ~50px apart vertically.
- For very deep content, you may add a 4th level at x=1600 if genuinely needed.

Styling:
- Edge type: "default", style: {"stroke": "#94a3b8", "strokeWidth": 2}.
- Sub node icons: choose relevant Google Material Symbol names (e.g., "campaign", "engineering", "security", "analytics", "payments", "trending_up", "groups", "lightbulb").
- Sub node iconColor: alternate between "text-purple-500", "text-orange-500", "text-emerald-500", "text-blue-500", "text-rose-500".

Quality rules:
- Labels must be concise (2-6 words max). Subtitles should add brief context (max 8 words).
- Every sub-topic MUST have at least 1 leaf. Do NOT create orphan sub-nodes.
- Do NOT repeat the same label or concept across nodes.
- Create edges connecting every child to its parent. Every node except "core" must have an incoming edge.
- The mind map should feel comprehensive — a reader should understand the full content just from the map.`;

  const body = {
    contents: [
      {
        role: 'user',
        parts: [
          {
            text:
              systemPrompt +
              '\n\nTranscript:\n' +
              transcript.slice(0, 12000) +
              `\n\nCore node label: "${cleanFilename}"`,
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: 4096,
      thinkingConfig: { thinkingBudget: 0 },
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          summary: { type: 'STRING' },
          actionItems: {
            type: 'ARRAY',
            items: { type: 'STRING' },
          },
          reactFlowData: {
            type: 'OBJECT',
            properties: {
              nodes: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: {
                    id: { type: 'STRING' },
                    type: { type: 'STRING' },
                    position: {
                      type: 'OBJECT',
                      properties: {
                        x: { type: 'NUMBER' },
                        y: { type: 'NUMBER' },
                      },
                      required: ['x', 'y'],
                    },
                    data: {
                      type: 'OBJECT',
                      properties: {
                        label: { type: 'STRING' },
                        subtitle: { type: 'STRING' },
                        icon: { type: 'STRING' },
                        iconColor: { type: 'STRING' },
                      },
                      required: ['label'],
                    },
                  },
                  required: ['id', 'type', 'position', 'data'],
                },
              },
              edges: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: {
                    id: { type: 'STRING' },
                    source: { type: 'STRING' },
                    target: { type: 'STRING' },
                    type: { type: 'STRING' },
                    style: {
                      type: 'OBJECT',
                      properties: {
                        stroke: { type: 'STRING' },
                        strokeWidth: { type: 'NUMBER' },
                      },
                    },
                  },
                  required: ['id', 'source', 'target'],
                },
              },
            },
            required: ['nodes', 'edges'],
          },
        },
        required: ['summary', 'actionItems', 'reactFlowData'],
      },
    },
  };

  const MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash'];

  for (const model of MODELS) {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=` +
      encodeURIComponent(apiKey),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    );

    if (response.status === 503) {
      console.warn(`Gemini model ${model} returned 503 (high demand), trying next model...`);
      continue;
    }

    if (!response.ok) {
      const errBody = await response.text();
      throw new Error(`Gemini API error: ${response.status} — ${errBody}`);
    }

    const data = await response.json();
    const text: string | undefined =
      data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!text) {
      throw new Error('Gemini response missing text content');
    }

    return text;
  }

  throw new Error('Gemini API failed — all models returned 503 or failed');
}

async function generateInsightsWithGemini(
  transcript: string,
  apiKey: string,
  filename: string
): Promise<{
  summary: string;
  actionItems: string[];
  reactFlowData: { nodes: object[]; edges: object[] };
}> {
  const MAX_RETRIES = 2;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      let rawText = await callGeminiAPI(transcript, apiKey, filename);

      // Sanitize any repetition loops before parsing
      rawText = sanitizeRepetition(rawText);

      const parsed = JSON.parse(rawText);
      console.log(`Gemini insights parsed successfully on attempt ${attempt}`);
      return parsed;
    } catch (err) {
      console.error(`Gemini attempt ${attempt}/${MAX_RETRIES} failed:`, err);
      if (attempt === MAX_RETRIES) {
        throw err;
      }
      // Brief pause before retry
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }

  throw new Error('Gemini insights failed after all retries');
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

  const nodes: any[] = [
    {
      id: 'core',
      type: 'core',
      position: { x: 250, y: 250 },
      data: { label: coreLabel, subtitle: 'Core Topic', icon: 'rocket_launch' },
    },
  ];
  const edges: any[] = [];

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
        subtitle: 'Discussion Point',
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
    actionItems: [
      'Draft influencer contracts — @Sarah — Due Oct 12',
      'Finalize product roadmap v2.0 — @Dev Team — Due Oct 20',
      'Submit budget reallocation proposal — @Finance — Due Oct 15',
      'Review security compliance requirements — @CTO — Due Oct 10',
    ],
    reactFlowData: {
      nodes: [
        { id: 'core', type: 'core', position: { x: 250, y: 250 }, data: { label: filename.replace(/\.[^.]+$/, ''), subtitle: 'Core Topic', icon: 'rocket_launch' } },
        { id: 'marketing', type: 'sub', position: { x: 650, y: 100 }, data: { label: 'Marketing Push', subtitle: 'Focus on social channels', icon: 'campaign', iconColor: 'text-purple-500' } },
        { id: 'product', type: 'sub', position: { x: 650, y: 400 }, data: { label: 'Product Dev', subtitle: 'Timeline & features', icon: 'engineering', iconColor: 'text-orange-500' } },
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
