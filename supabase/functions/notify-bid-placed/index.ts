import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { sendFCMNotification } from '../_shared/fcm.ts';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

Deno.serve(async (req) => {
  try {
    const payload = await req.json();
    const bid = payload.record; // The newly inserted bid row

    if (!bid || !bid.task_id || !bid.doer_id) {
      return new Response(JSON.stringify({ error: 'Invalid payload' }), { status: 400 });
    }

    // Get task to find the asker
    const { data: task, error: taskError } = await supabase
      .from('tasks')
      .select('title, asker_id')
      .eq('id', bid.task_id)
      .single();

    if (taskError || !task) {
      throw new Error(`Task not found: ${taskError?.message}`);
    }

    // Get doer's name
    const { data: doer } = await supabase
      .from('profiles')
      .select('full_name')
      .eq('id', bid.doer_id)
      .single();

    const doerName = doer?.full_name ?? 'Someone';
    const notifTitle = '🔖 New Bid Placed';
    const notifBody = `${doerName} placed a bid of ₹${bid.amount} on your task "${task.title}".`;
    const notifLink = `/task/${bid.task_id}`;

    // 1. Insert into notifications table
    await supabase.from('notifications').insert({
      user_id: task.asker_id,
      type: 'bid_placed',
      title: notifTitle,
      body: notifBody,
      link: notifLink,
    });

    // 2. Fetch FCM tokens for the asker



    const { data: devices } = await supabase
      .from('user_devices')
      .select('fcm_token')
      .eq('user_id', task.asker_id);

    if (!devices?.length) {
      return new Response(JSON.stringify({ sent: 0, message: 'No devices found' }), { status: 200 });
    }

    // 3. Send FCM V1 Push Notifications
    const results = await Promise.all(
      devices.map((d: { fcm_token: string }) =>
        sendFCMNotification(
          d.fcm_token,
          notifTitle,
          notifBody,
          { type: 'bid_placed', task_id: bid.task_id }
        )
      )
    );

    return new Response(JSON.stringify({ sent: results.length }), { status: 200 });
  } catch (err) {
    console.error('notify-bid-placed error:', err);
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }
});
