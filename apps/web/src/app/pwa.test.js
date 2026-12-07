import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

function iniciarWorker() {
    const handlers = new Map();
    const pagina = new Response("Página offline pública");
    const cache = { add: vi.fn(), match: vi.fn().mockResolvedValue(pagina) };
    const caches = {
        open: vi.fn().mockResolvedValue(cache),
        keys: vi.fn().mockResolvedValue(["contacomela-interface-v15", "contacomela-interface-v16", "outro-app"]),
        delete: vi.fn().mockResolvedValue(true),
    };
    const self = {
        addEventListener: (nome, handler) => handlers.set(nome, handler),
        clients: { claim: vi.fn() },
        skipWaiting: vi.fn(),
        location: { origin: "https://app.exemplo" },
    };
    const fetch = vi.fn();
    const sw = readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8");
    runInNewContext(sw, { self, caches, fetch, URL, Response });
    return { handlers, caches, cache, fetch, pagina, self };
}

describe("cache público da PWA", () => {
    it("instala somente a página pública offline e limpa caches antigos do app", async () => {
        const { handlers, caches, cache, self } = iniciarWorker();
        for (const evento of ["install", "activate"]) {
            const waitUntil = vi.fn();
            handlers.get(evento)({ waitUntil });
            await waitUntil.mock.calls[0][0];
        }
        expect(cache.add.mock.calls).toEqual([["/offline.html"]]);
        expect(caches.delete.mock.calls).toEqual([["contacomela-interface-v15"]]);
        // A versão nova assume sem esperar as abas fecharem, para a v15 parar de servir o app shell.
        expect(self.skipWaiting).toHaveBeenCalledOnce();
        expect(self.clients.claim).toHaveBeenCalledOnce();
    });

    it.each([
        ["/api", "navigate", "GET"],
        ["/api/consultas/saldos-contas", "navigate", "GET"],
        ["/api/chat/perguntas", "cors", "POST"],
        ["/assets/site.js", "cors", "GET"],
        ["https://outra.origem/", "navigate", "GET"],
    ])("deixa %s passar sem cache do service worker", (url, mode, method) => {
        const { handlers, caches, fetch } = iniciarWorker();
        const respondWith = vi.fn();
        const request = { url: new URL(url, "https://app.exemplo").href, mode, method };
        handlers.get("fetch")({ request, respondWith });
        expect(respondWith).not.toHaveBeenCalled();
        expect(fetch).not.toHaveBeenCalled();
        expect(caches.open).not.toHaveBeenCalled();
    });

    it("usa a rede e retorna apenas a página pública quando a navegação falha", async () => {
        const { handlers, fetch, cache, pagina } = iniciarWorker();
        const online = new Response("Resposta da rede");
        fetch.mockResolvedValueOnce(online).mockRejectedValueOnce(new TypeError("Rede indisponível"));
        const request = { url: "https://app.exemplo/movimentacoes", mode: "navigate", method: "GET" };

        const respondWith = vi.fn();
        handlers.get("fetch")({ request, respondWith });
        await expect(respondWith.mock.calls[0][0]).resolves.toBe(online);
        expect(cache.match).not.toHaveBeenCalled();
        handlers.get("fetch")({ request, respondWith });
        await expect(respondWith.mock.calls[1][0]).resolves.toBe(pagina);
        expect(cache.match.mock.calls).toEqual([["/offline.html"]]);
    });
});
