import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

async function renderizar({ online, chatNoServidor = false }: { online: boolean; chatNoServidor?: boolean }): Promise<string> {
    vi.resetModules();
    vi.stubEnv("VITE_API_MODO", "");
    vi.stubEnv("VITE_CHAT_MODO", chatNoServidor ? "api" : "");
    vi.stubGlobal("navigator", { onLine: online });
    vi.stubGlobal("sessionStorage", { getItem: () => "demonstracao", setItem: vi.fn(), removeItem: vi.fn() });
    const { AcessoOnline } = await import("./SemConexao");
    const { ProvedorSessao } = await import("./lib/sessao");
    return renderToString(
        <MemoryRouter>
            <ProvedorSessao>
                <AcessoOnline><form><input name="rascunho" /></form></AcessoOnline>
            </ProvedorSessao>
        </MemoryRouter>,
    );
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

describe("tela sem conexão", () => {
    it("mostra o app normalmente quando há conexão", async () => {
        const html = await renderizar({ online: true });
        expect(html).toContain("rascunho");
        expect(html).not.toContain("hidden");
        expect(html).not.toContain("Você está sem conexão");
    });

    it("mantém o conteúdo montado, oculto e inerte, enquanto está offline", async () => {
        const html = await renderizar({ online: false });
        expect(html).toMatch(/<div hidden="" inert="">.*rascunho/);
        expect(html).toContain("Você está sem conexão");
        expect(html).toContain("Encerrar sessão local");
    });

    it("não oferece saída offline quando a sessão vive no servidor", async () => {
        const html = await renderizar({ online: false, chatNoServidor: true });
        expect(html).not.toContain("Encerrar sessão local");
        expect(html).toContain("Para sair da conta, reconecte");
    });
});
