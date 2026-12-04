import { afterEach, describe, expect, it, vi } from "vitest";
import { marcosDaReserva, painelApi, reservaApi } from "./reserva";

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
