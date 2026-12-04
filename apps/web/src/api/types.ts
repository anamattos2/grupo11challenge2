/**
 * Contrato proposto entre a PWA e a API financeira. Valores monetários trafegam
 * como texto decimal ("2000.00") para evitar arredondamento de ponto flutuante.
 */
export type Decimal = string;
export type Moeda = "BRL";

export type TipoRenda = "bolsa_academica" | "estagio" | "clt" | "pj";
export type Curso = "Aeroespacial" | "Automotiva" | "Eletrônica" | "Energia" | "Software";

export interface Perfil {
    nome: string;
    curso: Curso | null;
    semestre: number | null;
    cadastroConcluido: boolean;
}

export interface Periodo {
    id: string;
    rotulo: string;
    inicio: string;
    fim: string;
}

export interface Contexto {
    perfil: Perfil;
    periodoAtual: Periodo;
    periodos: Periodo[];
}

export interface FonteRenda {
    id: string;
    nome: string;
    tipo: TipoRenda;
    valorMensal: Decimal;
    terminoPrevisto: string | null;
}

export interface ResumoRenda {
    fontes: FonteRenda[];
    totalMensal: Decimal;
    totalComPrazo: Decimal;
    proximoTermino: string | null;
    moeda: Moeda;
}

export interface NovaFonteRenda {
    nome: string;
    tipo: TipoRenda;
    valorMensal: Decimal;
    terminoPrevisto: string | null;
}

export type TipoTransacao = "receita" | "despesa";

export interface Categoria {
    id: string;
    nome: string;
    tipo: TipoTransacao;
    essencialPadrao: boolean;
}

export interface Transacao {
    id: string;
    tipo: TipoTransacao;
    descricao: string;
    valor: Decimal;
    data: string;
    categoriaId: string;
    essencial: boolean;
    moeda: Moeda;
}

export type DadosTransacao = Omit<Transacao, "id" | "moeda">;

export interface FiltroTransacoes {
    periodoId: string;
    categoriaId?: string;
    tipo?: TipoTransacao;
}

export interface ListaTransacoes {
    itens: Transacao[];
    totalReceitas: Decimal;
    totalDespesas: Decimal;
    periodo: Periodo;
    moeda: Moeda;
}

export type SituacaoPeriodo = "em_andamento" | "parcial" | "fechado" | "sem_registros";
export type ChaveDistribuicao = "essenciais" | "outros" | "reserva" | "livre";

export interface ItemDistribuicao {
    chave: ChaveDistribuicao;
    rotulo: string;
    valor: Decimal;
    percentual: Decimal;
    referencia: string | null;
}

export interface ResumoMensal {
    periodo: Periodo;
    moeda: Moeda;
    situacao: SituacaoPeriodo;
    receitas: Decimal;
    despesas: Decimal;
    despesasEssenciais: Decimal;
    disponivel: Decimal;
    distribuicao: ItemDistribuicao[];
    porCategoria: { categoriaId: string; nome: string; total: Decimal }[];
}

export type EstadoReserva = "calculada" | "dados_insuficientes" | "meta_zero";
export type DadoFaltante = "despesas_essenciais" | "meses_cobertura";

export interface MovimentoReserva {
    id: string;
    tipo: "aporte" | "retirada";
    valor: Decimal;
    data: string;
    descricao: string;
}

export interface Reserva {
    estado: EstadoReserva;
    faltando: DadoFaltante[];
    despesasEssenciaisMensais: Decimal | null;
    mesesCobertura: number | null;
    meta: Decimal | null;
    saldoInicial: Decimal;
    totalAportes: Decimal;
    totalRetiradas: Decimal;
    saldoDeclarado: Decimal;
    progressoPercentual: Decimal | null;
    mesesCobertos: Decimal | null;
    marcos: { meses: number; valor: Decimal }[];
    movimentos: MovimentoReserva[];
    moeda: Moeda;
    calculadoEm: string;
}

export interface Simulacao {
    aporteMensal: Decimal;
    restante: Decimal;
    mesesParaMeta: number;
    mesEstimado: string | null;
}

export type OrigemBloco = "pessoal" | "educativa";
export type EstadoResposta = "respondida" | "dados_faltantes" | "abstencao" | "indisponivel";

export interface Evidencia {
    id: string;
    fonteId: string;
    titulo: string;
    autor: string;
    pagina: number;
    trecho: string;
    url: string;
}

export interface BlocoResposta {
    origem: OrigemBloco;
    texto: string;
    evidencias: string[];
    detalhe?: string;
}

export interface EtapaAgente {
    agente: "Research" | "Analysis" | "Validation" | "Communication";
    resumo: string;
}

export interface RespostaChat {
    id: string;
    estado: EstadoResposta;
    blocos: BlocoResposta[];
    fontes: Evidencia[];
    limites: string[];
    etapas: EtapaAgente[];
    correlationId: string;
}

export type StatusCampo = "legivel" | "ambiguo" | "ausente";

export interface CampoExtraido {
    valor: string | null;
    status: StatusCampo;
    opcoes?: { valor: string; rotulo: string }[];
    observacao?: string;
}

export interface PreviaComprovante {
    id: string;
    chaveIdempotencia: string;
    valor: CampoExtraido;
    data: CampoExtraido;
    estabelecimento: CampoExtraido;
    categoriaSugeridaId: string;
    duplicacaoProvavel?: boolean;
    aviso?: string;
}

export interface ConfirmacaoPrevia {
    valor: Decimal;
    data: string;
    estabelecimento: string;
    categoriaId: string;
    essencial: boolean;
}
