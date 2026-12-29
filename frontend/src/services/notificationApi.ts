import type { NotificationSettings } from "@/types/notification";

import { api } from "./http";

export function getNotificationSettings(): Promise<NotificationSettings> {
  return api("/api/notifications/settings");
}

export function saveNotificationSettings(
  settings: Pick<NotificationSettings, "email" | "expiryDays" | "alertFrequency">,
): Promise<NotificationSettings> {
  return api("/api/notifications/settings", { method: "PUT", body: settings });
}

/** Sends a trial mail; fails with the reason when it does not leave. */
export function sendTestMail(): Promise<void> {
  return api("/api/notifications/test", { method: "POST" });
}
