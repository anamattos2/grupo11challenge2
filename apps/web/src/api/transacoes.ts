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

/** Itens por página na listagem; "Mostrar mais" busca a próxima com `deslocamento`. */
export const ITENS_POR_PAGINA = 50;

/**
 * Junta a próxima página à lista já carregada. Totais e quantidade vêm da
 * resposta mais nova; um item que mudou de posição entre as duas buscas não
 * aparece duas vezes.
 */
export function juntarPaginas(atual: ListaTransacoesServidor, proxima: ListaTransacoesServidor): ListaTransacoesServidor {
    const vistos = new Set(atual.itens.map((item) => item.id));
    return {
        ...proxima,
        limite: atual.itens.length + proxima.itens.length,
        deslocamento: 0,
        itens: [...atual.itens, ...proxima.itens.filter((item) => !vistos.has(item.id))],
    };
}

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
    /** Busca a página seguinte à que já está carregada, sem teto de itens. */
    mostrarMais: async (filtro: Omit<FiltroTransacoes, "limite" | "deslocamento">, atual: ListaTransacoesServidor) => {
        const proxima = await obter<ListaTransacoesServidor>(rotaListagem({ ...filtro, limite: ITENS_POR_PAGINA, deslocamento: atual.itens.length }));
        return juntarPaginas(atual, proxima);
    },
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

function montarMes(ano: number, mes: number): Mes {
    const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
    return {
        id: `${ano}-${doisDigitos(mes)}`,
        rotulo: `${MESES[mes - 1]} de ${ano}`,
        inicio: `${ano}-${doisDigitos(mes)}-01`,
        fim: `${ano}-${doisDigitos(mes)}-${doisDigitos(ultimoDia)}`,
    };
}

/** Os `quantidade` meses até o atual, do mais recente para o mais antigo. */
export function mesesRecentes(hoje: string, quantidade = 12): Mes[] {
    const [ano, mes] = hoje.split("-").map(Number);
    return Array.from({ length: quantidade }, (_, indice) => {
        const total = ano * 12 + (mes - 1) - indice;
        return montarMes(Math.floor(total / 12), (total % 12) + 1);
    });
}

/**
 * Primeiro ano que o formulário aceita e a listagem oferece. Os dois usam o
 * mesmo limite, então tudo que se registra aqui pode ser consultado,
 * editado e excluído depois.
 */
export const ANO_INICIAL = 2000;
export const DATA_MINIMA = `${ANO_INICIAL}-01-01`;

/** O mês de uma data (AAAA-MM-DD) ou de um id (AAAA-MM). */
export function mesDe(dataOuId: string): Mes {
    const [ano, mes] = dataOuId.split("-").map(Number);
    return montarMes(ano, mes);
}

/** Anos que a listagem oferece, do atual até `ANO_INICIAL`. */
export function anosDisponiveis(hoje: string): number[] {
    const atual = Number(hoje.slice(0, 4));
    return Array.from({ length: Math.max(atual - ANO_INICIAL + 1, 1) }, (_, indice) => atual - indice);
}

/** Meses de um ano, de janeiro em diante; no ano atual, só até o mês de hoje. */
export function mesesDoAno(ano: number, hoje: string): Mes[] {
    const [anoAtual, mesAtual] = hoje.split("-").map(Number);
    const ultimo = ano === anoAtual ? mesAtual : 12;
    return Array.from({ length: ultimo }, (_, indice) => montarMes(ano, indice + 1));
}

/** Mantém o mesmo mês ao trocar de ano, sem passar do mês atual. */
export function trocarAno(mesId: string, ano: number, hoje: string): string {
    const mes = Number(mesId.slice(5, 7));
    const ultimo = mesesDoAno(ano, hoje).length;
    return montarMes(ano, Math.min(mes, ultimo)).id;
}
