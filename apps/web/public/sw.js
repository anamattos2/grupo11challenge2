// O único recurso offline é uma página pública, sem código da aplicação.
const PREFIXO = "contacomela-interface-";
const CACHE = `${PREFIXO}v16`;
const PAGINA_OFFLINE = "/offline.html";

self.addEventListener("install", (evento) => {
    evento.waitUntil(caches.open(CACHE).then((cache) => cache.add(PAGINA_OFFLINE)));
    // Assume logo, sem esperar as abas fecharem: versões antigas guardavam o app
    // shell e não podem continuar servindo navegações offline.
    self.skipWaiting();
});

self.addEventListener("activate", (evento) => {
    evento.waitUntil(
        caches.keys()
            .then((nomes) => Promise.all(nomes
                .filter((nome) => nome.startsWith(PREFIXO) && nome !== CACHE)
                .map((nome) => caches.delete(nome))))
            .then(() => self.clients.claim()),
    );
});

self.addEventListener("fetch", (evento) => {
    const { request } = evento;
    const url = new URL(request.url);
    const api = url.pathname === "/api" || url.pathname.startsWith("/api/");
    if (request.method !== "GET" || request.mode !== "navigate" || url.origin !== self.location.origin || api) {
        return;
    }
    evento.respondWith(fetch(request).catch(async () => {
        const cache = await caches.open(CACHE);
        return await cache.match(PAGINA_OFFLINE) ?? Response.error();
    }));
});
