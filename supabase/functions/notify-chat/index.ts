// Supabase Edge Function: notify-chat
// Triggered by a Postgres webhook on INSERT to the `messages` table.
// Sends a push notification to the recipient of the new message.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { sendFCMNotification } from '../_shared/fcm.ts';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

Deno.serve(async (req) => {
  try {
    const payload = await req.json();
    const message = payload.record; // The newly inserted message row

    // Get sender's name
    const { data: sender } = await supabase
      .from('profiles')
      .select('full_name')
      .eq('id', message.sender_id)
      .single();

    // Get all participants of this chat except the sender
    const { data: participants } = await supabase
      .from('chat_participants')
      .select('user_id')
      .eq('chat_id', message.chat_id)
      .neq('user_id', message.sender_id);

    if (!participants?.length) {
      return new Response(JSON.stringify({ sent: 0 }), { status: 200 });
    }

    const recipientIds = participants.map((p: { user_id: string }) => p.user_id);

    // Get FCM tokens for all recipients
    const { data: devices } = await supabase
      .from('user_devices')
      .select('fcm_token')
      .in('user_id', recipientIds);

    if (!devices?.length) {
      return new Response(JSON.stringify({ sent: 0 }), { status: 200 });
    }

    const senderName = sender?.full_name ?? 'Someone';
    // content is null/empty for image- or file-only messages; FCM rejects an
    // empty notification body, so fall back to a sensible placeholder.
    const rawContent = (message.content ?? '').trim();
    const notifBody = !rawContent
      ? '📎 Sent an attachment'
      : rawContent.length > 60
        ? rawContent.slice(0, 57) + '...'
        : rawContent;

    // Send to all recipient devices
    const results = await Promise.all(
      devices.map((d: { fcm_token: string }) =>
        sendFCMNotification(
          d.fcm_token,
          `💬 ${senderName}`,
          notifBody,
          { type: 'chat', chat_id: message.chat_id }
        )
      )
    );

    return new Response(JSON.stringify({ sent: results.length }), { status: 200 });
  } catch (err) {
    console.error('notify-chat error:', err);
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }
});
