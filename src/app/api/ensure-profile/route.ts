import { NextResponse } from 'next/server';
import { createAdminClient, createServerSupabase } from '@/lib/supabase-server';

const INITIAL_CREDITS = 5;

export async function POST() {
  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabaseAdmin = createAdminClient();
    const userMetadata = (user.user_metadata ?? {}) as {
      full_name?: string;
      name?: string;
      display_name?: string;
      avatar_url?: string;
      picture?: string;
    };

    const { data: existingProfile, error: fetchError } = await supabaseAdmin
      .from('profiles')
      .select('display_name, avatar_url, credits, identity_verified, verification_bonus_claimed')
      .eq('id', user.id)
      .single();

    // If profile exists, just return it.
    if (!fetchError && existingProfile) {
      return NextResponse.json({ ok: true, profile: existingProfile });
    }

    // Otherwise, create it with initial credits.
    const { error: upsertError } = await supabaseAdmin.from('profiles').upsert(
      {
        id: user.id,
        display_name: userMetadata.full_name ?? userMetadata.name ?? userMetadata.display_name ?? null,
        email: user.email ?? null,
        avatar_url: userMetadata.avatar_url ?? userMetadata.picture ?? null,
        credits: INITIAL_CREDITS,
        identity_verified: false,
        verification_bonus_claimed: false,
      },
      { onConflict: 'id' }
    );

    if (upsertError) {
      console.error('ensure-profile upsert error:', upsertError);
      return NextResponse.json({ error: 'Failed to create profile' }, { status: 500 });
    }

    const { data: profile, error: refetchError } = await supabaseAdmin
      .from('profiles')
      .select('display_name, avatar_url, credits, identity_verified, verification_bonus_claimed')
      .eq('id', user.id)
      .single();

    if (refetchError || !profile) {
      console.error('ensure-profile refetch error:', refetchError);
      return NextResponse.json({ error: 'Failed to load profile' }, { status: 500 });
    }

    return NextResponse.json({ ok: true, profile, created: true });
  } catch (err) {
    console.error('ensure-profile error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
