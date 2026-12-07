import { afterEach, describe, expect, it, vi } from "vitest";
import { marcosDaReserva, MOVIMENTOS_POR_PAGINA, painelApi, reservaApi, type ListaMovimentos, type MovimentoReserva } from "./reserva";

const csrf = () => Response.json({ csrf_token: "token-ficticio" });
const corpo = (fetch: ReturnType<typeof vi.fn>, chamada: number) => JSON.parse(fetch.mock.calls[chamada - 1][1].body as string);

afterEach(() => vi.unstubAllGlobals());

describe("marcos da régua", () => {
    it("um marco por mês de cobertura, sem erro de arredondamento", () => {
        expect(marcosDaReserva("2000.10", 3)).toEqual([
            { meses: 1, valor: "2000.10" },
            { meses: 2, valor: "4000.20" },
            { meses: 3, valor: "6000.30" },
        ]);
    });

    it("sem média ou sem meses de cobertura, não há marcos", () => {
        expect(marcosDaReserva(null, 6)).toEqual([]);
        expect(marcosDaReserva("2000.00", null)).toEqual([]);
        expect(marcosDaReserva("2000.00", 0)).toEqual([]);
    });
});

describe("reserva no servidor", () => {
    it("lê o resumo calculado pelo backend sem recalcular", async () => {
        const resumo = { estado: "meta_zero", faltando: [], meta: "0.00", progresso_percentual: null };
        const fetch = vi.fn().mockResolvedValueOnce(Response.json(resumo));
        vi.stubGlobal("fetch", fetch);

        await expect(reservaApi.obterResumo()).resolves.toEqual(resumo);
        expect(fetch.mock.calls[0][0]).toBe("/api/reserva");
    });

    it("plano usa PUT com saldo inicial e meses de cobertura", async () => {
        const fetch = vi.fn().mockResolvedValueOnce(csrf()).mockResolvedValueOnce(Response.json({ saldo_inicial: "500.00" }, { status: 201 }));
        vi.stubGlobal("fetch", fetch);

        await reservaApi.configurar({ saldo_inicial: "500.00", meses_cobertura: 6 });
        expect(fetch).toHaveBeenNthCalledWith(2, "/api/reserva", expect.objectContaining({ method: "PUT" }));
        expect(corpo(fetch, 2)).toEqual({ saldo_inicial: "500.00", meses_cobertura: 6 });
    });

    it("aporte e retirada vão por POST; retirada acima do saldo repassa o 409", async () => {
        const fetch = vi.fn()
            .mockResolvedValueOnce(csrf()).mockResolvedValueOnce(Response.json({ id: 1 }, { status: 201 }))
            .mockResolvedValueOnce(csrf()).mockResolvedValueOnce(Response.json({ detail: "O saldo declarado da reserva é insuficiente para esta operação." }, { status: 409 }));
        vi.stubGlobal("fetch", fetch);

        await reservaApi.registrarMovimento({ tipo: "aporte", valor: "200.00", data: "2026-11-10", descricao: "  Bolsa " });
        expect(fetch).toHaveBeenNthCalledWith(2, "/api/reserva/movimentacoes", expect.objectContaining({ method: "POST" }));
        expect(corpo(fetch, 2)).toEqual({ tipo: "aporte", valor: "200.00", data: "2026-11-10", descricao: "Bolsa" });
        await expect(reservaApi.registrarMovimento({ tipo: "retirada", valor: "9999.00", data: "2026-11-10", descricao: "" }))
            .rejects.toMatchObject({ status: 409, message: "O saldo declarado da reserva é insuficiente para esta operação." });
    });

    it("exclusão usa DELETE com CSRF; listagem pede o limite", async () => {
        const fetch = vi.fn()
            .mockResolvedValueOnce(csrf()).mockResolvedValueOnce(new Response(null, { status: 204 }))
            .mockResolvedValueOnce(Response.json({ quantidade: 0, itens: [] }));
        vi.stubGlobal("fetch", fetch);

        await expect(reservaApi.excluirMovimento(3)).resolves.toBeUndefined();
        expect(fetch).toHaveBeenNthCalledWith(2, "/api/reserva/movimentacoes/3", expect.objectContaining({ method: "DELETE" }));
        await reservaApi.listarMovimentos(20);
        expect(fetch.mock.calls[2][0]).toBe("/api/reserva/movimentacoes?limite=20");
    });
});

describe("paginação dos movimentos com deslocamento", () => {
    /** Servidor falso com `total` movimentos, do mais recente para o mais antigo, e exclusão. */
    function servidorCom(total: number) {
        const todos: MovimentoReserva[] = Array.from({ length: total }, (_, indice) => ({
            id: total - indice, tipo: "aporte", valor: "10.00", data: "2026-11-30", descricao: `Aporte ${total - indice}`, moeda: "BRL", criado_em: "",
        }));
        return vi.fn(async (rota: string, opcoes?: RequestInit) => {
            if (rota === "/api/auth/csrf") return csrf();
            const excluir = rota.match(/^\/api\/reserva\/movimentacoes\/(\d+)$/);
            if (excluir && opcoes?.method === "DELETE") {
                todos.splice(todos.findIndex((item) => item.id === Number(excluir[1])), 1);
                return new Response(null, { status: 204 });
            }
            const consulta = new URL(rota, "http://local").searchParams;
            const limite = Number(consulta.get("limite") ?? 50);
            const deslocamento = Number(consulta.get("deslocamento") ?? 0);
            const resposta: ListaMovimentos = { moeda: "BRL", quantidade: todos.length, limite, deslocamento, itens: todos.slice(deslocamento, deslocamento + limite) };
            return Response.json(resposta);
        });
    }

    it("com 51 movimentos, o mais antigo é alcançado e pode ser excluído", async () => {
        const fetch = servidorCom(51);
        vi.stubGlobal("fetch", fetch);

        const primeira = await reservaApi.listarMovimentos();
        expect(primeira.itens).toHaveLength(MOVIMENTOS_POR_PAGINA);
        expect(primeira.quantidade).toBe(51);
        expect(primeira.itens.map((item) => item.id)).not.toContain(1);

        const completa = await reservaApi.mostrarMaisMovimentos(primeira);
        expect(fetch.mock.calls[1][0]).toBe("/api/reserva/movimentacoes?limite=50&deslocamento=50");
        expect(completa.itens).toHaveLength(51);
        expect(new Set(completa.itens.map((item) => item.id)).size).toBe(51);
        const maisAntigo = completa.itens.at(-1)!;
        expect(maisAntigo.id).toBe(1);

        await reservaApi.excluirMovimento(maisAntigo.id);
        const depois = await reservaApi.listarMovimentos();
        expect(depois.quantidade).toBe(50);
        expect(depois.itens.map((item) => item.id)).not.toContain(1);
    });

    it("pagina até o fim com várias páginas, sem repetir movimentos", async () => {
        const fetch = servidorCom(130);
        vi.stubGlobal("fetch", fetch);

        let lista = await reservaApi.listarMovimentos();
        while (lista.itens.length < lista.quantidade) lista = await reservaApi.mostrarMaisMovimentos(lista);

        expect(lista.itens.map((item) => item.id)).toEqual(Array.from({ length: 130 }, (_, indice) => 130 - indice));
        expect(fetch.mock.calls.map(([rota]) => rota)).toEqual([
            "/api/reserva/movimentacoes?limite=50",
            "/api/reserva/movimentacoes?limite=50&deslocamento=50",
            "/api/reserva/movimentacoes?limite=50&deslocamento=100",
        ]);
    });
});

describe("consultas do painel", () => {
    it("usa as rotas de leitura das consultas financeiras e da listagem", async () => {
        const fetch = vi.fn().mockImplementation(() => Promise.resolve(Response.json({ dados: {}, itens: [] })));
        vi.stubGlobal("fetch", fetch);

        await painelApi.resumoPeriodo("2026-12-01", "2026-12-31");
        await painelApi.saldosContas();
        await painelApi.recentes("2026-12-01", "2026-12-31");
        expect(fetch.mock.calls.map((chamada) => chamada[0])).toEqual([
            "/api/consultas/resumo-periodo?data_inicio=2026-12-01&data_fim=2026-12-31",
            "/api/consultas/saldos-contas",
            "/api/transacoes?data_inicio=2026-12-01&data_fim=2026-12-31&limite=5",
        ]);
        expect(fetch.mock.calls.every((chamada) => !("method" in chamada[1]))).toBe(true);
    });
});
