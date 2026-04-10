import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase, createAdminClient } from '@/lib/supabase-server';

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

    const body = await request.json().catch(() => ({}));
    const format = body?.format as string | undefined;

    if (format !== 'svg' && format !== 'pdf') {
      return NextResponse.json({ error: 'Invalid format' }, { status: 400 });
    }

    const supabaseAdmin = createAdminClient();

    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('credits')
      .eq('id', user.id)
      .single();

    if (profileError || !profile) {
      return NextResponse.json({ error: 'User profile not found' }, { status: 404 });
    }

    const creditsAvailable = profile.credits || 0;
    if (creditsAvailable < EXPORT_COST_CREDITS) {
      return NextResponse.json(
        {
          error: 'Insufficient credits',
          creditsRequired: EXPORT_COST_CREDITS,
          creditsAvailable,
        },
        { status: 402 }
      );
    }

    const { error: deductError } = await supabaseAdmin
      .from('profiles')
      .update({ credits: creditsAvailable - EXPORT_COST_CREDITS })
      .eq('id', user.id);

    if (deductError) {
      return NextResponse.json({ error: 'Credit deduction failed' }, { status: 500 });
    }

    return NextResponse.json({ ok: true, creditsDeducted: EXPORT_COST_CREDITS });
  } catch (error) {
    console.error('Export charge error:', error);
    return NextResponse.json({ error: 'Export charge failed' }, { status: 500 });
  }
}
