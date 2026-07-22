// auth-email-hook — Supabase Auth Hook (Send Email hook)
// Receives an auth event from Supabase, renders the email template,
// and enqueues it for SMTP delivery by process-email-queue.
//
// Configure in Supabase Dashboard → Auth → Hooks → Send Email Hook
// pointing at this function's URL.

import * as React from 'npm:react@18.3.1'
import { renderAsync } from 'npm:@react-email/components@0.0.22'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { SignupEmail } from '../_shared/email-templates/signup.tsx'
import { InviteEmail } from '../_shared/email-templates/invite.tsx'
import { MagicLinkEmail } from '../_shared/email-templates/magic-link.tsx'
import { RecoveryEmail } from '../_shared/email-templates/recovery.tsx'
import { EmailChangeEmail } from '../_shared/email-templates/email-change.tsx'
import { ReauthenticationEmail } from '../_shared/email-templates/reauthentication.tsx'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
}

const SITE_NAME = 'PaidSheet'
const ROOT_DOMAIN = 'dtu.ac.in'

const EMAIL_SUBJECTS: Record<string, string> = {
  signup: 'Confirm your PaidSheet account',
  invite: "You've been invited to PaidSheet",
  magiclink: 'Your PaidSheet login code',
  recovery: 'Reset your PaidSheet password',
  email_change: 'Confirm your new email — PaidSheet',
  reauthentication: 'Your PaidSheet verification code',
}

const EMAIL_TEMPLATES: Record<string, React.ComponentType<any>> = {
  signup: SignupEmail,
  invite: InviteEmail,
  magiclink: MagicLinkEmail,
  recovery: RecoveryEmail,
  email_change: EmailChangeEmail,
  reauthentication: ReauthenticationEmail,
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const smtpFrom = Deno.env.get('SMTP_FROM') ?? `${SITE_NAME} <noreply@${ROOT_DOMAIN}>`

  if (!supabaseUrl || !supabaseServiceKey) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
    return new Response(JSON.stringify({ error: 'Server configuration error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  // Parse the auth hook payload sent by Supabase
  let payload: any
  try {
    payload = await req.json()
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  // Supabase Auth Hook sends: { user: {...}, email_data: { token, token_hash, redirect_to, ... }, type: "signup"|"magiclink"|... }
  const emailType: string = payload?.type ?? payload?.data?.action_type ?? 'magiclink'
  const recipientEmail: string = payload?.user?.email ?? payload?.data?.email ?? ''
  const token: string = payload?.email_data?.token ?? payload?.data?.token ?? ''
  const confirmationUrl: string = payload?.email_data?.redirect_to ?? payload?.data?.url ?? `https://${ROOT_DOMAIN}`

  if (!recipientEmail) {
    return new Response(JSON.stringify({ error: 'No recipient email in payload' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const EmailTemplate = EMAIL_TEMPLATES[emailType]
  if (!EmailTemplate) {
    // Unknown type — fall through so Supabase uses its default template
    return new Response(JSON.stringify({ success: true, skipped: true }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const templateProps = {
    siteName: SITE_NAME,
    siteUrl: `https://${ROOT_DOMAIN}`,
    recipient: recipientEmail,
    confirmationUrl,
    token,
    email: recipientEmail,
    oldEmail: payload?.data?.old_email,
    newEmail: payload?.data?.new_email,
  }

  const html = await renderAsync(React.createElement(EmailTemplate, templateProps))
  const text = await renderAsync(React.createElement(EmailTemplate, templateProps), { plainText: true })

  const supabase = createClient(supabaseUrl, supabaseServiceKey)
  const messageId = crypto.randomUUID()

  await supabase.from('email_send_log').insert({
    message_id: messageId,
    template_name: emailType,
    recipient_email: recipientEmail,
    status: 'pending',
  })

  const { error: enqueueError } = await supabase.rpc('enqueue_email', {
    queue_name: 'auth_emails',
    payload: {
      message_id: messageId,
      to: recipientEmail,
      from: smtpFrom,
      subject: EMAIL_SUBJECTS[emailType] ?? `${SITE_NAME} notification`,
      html,
      text,
      label: emailType,
      queued_at: new Date().toISOString(),
    },
  })

  if (enqueueError) {
    console.error('Failed to enqueue auth email', { error: enqueueError, emailType, recipientEmail })
    return new Response(JSON.stringify({ error: 'Failed to enqueue email' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  console.log('Auth email enqueued', { emailType, recipientEmail, messageId })
  return new Response(JSON.stringify({ success: true }), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
})
