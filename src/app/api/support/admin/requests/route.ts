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
        created_at,
        profiles:user_id (
          display_name,
          email
        ),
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

    return NextResponse.json({ requests: data ?? [] });
  } catch (err) {
    console.error('support admin unexpected error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
