import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configurarAtraso, mockApi as api } from "./mock";

const movimento = { tipo: "aporte" as const, valor: "50.00", data: "2026-11-18", descricao: "Aporte fictício" };

beforeEach(() => {
    configurarAtraso(0);
    api.iniciarSessao("demonstracao");
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    configurarAtraso(0);
});

describe("operações offline e encerramento de sessão", () => {
    it("recusa o aporte feito offline e só registra um aporte por reenvio explícito", async () => {
        const estado = { onLine: false };
        vi.stubGlobal("navigator", estado);
        await expect(api.registrarMovimento(movimento)).rejects.toThrow("sem conexão");

        estado.onLine = true;
        expect((await api.obterReserva()).saldoDeclarado).toBe("600.00");
        expect((await api.registrarMovimento(movimento)).saldoDeclarado).toBe("650.00");
    });

    it("descarta uma operação pendente quando a conexão cai e volta", async () => {
        vi.useFakeTimers();
        configurarAtraso(100);
        const estado = { onLine: true };
        vi.stubGlobal("navigator", estado);
        const pendente = expect(api.registrarMovimento(movimento)).rejects.toThrow("interrompida");
        estado.onLine = false;
        api.cancelarOperacoesPendentes();
        estado.onLine = true;
        await vi.advanceTimersByTimeAsync(100);
        await pendente;
        configurarAtraso(0);
        expect((await api.obterReserva()).saldoDeclarado).toBe("600.00");
    });

    it("descarta dados editados e operações pendentes ao encerrar a sessão", async () => {
        await api.registrarMovimento(movimento);
        expect((await api.obterReserva()).saldoDeclarado).toBe("650.00");

        vi.useFakeTimers();
        configurarAtraso(100);
        const pendente = expect(api.registrarMovimento(movimento)).rejects.toThrow("interrompida");
        api.iniciarSessao(null);
        api.iniciarSessao("demonstracao");
        await vi.advanceTimersByTimeAsync(100);
        await pendente;

        configurarAtraso(0);
        expect((await api.obterReserva()).saldoDeclarado).toBe("600.00");
    });

    it("lê os dados da demonstração offline e não cancela leituras pendentes numa queda curta", async () => {
        const estado = { onLine: false };
        vi.stubGlobal("navigator", estado);
        expect((await api.obterReserva()).saldoDeclarado).toBe("600.00");

        vi.useFakeTimers();
        configurarAtraso(100);
        estado.onLine = true;
        const leitura = api.obterReserva();
        estado.onLine = false;
        api.cancelarOperacoesPendentes();
        estado.onLine = true;
        await vi.advanceTimersByTimeAsync(100);
        expect((await leitura).saldoDeclarado).toBe("600.00");
    });
});
