import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient, createServerSupabase } from '@/lib/supabase-server';
import { addCreditsToUser } from '@/lib/credits';
import { checkRateLimit } from '@/lib/rate-limit';

/**
 * POST /api/verify-identity
 *
 * Verifies a user's identity (CPF for Brazil, national ID for others)
 * and awards 10 bonus credits if not already claimed.
 *
 * Body: { country, cpf?, nationalId? }
 */

// ── CPF Validation (Brazilian algorithm) ──

function validateCPF(raw: string): boolean {
  // Strip non-digits
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 11) return false;

  // Reject known invalid sequences (all same digit)
  if (/^(\d)\1{10}$/.test(digits)) return false;

  // Check digit 1
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += parseInt(digits[i]) * (10 - i);
  }
  let remainder = (sum * 10) % 11;
  if (remainder === 10) remainder = 0;
  if (remainder !== parseInt(digits[9])) return false;

  // Check digit 2
  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += parseInt(digits[i]) * (11 - i);
  }
  remainder = (sum * 10) % 11;
  if (remainder === 10) remainder = 0;
  if (remainder !== parseInt(digits[10])) return false;

  return true;
}

// ── National ID basic validation ──

function validateNationalId(id: string): boolean {
  const cleaned = id.trim();
  // Basic length check: between 5 and 20 characters
  return cleaned.length >= 5 && cleaned.length <= 20;
}

// ── Uniqueness check (same ID not used by another user) ──

async function isIdAlreadyUsed(
  supabase: ReturnType<typeof createAdminClient>,
  cpfDigits: string,
  userId: string
): Promise<boolean> {
  // Check if any OTHER user already verified with this exact CPF
  const { data } = await supabase
    .from('profiles')
    .select('id')
    .eq('cpf', cpfDigits)
    .eq('identity_verified', true)
    .neq('id', userId)
    .limit(1);

  return (data?.length ?? 0) > 0;
}

const BONUS_CREDITS = 10;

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
      key: `verify-identity:${user.id}`,
      limit: 5,
      windowMs: 60 * 60 * 1000,
    });
    if (!rateLimit.ok) {
      return NextResponse.json({ error: 'Too many verification attempts. Please wait and try again later.' }, { status: 429 });
    }

    const body = await request.json();
    const { country, cpf, nationalId } = body as {
      country?: string;
      cpf?: string;
      nationalId?: string;
    };

    if (!country) {
      return NextResponse.json({ error: 'Missing country' }, { status: 400 });
    }

    const supabaseAdmin = createAdminClient();

    // 1. Check if bonus already claimed
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('credits, identity_verified, verification_bonus_claimed')
      .eq('id', user.id)
      .single();

    if (profileError || !profile) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
    }

    if (profile.verification_bonus_claimed) {
      return NextResponse.json(
        { error: 'Verification bonus already claimed', alreadyClaimed: true },
        { status: 409 }
      );
    }

    // 2. Validate the ID based on country
    let idValue: string;

    if (country === 'BR') {
      if (!cpf) {
        return NextResponse.json({ error: 'CPF is required for Brazil' }, { status: 400 });
      }
      if (!validateCPF(cpf)) {
        return NextResponse.json({ error: 'Invalid CPF. Please check and try again.' }, { status: 422 });
      }
      idValue = cpf.replace(/\D/g, ''); // store digits-only
    } else {
      if (!nationalId) {
        return NextResponse.json({ error: 'National ID is required' }, { status: 400 });
      }
      if (!validateNationalId(nationalId)) {
        return NextResponse.json(
          { error: 'Invalid ID. Must be between 5 and 20 characters.' },
          { status: 422 }
        );
      }
      idValue = nationalId.trim();
    }

    // 3. Uniqueness check — prevent Sybil
    const alreadyUsed = await isIdAlreadyUsed(supabaseAdmin, idValue, user.id);
    if (alreadyUsed) {
      return NextResponse.json(
        { error: 'This document has already been used for verification.' },
        { status: 409 }
      );
    }

    const { error: updateError } = await supabaseAdmin
      .from('profiles')
      .update({
        identity_verified: true,
        verification_bonus_claimed: true,
        cpf: idValue,
      })
      .eq('id', user.id);

    if (updateError) {
      console.error('Failed to update profile for verification:', updateError);
      return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });
    }

    const creditResult = await addCreditsToUser(user.id, BONUS_CREDITS, 'verification_bonus');
    if (!creditResult.ok) {
      return NextResponse.json({ error: creditResult.error }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      creditsAwarded: BONUS_CREDITS,
      newBalance: creditResult.creditsRemaining,
    });
  } catch (err) {
    console.error('Verify identity error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
