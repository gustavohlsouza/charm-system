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
