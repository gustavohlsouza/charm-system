import { charmAuth } from "@/features/charm/supabase-client";
import { charmFirebaseConfig, charmFirebaseVapidPublicKey } from "@/native/firebase-config";

export type WebPushStatus = "registered" | "permission-required" | "denied" | "unsupported" | "install-required" | "not-configured" | "error";

const env = import.meta.env;
const firebaseConfig = {
  apiKey: env["VITE_FIREBASE_API_KEY"] || charmFirebaseConfig.apiKey,
  authDomain: env["VITE_FIREBASE_AUTH_DOMAIN"] || charmFirebaseConfig.authDomain,
  projectId: env["VITE_FIREBASE_PROJECT_ID"] || charmFirebaseConfig.projectId,
  storageBucket: env["VITE_FIREBASE_STORAGE_BUCKET"] || charmFirebaseConfig.storageBucket,
  messagingSenderId: env["VITE_FIREBASE_MESSAGING_SENDER_ID"] || charmFirebaseConfig.messagingSenderId,
  appId: env["VITE_FIREBASE_APP_ID"] || charmFirebaseConfig.appId,
};
const vapidKey = env["VITE_FIREBASE_VAPID_KEY"] || charmFirebaseVapidPublicKey;
const deviceKey = "charm-push-device-v1";
const requiredConfig = [firebaseConfig.apiKey, firebaseConfig.authDomain, firebaseConfig.projectId,
  firebaseConfig.messagingSenderId, firebaseConfig.appId, vapidKey];

function isNativeRuntime() {
  return typeof window !== "undefined" &&
    (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true;
}

function isIos() {
  return typeof navigator !== "undefined" && /iPhone|iPad|iPod/i.test(navigator.userAgent);
}

function isStandalone() {
  return typeof window !== "undefined" && (window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true);
}

function metadataKey() {
  let id = localStorage.getItem(deviceKey);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(deviceKey, id);
  }
  return `charm_push_${id}`;
}

export function canUseWebPush() {
  return typeof window !== "undefined" && !isNativeRuntime() && "Notification" in window &&
    "serviceWorker" in navigator && "PushManager" in window;
}

export function webPushSetupStatus(): WebPushStatus | null {
  if (!canUseWebPush()) return "unsupported";
  if (isIos() && !isStandalone()) return "install-required";
  if (requiredConfig.some((value) => !value)) return "not-configured";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission !== "granted") return "permission-required";
  return null;
}

export async function registerCharmServiceWorker() {
  if (!("serviceWorker" in navigator)) return null;
  const script = new URL("/sw.js", window.location.origin);
  if (!requiredConfig.some((value) => !value)) {
    for (const [key, value] of Object.entries(firebaseConfig)) script.searchParams.set(key, value);
  }
  return navigator.serviceWorker.register(script.toString(), { scope: "/" });
}

async function getMessagingInstance() {
  const [{ getApps, initializeApp }, { getMessaging, isSupported }] = await Promise.all([
    import("firebase/app"), import("firebase/messaging"),
  ]);
  if (!(await isSupported())) return null;
  const app = getApps().find((item) => item.name === "charm-web-push") ??
    initializeApp(firebaseConfig, "charm-web-push");
  return getMessaging(app);
}

export async function enableWebPush(sessionToken: string, requestPermission: boolean): Promise<WebPushStatus> {
  if (!canUseWebPush()) return "unsupported";
  if (isIos() && !isStandalone()) return "install-required";
  if (requiredConfig.some((value) => !value)) return "not-configured";
  try {
    if (Notification.permission === "default" && requestPermission) {
      if (await Notification.requestPermission() !== "granted") return "denied";
    } else if (Notification.permission !== "granted") {
      return Notification.permission === "denied" ? "denied" : "permission-required";
    }
    const messaging = await getMessagingInstance();
    if (!messaging) return "unsupported";
    const registration = await registerCharmServiceWorker();
    if (!registration) return "unsupported";
    const [{ getToken }] = await Promise.all([import("firebase/messaging")]);
    const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: registration });
    if (!token) return "error";
    await charmAuth.updateMetadata(sessionToken, { [metadataKey()]: token });
    return "registered";
  } catch {
    return "error";
  }
}

export async function disableWebPush(sessionToken: string) {
  try {
    const messaging = await getMessagingInstance();
    if (messaging) {
      const { deleteToken } = await import("firebase/messaging");
      await deleteToken(messaging);
    }
  } finally {
    await charmAuth.updateMetadata(sessionToken, { [metadataKey()]: null });
  }
}

export function webPushStatusMessage(status: WebPushStatus) {
  switch (status) {
    case "registered": return "Notificações com o app fechado estão ativadas neste dispositivo.";
    case "permission-required": return "Toque em Ativar e permita as notificações para este app.";
    case "denied": return "As notificações estão bloqueadas. Altere a permissão do Charm nos Ajustes do iPhone.";
    case "unsupported": return "Este navegador não oferece suporte a notificações push do Charm.";
    case "install-required": return "No iPhone, primeiro use Compartilhar → Adicionar à Tela de Início e abra o Charm instalado.";
    case "not-configured": return "Falta configurar o app Web e a chave VAPID do Firebase para habilitar o push.";
    case "error": return "Não foi possível registrar este dispositivo. Confira a conexão e tente novamente.";
  }
}
