import { afterEach, describe, expect, it, vi } from "vitest";
import { lerErro } from "./servidor";
import { ANO_INICIAL, anosDisponiveis, DATA_MINIMA, hojeEmSaoPaulo, ITENS_POR_PAGINA, mesDe, mesesDoAno, mesesRecentes, rotaListagem, transacoesApi, trocarAno, type ListaTransacoesServidor, type TransacaoServidor } from "./transacoes";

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

describe("períodos anteriores", () => {
    it("a listagem oferece todos os anos desde o primeiro que o formulário aceita", () => {
        const anos = anosDisponiveis("2026-12-07");
        expect(anos[0]).toBe(2026);
        expect(anos.at(-1)).toBe(ANO_INICIAL);
        expect(anos).toHaveLength(2026 - ANO_INICIAL + 1);
        expect(DATA_MINIMA).toBe(`${ANO_INICIAL}-01-01`);
    });

    it("no ano atual só aparecem meses até hoje; nos anteriores, o ano inteiro", () => {
        expect(mesesDoAno(2026, "2026-03-15").map((mes) => mes.id)).toEqual(["2026-01", "2026-02", "2026-03"]);
        expect(mesesDoAno(2019, "2026-03-15")).toHaveLength(12);
        expect(mesesDoAno(2000, "2026-03-15")[0]).toEqual({ id: "2000-01", rotulo: "Janeiro de 2000", inicio: "2000-01-01", fim: "2000-01-31" });
    });

    it("trocar o ano mantém o mês, sem passar do mês atual", () => {
        expect(trocarAno("2026-03", 2019, "2026-03-15")).toBe("2019-03");
        expect(trocarAno("2019-11", 2026, "2026-03-15")).toBe("2026-03");
    });

    it("uma movimentação antiga é encontrada pelo mês da sua data", async () => {
        // Registrada em fevereiro de 2019, bem antes dos últimos 12 meses.
        const mes = mesDe("2019-02-14");
        expect(mes).toEqual({ id: "2019-02", rotulo: "Fevereiro de 2019", inicio: "2019-02-01", fim: "2019-02-28" });
        expect(mesesDoAno(2019, "2026-12-07").map((item) => item.id)).toContain(mes.id);

        const antiga = { id: 7, tipo: "despesa", valor: "50.00", data: "2019-02-14", categoria_id: 2, categoria_nome: "Mercado", conta_id: null, descricao: "", moeda: "BRL", criado_em: "", atualizado_em: "" };
        const fetch = vi.fn().mockResolvedValueOnce(Response.json({ periodo: { inicio: mes.inicio, fim: mes.fim }, moeda: "BRL", totais: { receitas: "0.00", despesas: "50.00", resultado: "-50.00" }, quantidade: 1, limite: 50, deslocamento: 0, itens: [antiga] }));
        vi.stubGlobal("fetch", fetch);

        const lista = await transacoesApi.listarTransacoes({ data_inicio: mes.inicio, data_fim: mes.fim, limite: ITENS_POR_PAGINA });
        expect(fetch.mock.calls[0][0]).toBe("/api/transacoes?data_inicio=2019-02-01&data_fim=2019-02-28&limite=50");
        expect(lista.itens.map((item) => item.id)).toEqual([7]);
    });
});

describe("paginação com deslocamento", () => {
    /** Servidor falso com `total` despesas da mesma categoria no mês, ordenadas como a API. */
    function servidorCom(total: number) {
        const todas: TransacaoServidor[] = Array.from({ length: total }, (_, indice) => ({
            id: total - indice, tipo: "despesa", valor: "1.00", data: "2026-11-30", categoria_id: 3, categoria_nome: "Mercado",
            conta_id: null, descricao: "", moeda: "BRL", criado_em: "", atualizado_em: "",
        }));
        return vi.fn(async (rota: string) => {
            const consulta = new URL(rota, "http://local").searchParams;
            const limite = Number(consulta.get("limite") ?? 50);
            const deslocamento = Number(consulta.get("deslocamento") ?? 0);
            const resposta: ListaTransacoesServidor = {
                periodo: { inicio: consulta.get("data_inicio"), fim: consulta.get("data_fim") }, moeda: "BRL",
                totais: { receitas: "0.00", despesas: `${total}.00`, resultado: `-${total}.00` },
                quantidade: total, limite, deslocamento, itens: todas.slice(deslocamento, deslocamento + limite),
            };
            return Response.json(resposta);
        });
    }

    it("passa de 200 registros do mesmo tipo e categoria no mês", async () => {
        const fetch = servidorCom(230);
        vi.stubGlobal("fetch", fetch);
        const filtro = { data_inicio: "2026-11-01", data_fim: "2026-11-30", categoria_id: 3, tipo: "despesa" as const };

        let lista = await transacoesApi.listarTransacoes({ ...filtro, limite: ITENS_POR_PAGINA });
        while (lista.itens.length < lista.quantidade) lista = await transacoesApi.mostrarMais(filtro, lista);

        expect(lista.itens).toHaveLength(230);
        expect(new Set(lista.itens.map((item) => item.id)).size).toBe(230);
        expect(lista.itens.at(-1)!.id).toBe(1);
        expect(lista.totais.despesas).toBe("230.00");
        const deslocamentos = fetch.mock.calls.map(([rota]) => new URL(rota, "http://local").searchParams.get("deslocamento"));
        expect(deslocamentos).toEqual([null, "50", "100", "150", "200"]);
        expect(fetch.mock.calls.at(-1)![0]).toBe("/api/transacoes?data_inicio=2026-11-01&data_fim=2026-11-30&categoria_id=3&tipo=despesa&limite=50&deslocamento=200");
    });

    it("não repete um item que mudou de página entre as buscas", async () => {
        const item = (id: number) => ({ id }) as TransacaoServidor;
        const pagina = (ids: number[], quantidade: number) => ({ periodo: { inicio: null, fim: null }, moeda: "BRL" as const, totais: { receitas: "0", despesas: "0", resultado: "0" }, quantidade, limite: 50, deslocamento: 0, itens: ids.map(item) });
        const fetch = vi.fn().mockResolvedValueOnce(Response.json(pagina([3, 4], 5)));
        vi.stubGlobal("fetch", fetch);

        const lista = await transacoesApi.mostrarMais({}, pagina([1, 2, 3], 5));
        expect(lista.itens.map((atual) => atual.id)).toEqual([1, 2, 3, 4]);
        expect(lista.quantidade).toBe(5);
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
