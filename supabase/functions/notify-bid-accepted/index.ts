// Supabase Edge Function: notify-bid-accepted
// Triggered by a Postgres webhook on UPDATE to the `bids` table where status = 'accepted'.
// Sends a push notification to the doer whose bid was accepted.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { sendFCMNotification } from '../_shared/fcm.ts';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

Deno.serve(async (req) => {
  try {
    const payload = await req.json();
    const bid = payload.record;      // The updated bid row
    const oldBid = payload.old_record; // The previous state

    // Only fire if the status just changed TO 'accepted'
    if (bid.status !== 'accepted' || oldBid?.status === 'accepted') {
      return new Response(JSON.stringify({ skipped: true }), { status: 200 });
    }

    // Get the task title for context
    const { data: task } = await supabase
      .from('tasks')
      .select('title')
      .eq('id', bid.task_id)
      .single();

    // Get the doer's FCM tokens
    const { data: devices } = await supabase
      .from('user_devices')
      .select('fcm_token')
      .eq('user_id', bid.doer_id);

    if (!devices?.length) {
      return new Response(JSON.stringify({ sent: 0 }), { status: 200 });
    }

    const taskTitle = task?.title
      ? (task.title.length > 40 ? task.title.slice(0, 37) + '...' : task.title)
      : 'a task';

    const notifTitle = '🎉 Bid Accepted!';
    const notifBody = `Your bid on "${taskTitle}" was accepted. Get started!`;

    // 1. Insert into notifications table
    await supabase.from('notifications').insert({
      user_id: bid.doer_id,
      type: 'bid_accepted',
      title: notifTitle,
      body: notifBody,
      link: `/task/${bid.task_id}`,
    });

    // 2. Send FCM V1 Push Notifications
    const results = await Promise.all(
      devices.map((d: { fcm_token: string }) =>
        sendFCMNotification(
          d.fcm_token,
          notifTitle,
          notifBody,
          { type: 'bid_accepted', task_id: bid.task_id }
        )
      )
    );

    return new Response(JSON.stringify({ sent: results.length }), { status: 200 });
  } catch (err) {
    console.error('notify-bid-accepted error:', err);
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }
});
