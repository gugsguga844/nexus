import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { checkAndDeductCredits } from '@/lib/credits';
import { checkRateLimit } from '@/lib/rate-limit';

const EXPORT_COST_CREDITS = 5;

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
      key: `export-charge:${user.id}`,
      limit: 20,
      windowMs: 10 * 60 * 1000,
    });
    if (!rateLimit.ok) {
      return NextResponse.json({ error: 'Too many export requests. Please wait a moment and try again.' }, { status: 429 });
    }

    const body = await request.json().catch(() => ({}));
    const format = body?.format as string | undefined;

    if (format !== 'svg' && format !== 'pdf') {
      return NextResponse.json({ error: 'Invalid format' }, { status: 400 });
    }

    const charge = await checkAndDeductCredits(user.id, EXPORT_COST_CREDITS, 'export_charge', { format });
    if (!charge.ok) {
      return NextResponse.json(
        {
          error: charge.error,
          creditsRequired: charge.creditsRequired,
          creditsAvailable: charge.creditsAvailable,
        },
        { status: charge.status }
      );
    }

    return NextResponse.json({ ok: true, creditsDeducted: EXPORT_COST_CREDITS });
  } catch (error) {
    console.error('Export charge error:', error);
    return NextResponse.json({ error: 'Export charge failed' }, { status: 500 });
  }
}
