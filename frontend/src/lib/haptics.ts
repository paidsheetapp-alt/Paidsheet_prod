// Tiny haptics wrapper. On native (Capacitor) it triggers real device vibration
// for a premium, tactile feel; on web it silently no-ops. Every call is
// fire-and-forget and swallows errors so a missing plugin never breaks a flow.

import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";

const native = Capacitor.isNativePlatform();

/** Light tap — for routine confirmations (sending a message, toggling). */
export function tapLight() {
  if (!native) return;
  Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
}

/** Medium tap — for meaningful actions (placing a bid, posting a task). */
export function tapMedium() {
  if (!native) return;
  Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {});
}

/** Success buzz — for completed, celebratory actions. */
export function notifySuccess() {
  if (!native) return;
  Haptics.notification({ type: NotificationType.Success }).catch(() => {});
}

/** Error buzz — for failures the user should feel. */
export function notifyError() {
  if (!native) return;
  Haptics.notification({ type: NotificationType.Error }).catch(() => {});
}
