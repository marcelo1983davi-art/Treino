/* ===== Service worker: abre offline e atualiza sozinho =====
   Troque o número da versão a cada publicação: o aparelho baixa os
   arquivos novos e apaga o cache antigo, sem precisar desinstalar. */
const VERSION = "1.6.2";
const CACHE = "marcelo-treino-v" + VERSION;
const CORE_FILES = [
  "./", "./index.html", "./privacidade.html", "./excluir-conta.html",
  "./css/styles.css", "./js/config.js", "./js/app.js",
  "./manifest.webmanifest", "./version.json",
  "./icons/icon.svg", "./icons/icon-192.png", "./icons/icon-512.png",
  "./icons/icon-maskable-512.png", "./icons/apple-touch-icon.png"
];
/* Biblioteca do Supabase (CDN): sem ela no cache, o app não abre
   de verdade sem internet. Guardada na instalação e no uso. */
const CDN_FILES = [
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      /* Um arquivo faltando (ex.: PNG ainda não gerado pelo workflow)
         não pode derrubar a instalação inteira do service worker. */
      .then((cache) => Promise.allSettled(
        [...CORE_FILES, ...CDN_FILES].map((url) =>
          cache.add(new Request(url, { cache: "no-store" })))))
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
  if (event.request.method !== "GET") return;
  /* Biblioteca do Supabase: cache primeiro, rede como reserva. */
  if (CDN_FILES.includes(url.href)) {
    event.respondWith(
      caches.match(event.request).then((hit) => hit || fetch(event.request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          return response;
        }))
    );
    return;
  }
  // Chamadas ao banco/autenticação nunca vão para o cache.
  if (url.origin !== self.location.origin) return;
  // version.json sempre busca a versão mais nova na rede.
  if (url.pathname.endsWith("version.json")) {
    event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
    return;
  }
  // Páginas e arquivos do app: rede primeiro, cache como reserva offline.
  event.respondWith(
    /* no-store: sem isso o cache HTTP do GitHub Pages (10 min) entrega
       a versão antiga mesmo com rede, e a atualização "não chega". */
    fetch(new Request(event.request, { cache: "no-store" }))
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        return response;
      })
      .catch(() => caches.match(event.request).then((hit) => hit || caches.match("./index.html")))
  );
});
