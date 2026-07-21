import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import type { Token, PushNotificationSchema, ActionPerformed } from '@capacitor/push-notifications';
import { getToken } from './authClient';

const BASE = import.meta.env.VITE_API_URL ?? "";

// Keys used to bridge native push events into the React app.
export const PUSH_NAVIGATE_EVENT = 'push:navigate';
export const PUSH_FOREGROUND_EVENT = 'push:foreground';
const PENDING_ROUTE_KEY = 'ps_push_pending_route';
const FCM_TOKEN_KEY = 'ps_fcm_token';

// Guard so listeners are only ever attached once, even if AppLayout remounts.
let initialized = false;

/**
 * Maps a notification's `data` payload to an in-app route.
 * Returns null if the notification isn't deep-linkable.
 */
function routeForData(data: Record<string, unknown> | undefined): string | null {
  if (!data) return null;
  const type = data.type as string | undefined;
  if (type === 'chat' && data.chat_id) return `/chat/${data.chat_id}`;
  if (data.task_id && (type === 'task' || type === 'task_posted' || type === 'bid_accepted' || type === 'bid_placed')) {
    return `/task/${data.task_id}`;
  }
  return null;
}

/**
 * Deep-link handler. Because the app uses BrowserRouter (path-based, not hash),
 * we can't just set window.location.hash. Instead we dispatch an event that the
 * in-app PushBridge listens for and turns into a router navigation. If the app
 * was launched cold from a killed state, the bridge may not be mounted yet, so
 * we also stash the route and let the bridge flush it on mount.
 */
function navigateTo(path: string | null) {
  if (!path) return;
  try {
    sessionStorage.setItem(PENDING_ROUTE_KEY, path);
  } catch {
    /* ignore storage errors */
  }
  window.dispatchEvent(new CustomEvent(PUSH_NAVIGATE_EVENT, { detail: path }));
}

/** Read and clear the route stashed by a cold-start notification tap. */
export function consumePendingRoute(): string | null {
  try {
    const path = sessionStorage.getItem(PENDING_ROUTE_KEY);
    if (path) sessionStorage.removeItem(PENDING_ROUTE_KEY);
    return path;
  } catch {
    return null;
  }
}

/**
 * Save the device FCM token to backend so the server can send targeted
 * push notifications to this device.
 */
async function registerTokenWithServer(token: string) {
  try {
    const jwt = getToken();
    if (!jwt) {
      console.warn('[Push] No active session; skipping token registration');
      return;
    }

    const r = await fetch(`${BASE}/api/auth/register-device`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${jwt}`,
      },
      body: JSON.stringify({ fcm_token: token, platform: Capacitor.getPlatform() }),
    });

    if (!r.ok) {
      const data = await r.json().catch(() => ({}));
      console.error(`[Push] Backend error registering token: ${data.error || r.status}`);
      return;
    }

    // Remember the token locally so we can unregister it on logout.
    try {
      localStorage.setItem(FCM_TOKEN_KEY, token);
    } catch {
      /* ignore */
    }
    console.log('[Push] Token registered');
  } catch (err) {
    console.error(`[Push] Failed to register token: ${String(err)}`);
  }
}

/**
 * Remove this device's token from the backend. Call this on logout BEFORE the
 * auth session is cleared, otherwise the next user on this device inherits the
 * previous user's notifications.
 */
export async function unregisterPushToken() {
  if (!Capacitor.isNativePlatform()) return;
  let token: string | null = null;
  try {
    token = localStorage.getItem(FCM_TOKEN_KEY);
  } catch {
    /* ignore */
  }
  if (!token) return;

  const jwt = getToken();
  if (!jwt) return;

  try {
    await fetch(`${BASE}/api/auth/unregister-device`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${jwt}`,
      },
      body: JSON.stringify({ fcm_token: token }),
    });
  } catch (err) {
    console.error(`[Push] Failed to unregister token: ${String(err)}`);
  } finally {
    try {
      localStorage.removeItem(FCM_TOKEN_KEY);
    } catch {
      /* ignore */
    }
  }
}

/**
 * Initialize Capacitor Push Notifications.
 * - Requests permission on first run
 * - Registers device token with backend
 * - Sets up foreground + tap listeners
 * Safe to call multiple times; only the first call does the setup.
 */
export async function initPushNotifications() {
  // Only run in native Capacitor context (iOS / Android)
  if (!Capacitor.isNativePlatform()) return;
  if (initialized) return;
  initialized = true;

  // Check & request permission
  let permStatus = await PushNotifications.checkPermissions();
  if (permStatus.receive !== 'granted') {
    permStatus = await PushNotifications.requestPermissions();
  }
  if (permStatus.receive !== 'granted') {
    console.warn('[Push] Permission not granted');
    initialized = false; // allow a retry on a later mount
    return;
  }

  // Clear any stale listeners from a previous session, then attach fresh ones
  // BEFORE register() so no events fire into the void.
  await PushNotifications.removeAllListeners();

  PushNotifications.addListener('registration', (token: Token) => {
    registerTokenWithServer(token.value);
  });

  PushNotifications.addListener('registrationError', (error) => {
    console.error('[Push] Registration error:', JSON.stringify(error));
  });

  // App is in the foreground when this fires. On Android the OS does NOT show a
  // system notification in this case, so we surface an in-app toast instead.
  PushNotifications.addListener(
    'pushNotificationReceived',
    (notification: PushNotificationSchema) => {
      window.dispatchEvent(
        new CustomEvent(PUSH_FOREGROUND_EVENT, {
          detail: {
            title: notification.title,
            body: notification.body,
            route: routeForData(notification.data),
          },
        })
      );
    }
  );

  // User tapped a notification (app was in background or killed).
  PushNotifications.addListener(
    'pushNotificationActionPerformed',
    (action: ActionPerformed) => {
      navigateTo(routeForData(action.notification.data));
    }
  );

  // Register with FCM / APNS (AFTER listeners are set up).
  await PushNotifications.register();
}
