import { createAdminClient } from '@/lib/supabase-server';
import type { GeminiMapModelPreference } from '@/lib/gemini-models';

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
 * Web page extraction → priced like a lightweight document.
 * Minimum: 1 credit, then +1 credit roughly every 1500 words.
 */
export function calculateWebCost(wordCount: number): number {
  if (wordCount <= 0) return 1;
  return Math.max(1, Math.ceil(wordCount / 1500));
}

/**
 * Tab 2: Audio Upload → 1 credit per minute of audio duration.
 * Minimum: 1 credit
 */
export function calculateAudioCost(durationSeconds: number): number {
  if (durationSeconds <= 0) return 1;
  return Math.max(1, Math.ceil(durationSeconds / 60));
}

/** High-quality generation uses Pro models, so we add a small transparent surcharge. */
export function applyModelCreditSurcharge(
  baseCredits: number,
  modelPreference: GeminiMapModelPreference
): number {
  if (modelPreference === 'quality' || modelPreference === 'gemini-2.5-pro' || modelPreference === 'gemini-3.1-pro-preview') {
    return baseCredits + 1;
  }

  return baseCredits;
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

async function recordCreditTransaction(params: {
  userId: string;
  amount: number;
  balanceAfter: number;
  reason: string;
  metadata?: Record<string, unknown>;
}) {
  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin.from('credit_transactions').insert({
    user_id: params.userId,
    amount: params.amount,
    balance_after: params.balanceAfter,
    reason: params.reason,
    metadata: params.metadata ?? {},
  });

  if (error) {
    console.error('Failed to record credit transaction:', error);
  }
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
  creditsRequired: number,
  reason = 'credit_deduction',
  metadata?: Record<string, unknown>
): Promise<CreditCheckResult | CreditCheckError> {
  const supabaseAdmin = createAdminClient();
  const { data, error } = await supabaseAdmin.rpc('deduct_credits_if_available', {
    p_user_id: userId,
    p_credits: creditsRequired,
  });

  if (error) {
    console.error('Failed to deduct credits via RPC:', error);
    return { ok: false, status: 500, error: 'Credit deduction failed' };
  }

  const result = Array.isArray(data) ? data[0] : data;
  if (!result) {
    return { ok: false, status: 500, error: 'Credit deduction failed' };
  }

  if (!result.ok) {
    if (result.error === 'User profile not found') {
      return { ok: false, status: 404, error: result.error };
    }

    return {
      ok: false,
      status: 402,
      error: result.error || 'Insufficient credits',
      creditsRequired,
      creditsAvailable: typeof result.credits_remaining === 'number' ? result.credits_remaining : 0,
    };
  }

  const creditsRemaining = typeof result.credits_remaining === 'number' ? result.credits_remaining : 0;

  await recordCreditTransaction({
    userId,
    amount: -creditsRequired,
    balanceAfter: creditsRemaining,
    reason,
    metadata,
  });

  return {
    ok: true,
    creditsDeducted: creditsRequired,
    creditsRemaining,
  };
}

export async function addCreditsToUser(
  userId: string,
  creditsToAdd: number,
  reason: string,
  metadata?: Record<string, unknown>
): Promise<{ ok: true; creditsRemaining: number } | { ok: false; error: string }> {
  const supabaseAdmin = createAdminClient();
  const { data, error } = await supabaseAdmin.rpc('add_credits_to_profile', {
    p_user_id: userId,
    p_credits: creditsToAdd,
  });

  if (error) {
    console.error('Failed to add credits via RPC:', error);
    return { ok: false, error: 'Credit update failed' };
  }

  const result = Array.isArray(data) ? data[0] : data;
  const creditsRemaining = typeof result?.credits_remaining === 'number' ? result.credits_remaining : null;

  if (creditsRemaining === null) {
    return { ok: false, error: 'Credit update failed' };
  }

  await recordCreditTransaction({
    userId,
    amount: creditsToAdd,
    balanceAfter: creditsRemaining,
    reason,
    metadata,
  });

  return { ok: true, creditsRemaining };
}
