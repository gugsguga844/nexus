import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient, createServerSupabase } from '@/lib/supabase-server';
import { checkRateLimit } from '@/lib/rate-limit';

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
      key: `delete-account:${user.id}`,
      limit: 3,
      windowMs: 60 * 60 * 1000,
    });
    if (!rateLimit.ok) {
      return NextResponse.json({ error: 'Too many deletion attempts. Please try again later.' }, { status: 429 });
    }

    const body = await request.json().catch(() => null);
    if (body?.confirmation !== 'DELETE') {
      return NextResponse.json({ error: 'Invalid confirmation.' }, { status: 400 });
    }

    const supabaseAdmin = createAdminClient();
    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(user.id, false);

    if (deleteError) {
      console.error('delete-account error:', deleteError);
      return NextResponse.json({ error: 'Failed to delete account.' }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('delete-account unexpected error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
