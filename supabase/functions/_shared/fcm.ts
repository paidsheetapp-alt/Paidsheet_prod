/**
 * Shared helper for sending FCM push notifications using the FCM HTTP V1 API.
 * Uses a Google Service Account JSON stored in the FCM_SERVICE_ACCOUNT secret.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Admin client used to prune dead tokens. Created lazily so importing this
// module never fails if the env isn't set (e.g. during local type checks).
let _admin: ReturnType<typeof createClient> | null = null;
function admin() {
  if (!_admin) {
    _admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );
  }
  return _admin;
}

/**
 * Deletes an FCM token that FCM has told us is permanently invalid
 * (app uninstalled / token rotated). Best-effort; never throws.
 */
async function pruneDeadToken(token: string) {
  try {
    await admin().from('user_devices').delete().eq('fcm_token', token);
    console.log('[FCM] Pruned dead token');
  } catch (err) {
    console.error('[FCM] Failed to prune token:', String(err));
  }
}

interface ServiceAccount {
  project_id: string;
  private_key_id: string;
  private_key: string;
  client_email: string;
}

/**
 * Creates a signed JWT for Google OAuth2 service account authentication.
 */
async function createSignedJWT(serviceAccount: ServiceAccount): Promise<string> {
  const header = { alg: 'RS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: serviceAccount.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  };

  const encode = (obj: object) =>
    btoa(JSON.stringify(obj)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');

  const signingInput = `${encode(header)}.${encode(payload)}`;

  // Import the private key
  const pemKey = serviceAccount.private_key.replace(/\\n/g, '\n');
  const keyData = pemKey
    .replace('-----BEGIN PRIVATE KEY-----', '')
    .replace('-----END PRIVATE KEY-----', '')
    .replace(/\s/g, '');
  const binaryKey = Uint8Array.from(atob(keyData), (c) => c.charCodeAt(0));

  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    binaryKey.buffer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );

  const encodedSig = btoa(String.fromCharCode(...new Uint8Array(signature)))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  return `${signingInput}.${encodedSig}`;
}

/**
 * Exchanges a signed JWT for a Google OAuth2 access token.
 */
async function getAccessToken(serviceAccount: ServiceAccount): Promise<string> {
  const jwt = await createSignedJWT(serviceAccount);
  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });
  const data = await resp.json();
  if (!data.access_token) {
    throw new Error(`Failed to get access token: ${JSON.stringify(data)}`);
  }
  return data.access_token;
}

/**
 * Sends a push notification to a single FCM device token using the V1 API.
 */
export async function sendFCMNotification(
  token: string,
  title: string,
  body: string,
  data: Record<string, string> = {}
): Promise<unknown> {
  const serviceAccountRaw = Deno.env.get('FCM_SERVICE_ACCOUNT');
  if (!serviceAccountRaw) {
    console.error('[FCM] Missing FCM_SERVICE_ACCOUNT secret');
    return;
  }

  const serviceAccount: ServiceAccount = JSON.parse(serviceAccountRaw);
  const accessToken = await getAccessToken(serviceAccount);

  const response = await fetch(
    `https://fcm.googleapis.com/v1/projects/${serviceAccount.project_id}/messages:send`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        message: {
          token,
          notification: { title, body },
          android: { priority: 'HIGH', notification: { sound: 'default' } },
          data,
        },
      }),
    }
  );

  const result = await response.json();
  if (!response.ok) {
    console.error('[FCM] Send error:', JSON.stringify(result));

    // If FCM says the token is permanently invalid, remove it so we stop
    // trying to reach a device that no longer exists.
    const status = result?.error?.status;
    const errorCode = result?.error?.details?.find(
      (d: { errorCode?: string }) => d?.errorCode
    )?.errorCode;
    const tokenIsDead =
      response.status === 404 ||
      status === 'NOT_FOUND' ||
      status === 'UNREGISTERED' ||
      errorCode === 'UNREGISTERED';
    if (tokenIsDead) {
      await pruneDeadToken(token);
    }
  }
  return result;
}
