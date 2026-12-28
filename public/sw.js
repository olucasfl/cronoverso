// Funcionamento offline: guarda o que já foi aberto.
const CACHE = "cronoverso-v21";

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

// Tela nunca aberta: avisa, em vez de mostrar outra no lugar.
const semInternet = () =>
  new Response(
    '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sem internet · Cronoverso</title><body style="margin:0;min-height:100dvh;display:grid;place-content:center;gap:1rem;padding:2rem;background:#08090b;color:#eef0f4;font-family:system-ui,sans-serif;text-align:center"><h1>Sem internet</h1><p>Esta tela ainda não foi aberta neste aparelho.</p><p><a href="/" style="color:#e5b654">Voltar para a trilha</a></p></body></html>',
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );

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
        .catch(() => caches.match(request).then((achado) => achado ?? (request.mode === "navigate" ? semInternet() : Response.error()))),
    );
  }
});
