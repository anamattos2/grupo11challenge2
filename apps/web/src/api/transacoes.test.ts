import { afterEach, describe, expect, it, vi } from "vitest";
import { lerErro } from "./servidor";
import { hojeEmSaoPaulo, mesesRecentes, rotaListagem, transacoesApi } from "./transacoes";

const csrf = () => Response.json({ csrf_token: "token-ficticio" });
const corpo = (fetch: ReturnType<typeof vi.fn>, chamada: number) => JSON.parse(fetch.mock.calls[chamada - 1][1].body as string);

afterEach(() => vi.unstubAllGlobals());

describe("período e filtros", () => {
    it("monta a listagem só com os filtros preenchidos", () => {
        expect(rotaListagem({})).toBe("/api/transacoes");
        expect(rotaListagem({ data_inicio: "2026-11-01", data_fim: "2026-11-30", categoria_id: 3, tipo: "despesa", limite: 50, deslocamento: undefined }))
            .toBe("/api/transacoes?data_inicio=2026-11-01&data_fim=2026-11-30&categoria_id=3&tipo=despesa&limite=50");
    });

    it("meses recentes cobrem o mês inteiro, inclusive fevereiro e a virada do ano", () => {
        const meses = mesesRecentes("2024-03-15", 4);
        expect(meses.map((mes) => mes.id)).toEqual(["2024-03", "2024-02", "2024-01", "2023-12"]);
        expect(meses[1]).toEqual({ id: "2024-02", rotulo: "Fevereiro de 2024", inicio: "2024-02-01", fim: "2024-02-29" });
        expect(meses[3].fim).toBe("2023-12-31");
        expect(mesesRecentes("2026-11-30")[0]).toMatchObject({ inicio: "2026-11-01", fim: "2026-11-30" });
    });

    it("hoje segue o fuso de São Paulo, como o servidor", () => {
        // 02:00 UTC de 1º de dezembro ainda é 30 de novembro em São Paulo.
        expect(hojeEmSaoPaulo(new Date("2026-12-01T02:00:00Z"))).toBe("2026-11-30");
        expect(hojeEmSaoPaulo(new Date("2026-12-01T15:00:00Z"))).toBe("2026-12-01");
    });
});

describe("categorias e transações no servidor", () => {
    it("receita nunca vai como essencial e o nome vai sem espaços", async () => {
        const fetch = vi.fn().mockResolvedValueOnce(csrf()).mockResolvedValueOnce(Response.json({ id: 1 }, { status: 201 }));
        vi.stubGlobal("fetch", fetch);

        await transacoesApi.criarCategoria({ nome: " Bolsa ", tipo: "receita", essencial: true });
        expect(fetch).toHaveBeenNthCalledWith(2, "/api/categorias", expect.objectContaining({ method: "POST" }));
        expect(corpo(fetch, 2)).toEqual({ nome: "Bolsa", tipo: "receita", essencial: false });
    });

    it("exclusão usa DELETE com CSRF; categoria em uso repassa o 409", async () => {
        const fetch = vi.fn()
            .mockResolvedValueOnce(csrf()).mockResolvedValueOnce(new Response(null, { status: 204 }))
            .mockResolvedValueOnce(csrf()).mockResolvedValueOnce(Response.json({ detail: "Esta categoria possui transações vinculadas." }, { status: 409 }));
        vi.stubGlobal("fetch", fetch);

        await expect(transacoesApi.excluirTransacao(9)).resolves.toBeUndefined();
        expect(fetch).toHaveBeenNthCalledWith(2, "/api/transacoes/9", expect.objectContaining({ method: "DELETE", headers: { "X-CSRFToken": "token-ficticio" } }));
        await expect(transacoesApi.excluirCategoria(4)).rejects.toMatchObject({ status: 409, message: "Esta categoria possui transações vinculadas." });
    });

    it("transação vai com ids numéricos, conta opcional e descrição sem espaços", async () => {
        const fetch = vi.fn().mockResolvedValueOnce(csrf()).mockResolvedValueOnce(Response.json({ id: 5 }));
        vi.stubGlobal("fetch", fetch);

        await transacoesApi.editarTransacao(5, { tipo: "despesa", valor: "89.90", data: "2026-11-10", categoria_id: 2, conta_id: null, descricao: "  Feira " });
        expect(fetch).toHaveBeenNthCalledWith(2, "/api/transacoes/5", expect.objectContaining({ method: "PUT" }));
        expect(corpo(fetch, 2)).toEqual({ tipo: "despesa", valor: "89.90", data: "2026-11-10", categoria_id: 2, conta_id: null, descricao: "Feira" });
    });

    it("lista com os totais e a quantidade do servidor", async () => {
        const lista = { periodo: { inicio: "2026-11-01", fim: "2026-11-30" }, moeda: "BRL", totais: { receitas: "3000.00", despesas: "100.10", resultado: "2899.90" }, quantidade: 2, limite: 1, deslocamento: 0, itens: [] };
        const fetch = vi.fn().mockResolvedValueOnce(Response.json(lista));
        vi.stubGlobal("fetch", fetch);

        await expect(transacoesApi.listarTransacoes({ data_inicio: "2026-11-01", limite: 1 })).resolves.toEqual(lista);
        expect(fetch.mock.calls[0][0]).toBe("/api/transacoes?data_inicio=2026-11-01&limite=1");
    });
});

describe("erros de transação", () => {
    it("referência inválida e regra entre campos chegam em português", async () => {
        const erro = await lerErro(Response.json({
            detail: [
                { type: "referencia_invalida", loc: ["body", "dados", "categoria_id"], msg: "Categoria não encontrada." },
                { type: "value_error", loc: ["body", "dados"], msg: "Value error, A data da transação não pode estar no futuro." },
            ],
        }, { status: 422 }));

        expect(erro.campos).toEqual({
            categoria_id: "Categoria não encontrada.",
            dados: "A data da transação não pode estar no futuro.",
        });
    });
});
