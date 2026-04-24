import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient, createServerSupabase } from '@/lib/supabase-server';
import { isSupportAdminEmail } from '@/lib/support-admin';

const ALLOWED_STATUSES = new Set(['open', 'reviewing', 'resolved', 'closed']);

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

    const body = await request.json().catch(() => null);
    const status = typeof body?.status === 'string' ? body.status : '';

    if (!ALLOWED_STATUSES.has(status)) {
      return NextResponse.json({ error: 'Invalid status.' }, { status: 400 });
    }

    const { id } = await params;
    const supabaseAdmin = createAdminClient();
    const { data, error } = await supabaseAdmin
      .from('support_requests')
      .update({ status })
      .eq('id', id)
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
      .single();

    if (error || !data) {
      console.error('support admin update error:', error);
      return NextResponse.json({ error: 'Failed to update support request.' }, { status: 500 });
    }

    return NextResponse.json({ request: data });
  } catch (err) {
    console.error('support admin update unexpected error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
