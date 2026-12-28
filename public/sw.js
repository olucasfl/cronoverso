// Funcionamento offline: guarda o que já foi aberto.
const CACHE = "cronoverso-v40";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/", "/buscar", "/cronologia", "/personagens", "/ranking"])).then(() => self.skipWaiting()));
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
    '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#08090b"><title>Sem internet · Cronoverso</title><body style="box-sizing:border-box;margin:0;min-height:100dvh;display:grid;place-content:center;justify-items:center;gap:1rem;padding:max(2rem,env(safe-area-inset-top)) max(1.5rem,env(safe-area-inset-right)) max(2rem,env(safe-area-inset-bottom)) max(1.5rem,env(safe-area-inset-left));background:#08090b;color:#eef0f4;font-family:system-ui,sans-serif;text-align:center"><h1 style="margin:0;text-transform:uppercase;border-bottom:4px solid #d7132f;padding-bottom:.4rem">Sem internet</h1><p style="margin:0;max-width:22rem;color:#9aa1ae;line-height:1.5">Esta tela ainda não foi aberta neste aparelho. O que você já abriu continua funcionando.</p><a href="" style="display:inline-block;min-width:14rem;padding:.9rem 1.4rem;background:#d7132f;color:#fff;border-radius:2rem;font-weight:700;text-decoration:none">Tentar de novo</a><a href="/" style="display:inline-block;padding:.8rem;color:#e5b654">Voltar para a trilha</a></body></html>',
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
