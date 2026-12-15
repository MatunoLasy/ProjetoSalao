/* LUMA · funciona sem internet depois da primeira visita.
   Troque a versão sempre que publicar arquivos novos. */
const VERSION = "luma-v2";
const FILES = [
  "app.html", "index.html", "assinar.html", "manifest.webmanifest",
  "styles.css", "plants.css", "auth.css", "landing.css", "checkout.css",
  "auth.js", "js/core.js", "js/agenda.js", "js/comandas.js", "js/clientes.js", "js/whatsapp.js", "js/kashback.js", "js/gestao.js",
  "js/cadastros.js", "js/busca.js", "js/extras.js", "js/hoje.js", "js/backup.js", "js/demo.js", "js/plants.js", "js/pwa.js", "js/config.js", "js/cloud.js", "js/vendor/supabase.js",
  "js/landing.js", "js/checkout.js",
  "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png", "icons/favicon-64.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Arquivos do site: usa a internet quando há (versão mais nova) e a cópia guardada quando não há.
// Fontes do Google: cópia guardada primeiro.
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === location.origin;
  const isFont = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!sameOrigin && !isFont) return; // WhatsApp, CEP etc. nunca passam pelo cache
  if (isFont) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); return res;
    })));
    return;
  }
  if (url.pathname.endsWith(".mp4")) return; // vídeo: direto da internet
  e.respondWith(fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || (req.mode === "navigate" ? caches.match("app.html") : Response.error()))));
});
