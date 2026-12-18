/* ===== Service worker: abre offline e atualiza sozinho =====
   Troque o número da versão a cada publicação: o aparelho baixa os
   arquivos novos e apaga o cache antigo, sem precisar desinstalar. */
const VERSION = "1.0.1";
const CACHE = "marcelo-treino-v" + VERSION;
const CORE_FILES = [
  "./", "./index.html", "./privacidade.html", "./excluir-conta.html",
  "./css/styles.css", "./js/config.js", "./js/app.js",
  "./manifest.webmanifest", "./version.json",
  "./icons/icon.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(CORE_FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  // Chamadas ao banco/autenticação nunca vão para o cache.
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  // version.json sempre busca a versão mais nova na rede.
  if (url.pathname.endsWith("version.json")) {
    event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
    return;
  }
  // Páginas e arquivos do app: rede primeiro, cache como reserva offline.
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        return response;
      })
      .catch(() => caches.match(event.request).then((hit) => hit || caches.match("./index.html")))
  );
});
