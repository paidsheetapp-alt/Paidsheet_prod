// Supabase Edge Function: notify-new-task
// Triggered by a Postgres webhook on INSERT to the `tasks` table.
// Sends a push notification to all registered doers about the new task.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { sendFCMNotification } from '../_shared/fcm.ts';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

Deno.serve(async (req) => {
  try {
    const payload = await req.json();
    const task = payload.record; // The newly inserted task row

    // Get all doers (role = 'doer') who have registered devices
    // excluding the task creator themselves
    const { data: doerDevices } = await supabase
      .from('user_devices')
      .select('fcm_token, user_id')
      .neq('user_id', task.asker_id);

    if (!doerDevices?.length) {
      return new Response(JSON.stringify({ sent: 0 }), { status: 200 });
    }

    // Only notify users who do tasks ('doer' or 'both') AND haven't opted out of
    // new-task broadcasts. This is what stops us blasting every registered device.
    const { data: doerProfiles } = await supabase
      .from('profiles')
      .select('id')
      .in('role', ['doer', 'both'])
      .eq('notify_new_tasks', true)
      .in('id', doerDevices.map((d: { user_id: string }) => d.user_id));

    if (!doerProfiles?.length) {
      return new Response(JSON.stringify({ sent: 0 }), { status: 200 });
    }

    const doerIds = new Set(doerProfiles.map((p: { id: string }) => p.id));
    const targetDevices = doerDevices.filter((d: { user_id: string }) => doerIds.has(d.user_id));

    const taskTitle = task.title?.length > 40 ? task.title.slice(0, 37) + '...' : task.title;
    const budget = task.base_amount ? `₹${task.base_amount}` : '';

    const notifTitle = `📋 New Task Posted ${budget}`;
    const notifBody = taskTitle;
    const notifLink = `/task/${task.id}`;

    // 1. Insert into notifications table
    const notificationsToInsert = Array.from(doerIds).map((doerId) => ({
      user_id: doerId,
      type: 'task_posted',
      title: notifTitle,
      body: notifBody,
      link: notifLink,
    }));
    
    if (notificationsToInsert.length > 0) {
      await supabase.from('notifications').insert(notificationsToInsert);
    }

    // 2. Send FCM V1 Push Notifications
    const results = await Promise.all(
      targetDevices.map((d: { fcm_token: string }) =>
        sendFCMNotification(
          d.fcm_token,
          notifTitle,
          notifBody,
          { type: 'task', task_id: task.id }
        )
      )
    );

    return new Response(JSON.stringify({ sent: results.length }), { status: 200 });
  } catch (err) {
    console.error('notify-new-task error:', err);
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }
});
