import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient, createServerSupabase } from '@/lib/supabase-server';
import { isSupportAdminEmail } from '@/lib/support-admin';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isSupportAdminEmail(user.email)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const status = request.nextUrl.searchParams.get('status');
    const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit') ?? 40), 1), 100);

    const supabaseAdmin = createAdminClient();
    let query = supabaseAdmin
      .from('support_requests')
      .select(`
        id,
        user_id,
        type,
        category,
        subject,
        message,
        status,
        admin_reply,
        replied_at,
        created_at,
        support_request_attachments (
          id,
          request_id,
          user_id,
          file_name,
          file_size,
          content_type,
          storage_path,
          created_at
        )
      `)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (status && ['open', 'reviewing', 'resolved', 'closed'].includes(status)) {
      query = query.eq('status', status);
    }

    const { data, error } = await query;

    if (error) {
      console.error('support admin load error:', error);
      return NextResponse.json({ error: 'Failed to load support requests.' }, { status: 500 });
    }

    const rows = data ?? [];
    const userIds = [...new Set(rows.map((row) => row.user_id).filter(Boolean))];

    let profilesById = new Map<string, { display_name: string | null; email: string | null }>();
    if (userIds.length > 0) {
      const { data: profiles, error: profilesError } = await supabaseAdmin
        .from('profiles')
        .select('id, display_name, email')
        .in('id', userIds);

      if (profilesError) {
        console.error('support admin profiles load error:', profilesError);
      } else {
        profilesById = new Map(
          (profiles ?? []).map((profile) => [
            profile.id,
            {
              display_name: profile.display_name ?? null,
              email: profile.email ?? null,
            },
          ])
        );
      }
    }

    const requests = rows.map((row) => ({
      ...row,
      profiles: profilesById.get(row.user_id) ?? null,
    }));

    return NextResponse.json({ requests });
  } catch (err) {
    console.error('support admin unexpected error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
