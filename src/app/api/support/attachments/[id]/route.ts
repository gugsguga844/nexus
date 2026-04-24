import { NextResponse } from 'next/server';
import { createAdminClient, createServerSupabase } from '@/lib/supabase-server';
import { isSupportAdminEmail } from '@/lib/support-admin';

export async function GET(
  _request: Request,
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

    const { id } = await params;
    const supabaseAdmin = createAdminClient();
    const { data: attachment, error } = await supabaseAdmin
      .from('support_request_attachments')
      .select('id, user_id, storage_path')
      .eq('id', id)
      .single();

    if (error || !attachment) {
      return NextResponse.json({ error: 'Attachment not found.' }, { status: 404 });
    }

    const isOwner = attachment.user_id === user.id;
    const isAdmin = isSupportAdminEmail(user.email);

    if (!isOwner && !isAdmin) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { data: signed, error: signedError } = await supabaseAdmin.storage
      .from('support-attachments')
      .createSignedUrl(attachment.storage_path, 60 * 10);

    if (signedError || !signed?.signedUrl) {
      console.error('support attachment sign error:', signedError);
      return NextResponse.json({ error: 'Failed to open attachment.' }, { status: 500 });
    }

    return NextResponse.json({ url: signed.signedUrl });
  } catch (err) {
    console.error('support attachment unexpected error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
