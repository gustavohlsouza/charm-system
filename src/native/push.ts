import { Capacitor } from "@capacitor/core";
import { PushNotifications, type ActionPerformed } from "@capacitor/push-notifications";

// The caller supplies the existing backend integration and notification navigation.
export async function registerAndroidPush(
  onToken: (token: string) => Promise<void>,
  onOpen: (action: ActionPerformed) => void,
) {
  if (!Capacitor.isNativePlatform()) return () => undefined;
  const permission = await PushNotifications.requestPermissions();
  if (permission.receive !== "granted") return () => undefined;
  const tokenListener = await PushNotifications.addListener("registration", (token) => {
    void onToken(token.value);
  });
  const openListener = await PushNotifications.addListener("pushNotificationActionPerformed", onOpen);
  await PushNotifications.register();
  return () => {
    void tokenListener.remove();
    void openListener.remove();
  };
}
