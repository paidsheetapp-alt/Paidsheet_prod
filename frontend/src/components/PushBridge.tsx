import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  PUSH_NAVIGATE_EVENT,
  PUSH_FOREGROUND_EVENT,
  consumePendingRoute,
} from "@/lib/pushNotifications";

/**
 * Bridges native push-notification events into the React Router.
 * Must be rendered INSIDE <BrowserRouter> so useNavigate() works.
 *
 * - Cold start: a notification tap that launched the app stashes a route before
 *   the router mounts; we flush it here on mount.
 * - Background tap: `push:navigate` events navigate the SPA.
 * - Foreground receipt: `push:foreground` shows an in-app toast (Android does
 *   not display a system notification while the app is open).
 */
export function PushBridge() {
  const navigate = useNavigate();

  useEffect(() => {
    // Flush any route captured before this component mounted (cold-start tap).
    const pending = consumePendingRoute();
    if (pending) navigate(pending);

    const onNavigate = (e: Event) => {
      const path = (e as CustomEvent<string>).detail;
      if (path) navigate(path);
    };

    const onForeground = (e: Event) => {
      const detail = (e as CustomEvent<{ title?: string; body?: string; route?: string | null }>).detail;
      if (!detail) return;
      toast(detail.title ?? "New notification", {
        description: detail.body,
        action: detail.route
          ? { label: "View", onClick: () => navigate(detail.route as string) }
          : undefined,
      });
    };

    window.addEventListener(PUSH_NAVIGATE_EVENT, onNavigate);
    window.addEventListener(PUSH_FOREGROUND_EVENT, onForeground);
    return () => {
      window.removeEventListener(PUSH_NAVIGATE_EVENT, onNavigate);
      window.removeEventListener(PUSH_FOREGROUND_EVENT, onForeground);
    };
  }, [navigate]);

  return null;
}
