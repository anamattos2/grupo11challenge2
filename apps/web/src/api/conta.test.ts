import { afterEach, describe, expect, it, vi } from "vitest";
import { paraDecimal } from "../design-system/formato";
import { contaMemoria, contaServidor, MENSAGEM_LOGIN_INVALIDO, normalizarUsername, paraSaldo } from "./conta";

const csrf = () => Response.json({ csrf_token: "token-ficticio" });
const corpo = (fetch: ReturnType<typeof vi.fn>, chamada: number) => JSON.parse(fetch.mock.calls[chamada - 1][1].body as string);

afterEach(() => vi.unstubAllGlobals());

describe("regras locais", () => {
    it("e-mails vão em minúsculas; nomes de usuária criados pela equipe ficam como estão", () => {
        expect(normalizarUsername("  Clara@Exemplo.com ")).toBe("clara@exemplo.com");
        expect(normalizarUsername("Ana.Ficticia")).toBe("Ana.Ficticia");
    });

    it("saldo aceita negativo, formato brasileiro e recusa texto", () => {
        expect(paraSaldo("1.234,56", paraDecimal)).toBe("1234.56");
        expect(paraSaldo("-20,5", paraDecimal)).toBe("-20.50");
        expect(paraSaldo("−0,00", paraDecimal)).toBe("0.00");
        expect(paraSaldo("abc", paraDecimal)).toBeNull();
    });
});

describe("autenticação no servidor", () => {
    it("login envia o e-mail normalizado e traduz o 401", async () => {
        const fetch = vi.fn()
            .mockResolvedValueOnce(csrf()).mockResolvedValueOnce(Response.json({ id: 7, username: "clara@exemplo.com" }))
            .mockResolvedValueOnce(csrf()).mockResolvedValueOnce(Response.json({ detail: "Usuário ou senha inválidos." }, { status: 401 }));
        vi.stubGlobal("fetch", fetch);

        await expect(contaServidor.entrar("Clara@Exemplo.com", "senha-ficticia-1")).resolves.toEqual({ id: 7, username: "clara@exemplo.com" });
        expect(corpo(fetch, 2)).toEqual({ username: "clara@exemplo.com", password: "senha-ficticia-1" });
        await expect(contaServidor.entrar("clara@exemplo.com", "errada")).rejects.toMatchObject({ status: 401, message: MENSAGEM_LOGIN_INVALIDO });
    });

    it("cadastro usa a rota de cadastro e devolve erros por campo", async () => {
        const fetch = vi.fn()
            .mockResolvedValueOnce(csrf())
            .mockResolvedValueOnce(Response.json({ detail: [{ type: "senha_invalida", loc: ["body", "dados", "password"], msg: "Esta senha é muito comum." }] }, { status: 422 }));
        vi.stubGlobal("fetch", fetch);

        await expect(contaServidor.cadastrar("Nova@Exemplo.com", "password")).rejects.toMatchObject({ status: 422, campos: { password: "Esta senha é muito comum." } });
        expect(fetch).toHaveBeenNthCalledWith(2, "/api/auth/cadastro", expect.objectContaining({ method: "POST" }));
        expect(corpo(fetch, 2)).toEqual({ username: "nova@exemplo.com", password: "password" });
    });

    it("usuária atual é null sem sessão; logout sem sessão não é erro", async () => {
        vi.stubGlobal("fetch", vi.fn()
            .mockResolvedValueOnce(Response.json({ detail: "Unauthorized" }, { status: 401 }))
            .mockResolvedValueOnce(csrf()).mockResolvedValueOnce(Response.json({ detail: "Unauthorized" }, { status: 401 })));

        await expect(contaServidor.usuariaAtual()).resolves.toBeNull();
        await expect(contaServidor.sair()).resolves.toBeUndefined();
    });

    it("logout que falha por outro motivo é repassado", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(csrf()).mockResolvedValueOnce(new Response(null, { status: 503 })));

        await expect(contaServidor.sair()).rejects.toMatchObject({ status: 503 });
    });
});

describe("perfil e contas no servidor", () => {
    it("perfil inexistente (404) vira null; salvar usa PUT com o nome sem espaços", async () => {
        const fetch = vi.fn()
            .mockResolvedValueOnce(Response.json({ detail: "Not Found" }, { status: 404 }))
            .mockResolvedValueOnce(csrf()).mockResolvedValueOnce(Response.json({ nome_exibicao: "Clara" }, { status: 201 }));
        vi.stubGlobal("fetch", fetch);

        await expect(contaServidor.obterPerfil()).resolves.toBeNull();
        await contaServidor.salvarPerfil({ nome_exibicao: "  Clara ", previsibilidade_renda: "variavel" });
        expect(fetch).toHaveBeenNthCalledWith(3, "/api/perfil", expect.objectContaining({ method: "PUT" }));
        expect(corpo(fetch, 3)).toEqual({ nome_exibicao: "Clara", previsibilidade_renda: "variavel" });
    });

    it("cria e edita contas nas rotas do contrato e repassa o 409", async () => {
        const dados = { nome: " Reserva ", tipo: "reserva" as const, saldo_declarado: "-20.00" };
        const fetch = vi.fn()
            .mockResolvedValueOnce(csrf()).mockResolvedValueOnce(Response.json({ id: 3 }, { status: 201 }))
            .mockResolvedValueOnce(csrf()).mockResolvedValueOnce(Response.json({ detail: "Já existe uma conta com este nome." }, { status: 409 }));
        vi.stubGlobal("fetch", fetch);

        await contaServidor.criarConta(dados);
        expect(fetch).toHaveBeenNthCalledWith(2, "/api/contas", expect.objectContaining({ method: "POST" }));
        expect(corpo(fetch, 2)).toEqual({ nome: "Reserva", tipo: "reserva", saldo_declarado: "-20.00" });
        await expect(contaServidor.editarConta(3, dados)).rejects.toMatchObject({ status: 409, message: "Já existe uma conta com este nome." });
        expect(fetch).toHaveBeenNthCalledWith(4, "/api/contas/3", expect.objectContaining({ method: "PUT" }));
    });
});

describe("demonstração em memória", () => {
    it("segue as regras do servidor: nome único sem caixa, saldo decimal e perfil obrigatório", async () => {
        const memoria = contaMemoria();
        memoria.reiniciar(false);

        await expect(memoria.obterPerfil()).resolves.toBeNull();
        await expect(memoria.salvarPerfil({ nome_exibicao: " ", previsibilidade_renda: "fixa" })).rejects.toMatchObject({ status: 422 });
        await expect(memoria.salvarPerfil({ nome_exibicao: " Bia ", previsibilidade_renda: "fixa" })).resolves.toMatchObject({ nome_exibicao: "Bia" });

        const conta = await memoria.criarConta({ nome: "Carteira", tipo: "carteira", saldo_declarado: "15.00" });
        await expect(memoria.criarConta({ nome: "CARTEIRA", tipo: "outra", saldo_declarado: "1.00" })).rejects.toMatchObject({ status: 409 });
        await expect(memoria.criarConta({ nome: "Banco", tipo: "corrente", saldo_declarado: "1,00" })).rejects.toMatchObject({ status: 422, campos: { saldo_declarado: expect.any(String) } });
        await expect(memoria.editarConta(conta.id, { nome: "carteira", tipo: "carteira", saldo_declarado: "-5.00" })).resolves.toMatchObject({ saldo_declarado: "-5.00" });
        await expect(memoria.editarConta(99, { nome: "X", tipo: "outra", saldo_declarado: "0.00" })).rejects.toMatchObject({ status: 404 });
        expect(await memoria.listarContas()).toHaveLength(1);
    });

    it("reiniciar com dados traz o exemplo; sem dados, começa vazio", async () => {
        const memoria = contaMemoria();
        memoria.reiniciar(true);
        expect(await memoria.listarContas()).toHaveLength(2);
        memoria.reiniciar(false);
        expect(await memoria.listarContas()).toEqual([]);
    });
});
