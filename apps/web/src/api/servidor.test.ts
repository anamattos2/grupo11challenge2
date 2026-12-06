import { afterEach, describe, expect, it, vi } from "vitest";
import { ErroServidor, escrever, lerErro, obter } from "./servidor";

const csrf = () => Response.json({ csrf_token: "token-ficticio" });

afterEach(() => vi.unstubAllGlobals());

describe("cliente HTTP da API", () => {
    it("lê com cookie de sessão e sem CSRF", async () => {
        const fetch = vi.fn().mockResolvedValueOnce(Response.json([{ id: 1 }]));
        vi.stubGlobal("fetch", fetch);

        await expect(obter("/api/contas")).resolves.toEqual([{ id: 1 }]);
        expect(fetch).toHaveBeenCalledWith("/api/contas", { credentials: "same-origin", cache: "no-store", signal: undefined });
    });

    it("pede um token CSRF novo a cada escrita", async () => {
        const fetch = vi.fn()
            .mockResolvedValueOnce(csrf()).mockResolvedValueOnce(Response.json({ id: 1 }, { status: 201 }))
            .mockResolvedValueOnce(csrf()).mockResolvedValueOnce(new Response(null, { status: 204 }));
        vi.stubGlobal("fetch", fetch);

        await expect(escrever("PUT", "/api/contas/1", { nome: "Reserva" })).resolves.toEqual({ id: 1 });
        await expect(escrever("POST", "/api/auth/logout")).resolves.toBeNull();
        expect(fetch).toHaveBeenNthCalledWith(1, "/api/auth/csrf", expect.objectContaining({ credentials: "same-origin" }));
        expect(fetch).toHaveBeenNthCalledWith(2, "/api/contas/1", expect.objectContaining({
            method: "PUT",
            headers: { "X-CSRFToken": "token-ficticio", "Content-Type": "application/json" },
            body: JSON.stringify({ nome: "Reserva" }),
        }));
        expect(fetch).toHaveBeenNthCalledWith(4, "/api/auth/logout", expect.objectContaining({ headers: { "X-CSRFToken": "token-ficticio" }, body: undefined }));
    });

    it("falha de rede vira mensagem compreensível", async () => {
        vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

        await expect(obter("/api/contas")).rejects.toMatchObject({ status: 0, message: expect.stringContaining("servidor") });
    });
});

describe("erros da API", () => {
    const erro = (status: number, corpo?: unknown) => lerErro(corpo === undefined ? new Response(null, { status }) : Response.json(corpo, { status }));

    it("401 e 403 têm mensagens em português, não o detalhe em inglês", async () => {
        expect((await erro(401, { detail: "Unauthorized" })).message).toBe("Sua sessão terminou. Entre novamente.");
        expect((await erro(403, { detail: "CSRF check Failed" })).message).toContain("Recarregue a página");
    });

    it("409 e 404 usam o detalhe do servidor", async () => {
        expect((await erro(409, { detail: "Já existe uma conta com este nome." })).message).toBe("Já existe uma conta com este nome.");
        expect((await erro(404, {})).message).toBe("Não encontramos este registro.");
    });

    it("422 associa cada erro ao último item de loc", async () => {
        const resultado = await erro(422, {
            detail: [
                { type: "string_too_short", loc: ["body", "dados", "nome"], msg: "String should have at least 1 character" },
                { type: "value_error", loc: ["body", "dados", "saldo_declarado"], msg: "Value error, Informe o saldo como texto decimal." },
                { type: "senha_invalida", loc: ["body", "dados", "password"], msg: "Esta senha é muito comum." },
                { type: "enum", loc: ["body", "dados", "tipo"], msg: "Input should be 'corrente'" },
                { type: "tipo_novo", loc: ["body", "dados", "outro"], msg: "in English" },
            ],
        });

        expect(resultado).toBeInstanceOf(ErroServidor);
        expect(resultado.campos).toEqual({
            nome: "Preencha este campo.",
            saldo_declarado: "Informe o saldo como texto decimal.",
            password: "Esta senha é muito comum.",
            tipo: "Escolha uma das opções.",
            outro: "Confira este campo.",
        });
    });

    it("corpo vazio ou status inesperado não quebram a leitura", async () => {
        expect((await erro(500)).message).toContain("servidor");
        expect((await erro(422)).campos).toEqual({});
    });
});
