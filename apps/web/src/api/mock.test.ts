import { beforeEach, describe, expect, it } from "vitest";
import { ApiError, configurarAtraso, mockApi as api } from "./mock";

beforeEach(() => {
    configurarAtraso(0);
    api.iniciarSessao("demonstracao");
});

describe("reserva de emergência (cenário de aceite RF05 a RF07)", () => {
    it("calcula meta, saldo declarado e progresso do exemplo documentado", async () => {
        const reserva = await api.obterReserva();
        expect(reserva.meta).toBe("6000.00");
        expect(reserva.saldoDeclarado).toBe("600.00");
        expect(reserva.progressoPercentual).toBe("10.0");
        expect(reserva.marcos.map((marco) => marco.valor)).toEqual(["2000.00", "4000.00", "6000.00"]);
    });

    it("explicita os dados faltantes em vez de presumir valores", async () => {
        api.iniciarSessao("nova");
        const reserva = await api.obterReserva();
        expect(reserva.estado).toBe("dados_insuficientes");
        expect(reserva.faltando).toEqual(["despesas_essenciais", "meses_cobertura"]);
        expect(reserva.meta).toBeNull();
        expect(reserva.progressoPercentual).toBeNull();
    });

    it("não divide por zero quando a meta é zero", async () => {
        const reserva = await api.definirPlanoReserva({ despesasEssenciaisMensais: "0.00", mesesCobertura: 3 });
        expect(reserva.estado).toBe("meta_zero");
        expect(reserva.progressoPercentual).toBeNull();
    });

    it("recusa retirada acima do saldo sem alterar a reserva", async () => {
        await expect(api.registrarMovimento({ tipo: "retirada", valor: "600.01", data: "2026-11-18", descricao: "Teste" })).rejects.toBeInstanceOf(ApiError);
        expect((await api.obterReserva()).saldoDeclarado).toBe("600.00");
    });

    it("simula o prazo arredondando para cima", async () => {
        const simulacao = await api.simularAporte("250.00");
        expect(simulacao.restante).toBe("5400.00");
        expect(simulacao.mesesParaMeta).toBe(22);
        expect(simulacao.mesEstimado).toBe("2028-09");
    });
});

describe("resumo mensal", () => {
    it("soma centavos sem erro de ponto flutuante", async () => {
        const resumo = await api.obterResumo("2026-11");
        expect(resumo.receitas).toBe("3140.00");
        expect(resumo.despesas).toBe("2406.30");
        expect(resumo.despesasEssenciais).toBe("2000.00");
        expect(resumo.disponivel).toBe("633.70");
        expect(resumo.distribuicao.map((item) => item.percentual)).toEqual(["63.7", "12.9", "3.2", "20.2"]);
    });

    it("sinaliza mês com poucos registros como parcial", async () => {
        expect((await api.obterResumo("2026-10")).situacao).toBe("parcial");
    });
});

describe("transações", () => {
    it("não persiste entrada inválida", async () => {
        const antes = (await api.listarTransacoes({ periodoId: "2026-11" })).itens.length;
        await expect(
            api.criarTransacao({ tipo: "despesa", descricao: "Compra", valor: "0.00", data: "2026-11-18", categoriaId: "lazer", essencial: false }),
        ).rejects.toThrow("maior que zero");
        await expect(
            api.criarTransacao({ tipo: "despesa", descricao: "Compra", valor: "10.00", data: "2026-11-18", categoriaId: "renda-bolsa", essencial: false }),
        ).rejects.toThrow("categoria");
        expect((await api.listarTransacoes({ periodoId: "2026-11" })).itens.length).toBe(antes);
    });
});

describe("comprovante (RF16 e RF17)", () => {
    const dados = { valor: "43.90", data: "2026-11-18", estabelecimento: "Padaria Exemplo", categoriaId: "alimentacao", essencial: false };

    it("sinaliza ambiguidade e ausência sem inventar valores", async () => {
        const previa = await api.extrairComprovante({ type: "image/png", size: 1000 });
        expect(previa.valor).toMatchObject({ valor: null, status: "ambiguo" });
        expect(previa.data).toMatchObject({ valor: null, status: "ausente" });
    });

    it("não cria despesa antes da confirmação e não duplica ao repetir", async () => {
        const contar = async () => (await api.listarTransacoes({ periodoId: "2026-11" })).itens.length;
        const antes = await contar();
        const previa = await api.extrairComprovante({ type: "image/png", size: 1000 });
        expect(await contar()).toBe(antes);

        const primeira = await api.confirmarPrevia(previa.id, previa.chaveIdempotencia, dados);
        const repetida = await api.confirmarPrevia(previa.id, previa.chaveIdempotencia, dados);
        expect(repetida.id).toBe(primeira.id);
        expect(await contar()).toBe(antes + 1);
    });

    it("rejeita arquivo inválido ou acima do limite", async () => {
        await expect(api.extrairComprovante({ type: "application/pdf", size: 1000 })).rejects.toThrow("imagem");
        await expect(api.extrairComprovante({ type: "image/png", size: 6 * 1024 * 1024 })).rejects.toThrow("5 MB");
    });
});

describe("assistente", () => {
    it("separa dado pessoal de evidência documental", async () => {
        const resposta = await api.perguntar("Como começar minha reserva?");
        expect(resposta.blocos.map((bloco) => bloco.origem)).toEqual(["pessoal", "educativa"]);
        expect(resposta.fontes.map((fonte) => fonte.fonteId)).toEqual(["F009", "F005"]);
        expect(resposta.blocos[0].texto).toContain("R$ 6.000,00");
    });

    it("toda evidência citada existe na lista de fontes", async () => {
        for (const pergunta of ["Como começar minha reserva?", "O que é o 50-30-20?", "Onde guardar a reserva?"]) {
            const resposta = await api.perguntar(pergunta);
            const ids = resposta.fontes.map((fonte) => fonte.id);
            resposta.blocos.flatMap((bloco) => bloco.evidencias).forEach((id) => expect(ids).toContain(id));
        }
    });

    it("se abstém quando não há suporte no acervo", async () => {
        const resposta = await api.perguntar("Qual a capital da Austrália?");
        expect(resposta.estado).toBe("abstencao");
        expect(resposta.fontes).toEqual([]);
    });

    it("pede dados em vez de inventar a meta", async () => {
        api.iniciarSessao("nova");
        expect((await api.perguntar("Qual é a minha meta de reserva?")).estado).toBe("dados_faltantes");
    });
});

describe("cenários de interface (FE-01)", () => {
    it("reproduz erro sem alterar os dados", async () => {
        api.definirCenario("erro");
        await expect(api.obterReserva()).rejects.toBeInstanceOf(ApiError);
        api.definirCenario("normal");
        expect((await api.obterReserva()).saldoDeclarado).toBe("600.00");
    });

    it("reproduz conta sem registros mantendo o cadastro concluído", async () => {
        api.definirCenario("vazio");
        expect((await api.listarTransacoes({ periodoId: "2026-11" })).itens).toEqual([]);
        expect((await api.obterContexto()).perfil.cadastroConcluido).toBe(true);
        api.definirCenario("normal");
        expect((await api.listarTransacoes({ periodoId: "2026-11" })).itens.length).toBeGreaterThan(0);
    });
});
