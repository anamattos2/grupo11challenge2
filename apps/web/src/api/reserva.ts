/**
 * Reserva de emergência e consultas do painel no servidor (FE-04 / #92).
 *
 * Segue `contracts/reserva.md` e `contracts/consultas-financeiras.md`. Meta,
 * saldo, progresso e cobertura são calculados pelo backend com valores que a
 * usuária declarou: a tela não recalcula regras e não consulta bancos.
 */
import { escrever, obter } from "./servidor";
import { rotaListagem, type ListaTransacoesServidor } from "./transacoes";

export type EstadoReserva = "calculado" | "meta_zero" | "dados_insuficientes";
export type DadoFaltante = "despesas_essenciais" | "meses_cobertura" | "saldo_inicial";

export interface ResumoReserva {
    estado: EstadoReserva;
    faltando: DadoFaltante[];
    moeda: "BRL";
    periodo: { mes_inicio: string; mes_fim: string; meses_no_periodo: number; meses_com_registro: number };
    despesas_essenciais_total: string;
    despesas_essenciais_mensais: string | null;
    meses_cobertura: number | null;
    meses_cobertos: string | null;
    saldo_inicial: string | null;
    aportes: string;
    retiradas: string;
    saldo_declarado: string | null;
    meta: string | null;
    progresso_percentual: string | null;
}

export interface DadosReserva {
    /** Texto decimal maior ou igual a zero. */
    saldo_inicial: string;
    /** Inteiro de 1 a 60, ou null para limpar. */
    meses_cobertura: number | null;
}

export type TipoMovimento = "aporte" | "retirada";

export interface DadosMovimento {
    tipo: TipoMovimento;
    valor: string;
    data: string;
    descricao: string;
}

export interface MovimentoReserva extends DadosMovimento {
    id: number;
    moeda: "BRL";
    criado_em: string;
}

export interface ListaMovimentos {
    moeda: "BRL";
    quantidade: number;
    limite: number;
    deslocamento: number;
    itens: MovimentoReserva[];
}

export interface ResumoPeriodo {
    periodo: { inicio: string; fim: string };
    dados: { receitas: string; despesas: string; despesas_essenciais: string; resultado: string; quantidade: number };
}

export interface SaldosContas {
    dados: { contas: { id: number; nome: string; tipo: string; saldo_declarado: string }[]; quantidade: number; total_declarado: string };
}

export const MESES_COBERTURA_MAXIMO = 60;

/** Movimentos por página; "Mostrar mais" busca a próxima com `deslocamento`. */
export const MOVIMENTOS_POR_PAGINA = 50;

/**
 * Junta a próxima página de movimentos à lista já carregada. A quantidade vem
 * da resposta mais nova; um movimento que mudou de página entre as duas
 * buscas não aparece duas vezes.
 */
export function juntarMovimentos(atual: ListaMovimentos, proxima: ListaMovimentos): ListaMovimentos {
    const vistos = new Set(atual.itens.map((item) => item.id));
    return {
        ...proxima,
        limite: atual.itens.length + proxima.itens.length,
        deslocamento: 0,
        itens: [...atual.itens, ...proxima.itens.filter((item) => !vistos.has(item.id))],
    };
}

export const NOME_FALTANTE: Record<DadoFaltante, string> = {
    despesas_essenciais: "despesas em categorias essenciais nos meses completos do período",
    meses_cobertura: "quantos meses você quer cobrir",
    saldo_inicial: "quanto você já tem guardado (saldo inicial)",
};

/** Marcos da régua: um por mês de cobertura, com o valor que cobre aquele mês. */
export function marcosDaReserva(mensais: string | null, meses: number | null): { meses: number; valor: string }[] {
    if (!mensais || !meses || meses < 1) return [];
    const centavos = Math.round(Number(mensais) * 100);
    return Array.from({ length: meses }, (_, indice) => ({ meses: indice + 1, valor: ((centavos * (indice + 1)) / 100).toFixed(2) }));
}

export const reservaApi = {
    obterResumo: () => obter<ResumoReserva>("/api/reserva"),
    configurar: async (dados: DadosReserva) => (await escrever("PUT", "/api/reserva", dados))!,
    listarMovimentos: (limite = MOVIMENTOS_POR_PAGINA, deslocamento = 0) =>
        obter<ListaMovimentos>(`/api/reserva/movimentacoes?limite=${limite}${deslocamento > 0 ? `&deslocamento=${deslocamento}` : ""}`),
    /** Busca a página seguinte à que já está carregada, até o movimento mais antigo. */
    mostrarMaisMovimentos: async (atual: ListaMovimentos) =>
        juntarMovimentos(atual, await reservaApi.listarMovimentos(MOVIMENTOS_POR_PAGINA, atual.itens.length)),
    registrarMovimento: async (dados: DadosMovimento) =>
        (await escrever<MovimentoReserva>("POST", "/api/reserva/movimentacoes", { ...dados, descricao: dados.descricao.trim() }))!,
    excluirMovimento: async (id: number): Promise<void> => {
        await escrever("DELETE", `/api/reserva/movimentacoes/${id}`);
    },
};

export const painelApi = {
    resumoPeriodo: (inicio: string, fim: string) =>
        obter<ResumoPeriodo>(`/api/consultas/resumo-periodo?data_inicio=${inicio}&data_fim=${fim}`),
    saldosContas: () => obter<SaldosContas>("/api/consultas/saldos-contas"),
    recentes: (inicio: string, fim: string) => obter<ListaTransacoesServidor>(rotaListagem({ data_inicio: inicio, data_fim: fim, limite: 5 })),
};
