// Guarda somente a interface. Respostas de /api nunca entram no cache, pois a
// política de dados financeiros offline ainda não foi definida (pendência P10).
const PREFIXO = "contacomela-interface-";
const CACHE = `${PREFIXO}v15`;
const INTERFACE = ["/", "/manifest.webmanifest", "/favicon.ico", "/icons/logo.png", "/icons/porquinho.png", "/icons/porquinho-sem-moedas.png", "/icons/favicon-porquinho-32.png", "/icons/favicon-porquinho-64.png", "/icons/icon-192.png"];

self.addEventListener("install", (evento) => {
    evento.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(INTERFACE)));
    self.skipWaiting();
});

self.addEventListener("activate", (evento) => {
    evento.waitUntil(
        caches
            .keys()
            // Só remove versões antigas da própria interface; caches de outros
            // usos na mesma origem ficam intactos.
            .then((nomes) =>
                Promise.all(
                    nomes
                        .filter((nome) => nome.startsWith(PREFIXO) && nome !== CACHE)
                        .map((nome) => caches.delete(nome)),
                ),
            )
            .then(() => self.clients.claim()),
    );
});

self.addEventListener("fetch", (evento) => {
    const { request } = evento;
    const url = new URL(request.url);
    if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api")) {
        return;
    }
    if (request.mode === "navigate") {
        evento.respondWith(fetch(request).catch(() => caches.match("/")));
        return;
    }
    if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/")) {
        evento.respondWith(
            caches.match(request).then(
                (salvo) =>
                    salvo ||
                    fetch(request).then((resposta) => {
                        const copia = resposta.clone();
                        caches.open(CACHE).then((cache) => cache.put(request, copia));
                        return resposta;
                    }),
            ),
        );
    }
});
