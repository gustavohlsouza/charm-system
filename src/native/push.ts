import { Capacitor } from "@capacitor/core";
import { PushNotifications, type ActionPerformed, type PushNotificationSchema } from "@capacitor/push-notifications";

export async function listenAndroidPush(callbacks: {
  registered: (token: string) => void;
  failed: () => void;
  received: (notification: PushNotificationSchema) => void;
  opened: (action: ActionPerformed) => void;
}) {
  if (Capacitor.getPlatform() !== "android") return () => {};
  const handles = await Promise.all([
    PushNotifications.addListener("registration", (token) => callbacks.registered(token.value)),
    PushNotifications.addListener("registrationError", () => callbacks.failed()),
    PushNotifications.addListener("pushNotificationReceived", callbacks.received),
    PushNotifications.addListener("pushNotificationActionPerformed", callbacks.opened),
  ]);
  return () => { handles.forEach((handle) => void handle.remove()); };
}

export async function enableAndroidPush(requestPermission: boolean) {
  if (Capacitor.getPlatform() !== "android") return "unavailable" as const;
  const permission = requestPermission
    ? await PushNotifications.requestPermissions()
    : await PushNotifications.checkPermissions();
  if (permission.receive !== "granted") return "denied" as const;
  await PushNotifications.register();
  return "registering" as const;
}
