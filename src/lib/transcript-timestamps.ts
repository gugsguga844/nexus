export interface TimedTranscriptSegment {
  startSeconds: number;
  text: string;
}

export function formatTimestamp(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function normalizeTranscriptText(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,!?;:])/g, '$1')
    .trim();
}

interface TimedSentence {
  startSeconds: number;
  text: string;
}

function joinText(left: string, right: string): string {
  return normalizeTranscriptText([left, right].filter(Boolean).join(' '));
}

function endsSentence(text: string): boolean {
  return /[.!?]["')\]]*$/.test(text.trim());
}

function splitIntoSentencePieces(text: string): string[] {
  const normalized = normalizeTranscriptText(text);
  if (!normalized) return [];

  const matches = normalized.match(/[^.!?]+[.!?]["')\]]*|[^.!?]+$/g);
  return (matches ?? [normalized])
    .map((piece) => normalizeTranscriptText(piece))
    .filter(Boolean);
}

function buildTimedSentences(segments: TimedTranscriptSegment[]): TimedSentence[] {
  const sentences: TimedSentence[] = [];
  let pendingText = '';
  let pendingStartSeconds: number | null = null;

  for (const segment of segments) {
    const pieces = splitIntoSentencePieces(segment.text);

    for (const piece of pieces) {
      if (!pendingText) {
        pendingStartSeconds = segment.startSeconds;
      }

      pendingText = joinText(pendingText, piece);

      if (endsSentence(piece) || endsSentence(pendingText)) {
        sentences.push({
          startSeconds: pendingStartSeconds ?? segment.startSeconds,
          text: pendingText,
        });
        pendingText = '';
        pendingStartSeconds = null;
      }
    }
  }

  if (pendingText) {
    sentences.push({
      startSeconds: pendingStartSeconds ?? 0,
      text: pendingText,
    });
  }

  return sentences;
}

function getParagraphSize(remainingSentences: number): number {
  if (remainingSentences <= 4) return remainingSentences;
  if (remainingSentences === 5) return 3;
  if (remainingSentences % 3 === 1) return 4;
  return 3;
}

export function groupTimedTranscript(
  segments: TimedTranscriptSegment[]
): string {
  const validSegments = segments
    .map((segment) => ({
      startSeconds: Number.isFinite(segment.startSeconds) ? Math.max(0, segment.startSeconds) : 0,
      text: normalizeTranscriptText(segment.text),
    }))
    .filter((segment) => segment.text.length > 0)
    .sort((a, b) => a.startSeconds - b.startSeconds);

  if (!validSegments.length) return '';

  const sentences = buildTimedSentences(validSegments);
  if (!sentences.length) return '';

  const paragraphs: Array<{ startSeconds: number; text: string }> = [];
  let index = 0;

  while (index < sentences.length) {
    const remaining = sentences.length - index;
    const paragraphSize = getParagraphSize(remaining);
    const block = sentences.slice(index, index + paragraphSize);

    if (block.length === 0) break;

    paragraphs.push({
      startSeconds: block[0].startSeconds,
      text: normalizeTranscriptText(block.map((sentence) => sentence.text).join(' ')),
    });

    index += paragraphSize;
  }

  return paragraphs
    .map((paragraph) => `[${formatTimestamp(paragraph.startSeconds)}] ${paragraph.text}`)
    .join('\n\n');
}
