import { createAdminClient } from '@/lib/supabase-server';

/**
 * Shared credit management utility.
 *
 * Handles checking available credits, calculating cost, and deducting
 * from the user's profile in one atomic-ish flow.
 */

/* ─── Cost Calculators ─── */

/** Tab 1: AI Prompt → flat 1 credit */
export function calculatePromptCost(): number {
  return 1;
}

/**
 * Tab 3: YouTube → 1 credit per 5 min of video.
 * Uses transcript word count as a proxy (~150 words/min avg speaking rate).
 * Formula: Math.ceil((wordCount / 150) / 5)
 * Minimum: 1 credit
 */
export function calculateYouTubeCost(transcriptWordCount: number): number {
  if (transcriptWordCount <= 0) return 1;
  const estimatedMinutes = transcriptWordCount / 150;
  const credits = Math.ceil(estimatedMinutes / 5);
  return Math.max(1, credits);
}

/**
 * Tab 2: PDF Upload → 1 credit per 5 pages, or 1 credit per ~1500 words.
 * Uses page count if available, otherwise falls back to word count.
 * Minimum: 1 credit
 */
export function calculatePdfCost(pageCount?: number, wordCount?: number): number {
  if (pageCount && pageCount > 0) {
    return Math.max(1, Math.ceil(pageCount / 5));
  }
  if (wordCount && wordCount > 0) {
    return Math.max(1, Math.ceil(wordCount / 1500));
  }
  return 1;
}

/**
 * Tab 2: Audio Upload → 1 credit per minute of audio duration.
 * Minimum: 1 credit
 */
export function calculateAudioCost(durationSeconds: number): number {
  if (durationSeconds <= 0) return 1;
  return Math.max(1, Math.ceil(durationSeconds / 60));
}

/** Canvas micro-actions (subtitle generation, etc.) → flat 1 credit */
export function calculateMicroActionCost(): number {
  return 1;
}

/* ─── Check & Deduct ─── */

export interface CreditCheckResult {
  ok: true;
  creditsDeducted: number;
  creditsRemaining: number;
}

export interface CreditCheckError {
  ok: false;
  status: 402 | 404 | 500;
  error: string;
  creditsRequired?: number;
  creditsAvailable?: number;
}

/**
 * Check if the user has enough credits and deduct them.
 * Returns a discriminated union so the caller can branch easily.
 *
 * Usage:
 * ```
 * const result = await checkAndDeductCredits(userId, creditsRequired);
 * if (!result.ok) {
 *   return NextResponse.json(
 *     { error: result.error, creditsRequired: result.creditsRequired, creditsAvailable: result.creditsAvailable },
 *     { status: result.status }
 *   );
 * }
 * // proceed — result.creditsDeducted credits were consumed
 * ```
 */
export async function checkAndDeductCredits(
  userId: string,
  creditsRequired: number
): Promise<CreditCheckResult | CreditCheckError> {
  const supabaseAdmin = createAdminClient();

  // 1. Fetch current credits
  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('credits')
    .eq('id', userId)
    .single();

  if (profileError || !profile) {
    return { ok: false, status: 404, error: 'User profile not found' };
  }

  const available = profile.credits || 0;

  // 2. Check sufficiency
  if (available < creditsRequired) {
    return {
      ok: false,
      status: 402,
      error: 'Insufficient credits',
      creditsRequired,
      creditsAvailable: available,
    };
  }

  // 3. Deduct
  const newBalance = available - creditsRequired;
  const { error: deductError } = await supabaseAdmin
    .from('profiles')
    .update({ credits: newBalance })
    .eq('id', userId);

  if (deductError) {
    console.error('Failed to deduct credits:', deductError);
    return { ok: false, status: 500, error: 'Credit deduction failed' };
  }

  return { ok: true, creditsDeducted: creditsRequired, creditsRemaining: newBalance };
}
