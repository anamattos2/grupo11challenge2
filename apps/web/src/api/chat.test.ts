import { afterEach, describe, expect, it, vi } from "vitest";
import { entrarNoChat, perguntarAoChat, sairDoChat, sessaoDoChat } from "./chat";

const csrf = () => Response.json({ csrf_token: "token-ficticio" });

afterEach(() => vi.unstubAllGlobals());

describe("chat com a API do servidor", () => {
    it("envia só a pergunta com cookie e CSRF e preserva fontes e suporte", async () => {
        const resposta = {
            estado: "respondida",
            fontes: [{ evidencia_id: "doc:ab", rotulo: "[1] Guia fictício, p. 2" }],
            ligacoes: [{ afirmacao_id: "a1", evidencias_ids: ["doc:ab"] }],
        };
        const fetch = vi.fn().mockResolvedValueOnce(csrf()).mockResolvedValueOnce(Response.json(resposta));
        vi.stubGlobal("fetch", fetch);
        const signal = new AbortController().signal;

        await expect(perguntarAoChat("  Como funciona?  ", signal)).resolves.toEqual(resposta);
        expect(fetch).toHaveBeenNthCalledWith(1, "/api/auth/csrf", { credentials: "same-origin", cache: "no-store", signal });
        expect(fetch).toHaveBeenNthCalledWith(2, "/api/chat/perguntas", {
            method: "POST", credentials: "same-origin", signal,
            headers: { "X-CSRFToken": "token-ficticio", "Content-Type": "application/json" },
            body: JSON.stringify({ pergunta: "Como funciona?" }),
        });
    });

    it.each([
        ["abstencao", "sem_evidencias"],
        ["abstencao", "validacao_reprovada"],
        ["pedido_complemento", "dados_insuficientes"],
        ["falha", "tempo_esgotado"],
    ])("preserva o desfecho %s com motivo %s", async (estado, motivo) => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(csrf()).mockResolvedValueOnce(Response.json({ estado, motivo })));
        await expect(perguntarAoChat("Pergunta fictícia", new AbortController().signal)).resolves.toEqual({ estado, motivo });
    });

    it.each([401, 403, 422, 503])("propaga erro HTTP %i sem trocar para o mock", async (status) => {
        const fetch = vi.fn().mockResolvedValueOnce(csrf()).mockResolvedValueOnce(new Response(null, { status }));
        vi.stubGlobal("fetch", fetch);
        await expect(perguntarAoChat("Pergunta fictícia", new AbortController().signal)).rejects.toMatchObject({ status });
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it("recusa perguntas vazias e acima do limite antes de consultar a API", async () => {
        const fetch = vi.fn();
        vi.stubGlobal("fetch", fetch);
        const signal = new AbortController().signal;
        await expect(perguntarAoChat(" ", signal)).rejects.toMatchObject({ status: 422 });
        await expect(perguntarAoChat("á".repeat(1001), signal)).rejects.toMatchObject({ status: 422 });
        expect(fetch).not.toHaveBeenCalled();
    });

    it("consulta, abre e encerra a sessão do servidor", async () => {
        const fetch = vi.fn()
            .mockResolvedValueOnce(new Response(null, { status: 401 }))
            .mockResolvedValueOnce(csrf()).mockResolvedValueOnce(Response.json({ username: "usuaria-ficticia" }))
            .mockResolvedValueOnce(csrf()).mockResolvedValueOnce(new Response(null, { status: 204 }));
        vi.stubGlobal("fetch", fetch);
        const signal = new AbortController().signal;
        await expect(sessaoDoChat(signal)).resolves.toBe(false);
        await entrarNoChat("usuaria-ficticia", "senha-ficticia", signal);
        await sairDoChat(signal);
        expect(fetch).toHaveBeenNthCalledWith(3, "/api/auth/login", expect.objectContaining({
            body: JSON.stringify({ username: "usuaria-ficticia", password: "senha-ficticia" }),
        }));
        expect(fetch).toHaveBeenNthCalledWith(5, "/api/auth/logout", expect.objectContaining({ method: "POST" }));
    });
});
