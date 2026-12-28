import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { charmAuth } from "@/features/charm/supabase-client";

const deviceKey = "charm-push-device-v1";
function metadataKey() {
  let id = localStorage.getItem(deviceKey);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(deviceKey, id);
  }
  return `charm_push_${id}`;
}
export async function registerPushDevice(sessionToken: string, deviceToken: string) {
  await charmAuth.updateMetadata(sessionToken, { [metadataKey()]: deviceToken });
}
export async function removePushDevice(sessionToken: string) {
  if (!Capacitor.isNativePlatform()) return;
  await charmAuth.updateMetadata(sessionToken, { [metadataKey()]: null });
}
export async function clearLocalReminders(userId: string) {
  if (!Capacitor.isNativePlatform()) return;
  const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
    .filter((key): key is string => Boolean(key?.startsWith("charm-activity-v1:") &&
      key.includes(`:${userId}:`) && key.endsWith(":scheduled")));
  for (const key of keys) {
    try {
      const ids = JSON.parse(localStorage.getItem(key) ?? "[]") as number[];
      if (ids.length) await LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) });
      localStorage.removeItem(key);
    } catch { /* A later reconciliation can clear remaining reminders. */ }
  }
}
