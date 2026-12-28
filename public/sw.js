// Funcionamento offline: guarda o que já foi aberto.
const CACHE = "cronoverso-v11";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/", "/cronologia", "/personagens", "/ranking"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((chaves) => Promise.all(chaves.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin || url.pathname === "/api/mcp") return;

  const guardar = (resposta) => {
    if (resposta.ok) {
      const copia = resposta.clone();
      caches.open(CACHE).then((c) => c.put(request, copia));
    }
    return resposta;
  };
  // Arquivos com hash não mudam: cache primeiro. O resto: rede primeiro.
  if (url.pathname.startsWith("/_next/static/")) {
    e.respondWith(caches.match(request).then((achado) => achado ?? fetch(request).then(guardar)));
  } else {
    e.respondWith(
      fetch(request)
        .then(guardar)
        .catch(() => caches.match(request).then((achado) => achado ?? (request.mode === "navigate" ? caches.match("/") : Response.error()))),
    );
  }
});
