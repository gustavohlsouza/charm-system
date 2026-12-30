// Service worker do Charm: mantém o app instalável como PWA sem armazenar nada em cache.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // Passagem direta: todas as respostas continuam vindo do servidor.
});

// O Firebase Web Messaging usa o mesmo service worker da PWA. A configuração
// pública é acrescentada à URL do worker quando o push web estiver configurado.
const firebaseConfig = new URL(self.location.href).searchParams;
if (firebaseConfig.has("apiKey") && firebaseConfig.has("projectId") &&
    firebaseConfig.has("messagingSenderId") && firebaseConfig.has("appId")) {
  importScripts("https://www.gstatic.com/firebasejs/13.5.1/firebase-app-compat.js");
  importScripts("https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging-compat.js");
  firebase.initializeApp({
    apiKey: firebaseConfig.get("apiKey"),
    authDomain: firebaseConfig.get("authDomain"),
    projectId: firebaseConfig.get("projectId"),
    storageBucket: firebaseConfig.get("storageBucket"),
    messagingSenderId: firebaseConfig.get("messagingSenderId"),
    appId: firebaseConfig.get("appId"),
  });
  const messaging = firebase.messaging();
  messaging.onBackgroundMessage((payload) => {
    const title = payload.notification?.title ?? "Aviso do Charm";
    const options = {
      body: payload.notification?.body ?? "Abra o Charm para consultar os detalhes.",
      icon: "/pwa-192.png",
      badge: "/pwa-192.png",
      tag: payload.data?.eventId,
      data: payload.data ?? {},
    };
    return self.registration.showNotification(title, options);
  });
  self.addEventListener("notificationclick", (event) => {
    event.notification.close();
    event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      const existing = clients.find((client) => "focus" in client);
      return existing ? existing.focus() : self.clients.openWindow("/");
    }));
  });
}
