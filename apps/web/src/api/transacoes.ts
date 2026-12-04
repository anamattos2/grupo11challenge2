/**
 * Categorias, receitas e despesas no servidor (FE-03 / #91).
 *
 * Segue `contracts/transacoes-categorias.md`: valores como texto decimal,
 * "essencial" é atributo da categoria de despesa, e registrar uma transação não
 * altera o saldo declarado de uma conta. Nada é importado de bancos.
 */
import { escrever, obter } from "./servidor";

export type TipoLancamento = "receita" | "despesa";

export interface DadosCategoria {
    nome: string;
    tipo: TipoLancamento;
    /** Só categorias de despesa podem ser essenciais. */
    essencial: boolean;
}

export interface CategoriaServidor extends DadosCategoria {
    id: number;
    criado_em: string;
    atualizado_em: string;
}

export interface DadosTransacao {
    tipo: TipoLancamento;
    /** Texto decimal maior que zero, como "89.90". */
    valor: string;
    /** AAAA-MM-DD, até hoje. */
    data: string;
    categoria_id: number;
    conta_id: number | null;
    descricao: string;
}

export interface TransacaoServidor extends DadosTransacao {
    id: number;
    moeda: "BRL";
    categoria_nome: string;
    criado_em: string;
    atualizado_em: string;
}

export interface FiltroTransacoes {
    data_inicio?: string;
    data_fim?: string;
    categoria_id?: number;
    tipo?: TipoLancamento;
    limite?: number;
    deslocamento?: number;
}

export interface ListaTransacoesServidor {
    periodo: { inicio: string | null; fim: string | null };
    moeda: "BRL";
    totais: { receitas: string; despesas: string; resultado: string };
    /** Total de registros do filtro, não só desta página. */
    quantidade: number;
    limite: number;
    deslocamento: number;
    itens: TransacaoServidor[];
}

/** A API aceita até 200 itens por página. */
export const LIMITE_MAXIMO = 200;

export function rotaListagem(filtro: FiltroTransacoes): string {
    const parametros = new URLSearchParams();
    for (const [chave, valor] of Object.entries(filtro)) {
        if (valor !== undefined && valor !== null && valor !== "") parametros.set(chave, String(valor));
    }
    const consulta = parametros.toString();
    return consulta ? `/api/transacoes?${consulta}` : "/api/transacoes";
}

const limparCategoria = (dados: DadosCategoria): DadosCategoria => ({
    nome: dados.nome.trim(),
    tipo: dados.tipo,
    essencial: dados.tipo === "despesa" && dados.essencial,
});

const limparTransacao = (dados: DadosTransacao): DadosTransacao => ({ ...dados, descricao: dados.descricao.trim() });

export const transacoesApi = {
    listarCategorias: () => obter<CategoriaServidor[]>("/api/categorias"),
    criarCategoria: async (dados: DadosCategoria) => (await escrever<CategoriaServidor>("POST", "/api/categorias", limparCategoria(dados)))!,
    editarCategoria: async (id: number, dados: DadosCategoria) => (await escrever<CategoriaServidor>("PUT", `/api/categorias/${id}`, limparCategoria(dados)))!,
    excluirCategoria: async (id: number): Promise<void> => {
        await escrever("DELETE", `/api/categorias/${id}`);
    },

    listarTransacoes: (filtro: FiltroTransacoes) => obter<ListaTransacoesServidor>(rotaListagem(filtro)),
    criarTransacao: async (dados: DadosTransacao) => (await escrever<TransacaoServidor>("POST", "/api/transacoes", limparTransacao(dados)))!,
    editarTransacao: async (id: number, dados: DadosTransacao) => (await escrever<TransacaoServidor>("PUT", `/api/transacoes/${id}`, limparTransacao(dados)))!,
    excluirTransacao: async (id: number): Promise<void> => {
        await escrever("DELETE", `/api/transacoes/${id}`);
    },
};

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

export interface Mes {
    id: string;
    rotulo: string;
    inicio: string;
    fim: string;
}

const doisDigitos = (numero: number) => String(numero).padStart(2, "0");

/** Data de hoje (AAAA-MM-DD) no fuso de São Paulo, o mesmo que o servidor usa para recusar datas futuras. */
export function hojeEmSaoPaulo(agora: Date = new Date()): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);
}

/** Os `quantidade` meses até o atual, do mais recente para o mais antigo. */
export function mesesRecentes(hoje: string, quantidade = 12): Mes[] {
    const [ano, mes] = hoje.split("-").map(Number);
    return Array.from({ length: quantidade }, (_, indice) => {
        const total = ano * 12 + (mes - 1) - indice;
        const a = Math.floor(total / 12);
        const m = (total % 12) + 1;
        const ultimoDia = new Date(Date.UTC(a, m, 0)).getUTCDate();
        return {
            id: `${a}-${doisDigitos(m)}`,
            rotulo: `${MESES[m - 1]} de ${a}`,
            inicio: `${a}-${doisDigitos(m)}-01`,
            fim: `${a}-${doisDigitos(m)}-${doisDigitos(ultimoDia)}`,
        };
    });
}
