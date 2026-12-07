/**
 * Simulação local do backend, usada enquanto os endpoints não existem.
 * Os cálculos ficam aqui de propósito: na integração este arquivo sai e a
 * interface continua apenas exibindo o que a API retornar. Os dados são fictícios
 * e vivem só na memória, nada financeiro é gravado no navegador.
 */
import type {
    BlocoResposta,
    Categoria,
    ConfirmacaoPrevia,
    Contexto,
    DadoFaltante,
    DadosTransacao,
    Decimal,
    Evidencia,
    FiltroTransacoes,
    FonteRenda,
    ItemDistribuicao,
    ListaTransacoes,
    MovimentoReserva,
    NovaFonteRenda,
    Perfil,
    Periodo,
    PreviaComprovante,
    Reserva,
    RespostaChat,
    ResumoMensal,
    ResumoRenda,
    Simulacao,
    SituacaoPeriodo,
    Transacao,
} from "./types";

export class ApiError extends Error {
    constructor(
        message: string,
        readonly campo?: string,
    ) {
        super(message);
        this.name = "ApiError";
    }
}

export type ModoSessao = "demonstracao" | "nova";
/** Permite reproduzir na interface os estados exigidos pela FE-01. */
export type Cenario = "normal" | "carregando" | "vazio" | "erro";

const HOJE = "2026-11-18";
const PERIODOS: Periodo[] = [
    { id: "2026-11", rotulo: "Novembro de 2026", inicio: "2026-11-01", fim: "2026-11-30" },
    { id: "2026-10", rotulo: "Outubro de 2026", inicio: "2026-10-01", fim: "2026-10-31" },
];
const MINIMO_REGISTROS_MES_FECHADO = 5;

const CATEGORIAS: Categoria[] = [
    { id: "renda-bolsa", nome: "Bolsa acadêmica", tipo: "receita", essencialPadrao: false },
    { id: "renda-estagio", nome: "Estágio", tipo: "receita", essencialPadrao: false },
    { id: "renda-salario", nome: "Salário ou serviços", tipo: "receita", essencialPadrao: false },
    { id: "renda-auxilio", nome: "Auxílios", tipo: "receita", essencialPadrao: false },
    { id: "moradia", nome: "Moradia", tipo: "despesa", essencialPadrao: true },
    { id: "alimentacao", nome: "Alimentação", tipo: "despesa", essencialPadrao: true },
    { id: "transporte", nome: "Transporte", tipo: "despesa", essencialPadrao: true },
    { id: "contas", nome: "Contas e internet", tipo: "despesa", essencialPadrao: true },
    { id: "saude", nome: "Saúde", tipo: "despesa", essencialPadrao: true },
    { id: "educacao", nome: "Educação", tipo: "despesa", essencialPadrao: false },
    { id: "lazer", nome: "Lazer", tipo: "despesa", essencialPadrao: false },
    { id: "assinaturas", nome: "Assinaturas", tipo: "despesa", essencialPadrao: false },
];

const FONTES_DOCUMENTAIS: Record<string, Evidencia> = {
    bcbReserva: {
        id: "F009-p42",
        fonteId: "F009",
        titulo: "Caderno de Educação Financeira, 2ª edição revisada",
        autor: "Banco Central do Brasil",
        pagina: 42,
        trecho: "manter uma reserva financeira (a reserva de emergência) para cobrir eventualidades é um importante cuidado para você não cair no endividamento.",
        url: "https://www.bcb.gov.br/content/cidadaniafinanceira/documentos_cidadania/cuidando_do_seu_dinheiro_gestao_de_Financas_Pessoais/caderno_cidadania_financeira.pdf",
    },
    cvmPeriodo: {
        id: "F005-p9",
        fonteId: "F005",
        titulo: "Guia CVM de planejamento financeiro",
        autor: "Comissão de Valores Mobiliários",
        pagina: 9,
        trecho: "calcule o montante de recursos necessários para cobrir o seu custo de vida por um período de 6 a 12 meses.",
        url: "http://www.investidor.gov.br/guiafinanceiro",
    },
    serasaMetodo: {
        id: "F015-p1",
        fonteId: "F015",
        titulo: "Método 50-30-20: aprenda a dividir o salário",
        autor: "Serasa",
        pagina: 1,
        trecho: "Embora essa divisão sirva como referência, ela pode ser ajustada conforme a realidade financeira de cada pessoa.",
        url: "https://www.serasa.com.br/score/blog/metodo-50-30-20-como-utilizar/",
    },
    serasaAjuste: {
        id: "F015-p2",
        fonteId: "F015",
        titulo: "Método 50-30-20: aprenda a dividir o salário",
        autor: "Serasa",
        pagina: 2,
        trecho: "Se não for possível reduzir gastos, ajuste os percentuais da regra (exemplo: 70-20-10).",
        url: "https://www.serasa.com.br/score/blog/metodo-50-30-20-como-utilizar/",
    },
    bcbLiquidez: {
        id: "F009-p61",
        fonteId: "F009",
        titulo: "Caderno de Educação Financeira, 2ª edição revisada",
        autor: "Banco Central do Brasil",
        pagina: 61,
        trecho: "aplique sua reserva de emergência em um investimento de alta liquidez e baixo risco. Afinal, nessa situação você vai precisar que o dinheiro esteja lá, sem perdas, e disponível de forma rápida.",
        url: "https://www.bcb.gov.br/content/cidadaniafinanceira/documentos_cidadania/cuidando_do_seu_dinheiro_gestao_de_Financas_Pessoais/caderno_cidadania_financeira.pdf",
    },
};

interface Banco {
    perfil: Perfil;
    fontes: FonteRenda[];
    transacoes: Transacao[];
    essenciaisCentavos: number | null;
    mesesCobertura: number | null;
    saldoInicialCentavos: number;
    movimentos: MovimentoReserva[];
    previas: Map<string, PreviaComprovante>;
    confirmacoes: Map<string, Transacao>;
    sequencia: number;
}

function paraCentavos(valor: Decimal): number {
    const encontrado = /^(\d+)(?:\.(\d{1,2}))?$/.exec(valor);
    if (!encontrado) {
        throw new ApiError("Informe um valor válido.", "valor");
    }
    return Number(encontrado[1]) * 100 + Number((encontrado[2] ?? "0").padEnd(2, "0"));
}

function paraDecimal(centavos: number): Decimal {
    const sinal = centavos < 0 ? "-" : "";
    const absoluto = Math.abs(centavos);
    return `${sinal}${Math.floor(absoluto / 100)}.${String(absoluto % 100).padStart(2, "0")}`;
}

function reais(valor: Decimal): string {
    const [inteiro, centavos] = valor.split(".");
    return `R$ ${inteiro.replace(/\B(?=(\d{3})+$)/g, ".")},${centavos}`;
}

function percentual(parte: number, total: number): Decimal {
    return (Math.round((parte * 1000) / total) / 10).toFixed(1);
}

function transacao(id: string, tipo: Transacao["tipo"], descricao: string, valor: Decimal, data: string, categoriaId: string, essencial = false): Transacao {
    return { id, tipo, descricao, valor, data, categoriaId, essencial, moeda: "BRL" };
}

function bancoDemonstracao(): Banco {
    return {
        perfil: { nome: "Clara", curso: "Software", semestre: 7, cadastroConcluido: true },
        fontes: [
            { id: "r1", nome: "Bolsa de estágio", tipo: "estagio", valorMensal: "2200.00", terminoPrevisto: "2027-06-30" },
            { id: "r2", nome: "Auxílio-transporte do estágio", tipo: "estagio", valorMensal: "240.00", terminoPrevisto: "2027-06-30" },
            { id: "r3", nome: "Iniciação científica", tipo: "bolsa_academica", valorMensal: "700.00", terminoPrevisto: "2027-07-31" },
        ],
        transacoes: [
            transacao("t01", "receita", "Bolsa de estágio", "2200.00", "2026-11-05", "renda-estagio"),
            transacao("t02", "receita", "Auxílio-transporte", "240.00", "2026-11-05", "renda-auxilio"),
            transacao("t03", "receita", "Iniciação científica", "700.00", "2026-11-07", "renda-bolsa"),
            transacao("t04", "despesa", "Aluguel", "950.00", "2026-11-06", "moradia", true),
            transacao("t05", "despesa", "Internet e celular", "120.00", "2026-11-06", "contas", true),
            transacao("t06", "despesa", "Passe mensal Gama–Plano", "210.00", "2026-11-06", "transporte", true),
            transacao("t07", "despesa", "Mercado do mês", "340.00", "2026-11-08", "alimentacao", true),
            transacao("t08", "despesa", "Consulta e remédios", "200.00", "2026-11-10", "saude", true),
            transacao("t09", "despesa", "Feira e mercado", "180.00", "2026-11-14", "alimentacao", true),
            transacao("t10", "despesa", "Cinema e lanche", "86.00", "2026-11-09", "lazer"),
            transacao("t11", "despesa", "Streaming", "39.90", "2026-11-11", "assinaturas"),
            transacao("t12", "despesa", "Delivery", "96.50", "2026-11-13", "alimentacao"),
            transacao("t13", "despesa", "Livro para o TCC", "89.90", "2026-11-15", "educacao"),
            transacao("t14", "despesa", "Encontro da turma", "94.00", "2026-11-16", "lazer"),
            transacao("t15", "receita", "Bolsa de estágio", "2200.00", "2026-10-05", "renda-estagio"),
            transacao("t16", "receita", "Iniciação científica", "700.00", "2026-10-07", "renda-bolsa"),
            transacao("t17", "despesa", "Aluguel", "950.00", "2026-10-06", "moradia", true),
            transacao("t18", "despesa", "Mercado do mês", "410.00", "2026-10-09", "alimentacao", true),
        ],
        essenciaisCentavos: 200000,
        mesesCobertura: 3,
        saldoInicialCentavos: 50000,
        movimentos: [
            { id: "m1", tipo: "aporte", valor: "200.00", data: "2026-11-05", descricao: "Aporte de novembro" },
            { id: "m2", tipo: "retirada", valor: "100.00", data: "2026-11-12", descricao: "Conserto do notebook" },
        ],
        previas: new Map(),
        confirmacoes: new Map(),
        sequencia: 100,
    };
}

function bancoNovo(): Banco {
    return {
        perfil: { nome: "", curso: null, semestre: null, cadastroConcluido: false },
        fontes: [],
        transacoes: [],
        essenciaisCentavos: null,
        mesesCobertura: null,
        saldoInicialCentavos: 0,
        movimentos: [],
        previas: new Map(),
        confirmacoes: new Map(),
        sequencia: 100,
    };
}

let banco = bancoDemonstracao();
let atrasoMs = 160;
let cenario: Cenario = "normal";
let bancoGuardado: Banco | null = null;
let versaoSessao = 0;

export function configurarAtraso(ms: number): void {
    atrasoMs = ms;
}

function proximoId(prefixo: string): string {
    banco.sequencia += 1;
    return `${prefixo}${banco.sequencia}`;
}

// Leituras: funcionam mesmo offline (os dados da demonstração vivem na memória)
// e não são canceladas por uma queda de conexão, para que as telas montadas
// atrás da tela offline não fiquem presas num erro quando a conexão volta.
async function responder<T>(gerar: () => T, atraso = atrasoMs): Promise<T> {
    if (cenario === "carregando") {
        await new Promise(() => undefined);
    }
    if (cenario === "erro") {
        throw new ApiError("Não foi possível falar com o servidor agora. Seus dados não foram alterados.");
    }
    if (atraso > 0) {
        await new Promise((resolver) => setTimeout(resolver, atraso));
    }
    return gerar();
}

// Escritas e chamadas que dependem do servidor: exigem conexão e são
// descartadas se a conexão cair ou a sessão mudar enquanto estão pendentes.
async function operar<T>(gerar: () => T, atraso = atrasoMs): Promise<T> {
    exigirConexao();
    const versao = versaoSessao;
    return responder(() => {
        exigirConexao();
        if (versao !== versaoSessao) throw new ApiError("A operação foi interrompida. Envie novamente se ainda precisar.");
        return gerar();
    }, atraso);
}

function exigirConexao(): void {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
        throw new ApiError("Você está sem conexão. Reconecte para continuar.");
    }
}

function buscarPeriodo(id: string): Periodo {
    const periodo = PERIODOS.find((item) => item.id === id);
    if (!periodo) {
        throw new ApiError("Período não encontrado.");
    }
    return periodo;
}

function validarTransacao(dados: DadosTransacao): void {
    if (!dados.descricao.trim()) {
        throw new ApiError("Descreva a movimentação.", "descricao");
    }
    if (paraCentavos(dados.valor) <= 0) {
        throw new ApiError("O valor precisa ser maior que zero.", "valor");
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dados.data)) {
        throw new ApiError("Informe uma data válida.", "data");
    }
    const categoria = CATEGORIAS.find((item) => item.id === dados.categoriaId);
    if (!categoria || categoria.tipo !== dados.tipo) {
        throw new ApiError("Escolha uma categoria deste tipo.", "categoriaId");
    }
}

function somar(itens: Transacao[]): number {
    return itens.reduce((total, item) => total + paraCentavos(item.valor), 0);
}

function calcularResumo(periodoId: string): ResumoMensal {
    const periodo = buscarPeriodo(periodoId);
    const doPeriodo = banco.transacoes.filter((item) => item.data.startsWith(periodoId));
    const despesas = doPeriodo.filter((item) => item.tipo === "despesa");
    const receitas = somar(doPeriodo.filter((item) => item.tipo === "receita"));
    const totalDespesas = somar(despesas);
    const essenciais = somar(despesas.filter((item) => item.essencial));
    const reserva = banco.movimentos
        .filter((item) => item.data.startsWith(periodoId))
        .reduce((total, item) => total + (item.tipo === "aporte" ? 1 : -1) * paraCentavos(item.valor), 0);
    const disponivel = receitas - totalDespesas - reserva;

    let situacao: SituacaoPeriodo = "fechado";
    if (doPeriodo.length === 0) {
        situacao = "sem_registros";
    } else if (HOJE >= periodo.inicio && HOJE <= periodo.fim) {
        situacao = "em_andamento";
    } else if (doPeriodo.length < MINIMO_REGISTROS_MES_FECHADO) {
        situacao = "parcial";
    }

    const partes: [ItemDistribuicao["chave"], string, number, string | null][] = [
        ["essenciais", "Essenciais", essenciais, "50%"],
        ["outros", "Outros gastos", totalDespesas - essenciais, "30%"],
        ["reserva", "Reserva", Math.max(reserva, 0), "20%"],
        ["livre", "Ainda sem destino", Math.max(disponivel, 0), null],
    ];
    const distribuicao: ItemDistribuicao[] =
        receitas > 0
            ? partes.map(([chave, rotulo, valor, referencia]) => ({
                  chave,
                  rotulo,
                  valor: paraDecimal(valor),
                  percentual: percentual(valor, receitas),
                  referencia,
              }))
            : [];

    const porCategoria = CATEGORIAS.filter((categoria) => categoria.tipo === "despesa")
        .map((categoria) => ({
            categoriaId: categoria.id,
            nome: categoria.nome,
            centavos: somar(despesas.filter((item) => item.categoriaId === categoria.id)),
        }))
        .filter((item) => item.centavos > 0)
        .sort((a, b) => b.centavos - a.centavos)
        .map(({ categoriaId, nome, centavos }) => ({ categoriaId, nome, total: paraDecimal(centavos) }));

    return {
        periodo,
        moeda: "BRL",
        situacao,
        receitas: paraDecimal(receitas),
        despesas: paraDecimal(totalDespesas),
        despesasEssenciais: paraDecimal(essenciais),
        disponivel: paraDecimal(disponivel),
        distribuicao,
        porCategoria,
    };
}

function saldoDeclaradoCentavos(): number {
    return banco.movimentos.reduce(
        (saldo, item) => saldo + (item.tipo === "aporte" ? 1 : -1) * paraCentavos(item.valor),
        banco.saldoInicialCentavos,
    );
}

function calcularReserva(): Reserva {
    const { essenciaisCentavos: essenciais, mesesCobertura: meses } = banco;
    const faltando: DadoFaltante[] = [];
    if (essenciais === null) faltando.push("despesas_essenciais");
    if (meses === null) faltando.push("meses_cobertura");

    const totalPorTipo = (tipo: MovimentoReserva["tipo"]) =>
        banco.movimentos.filter((item) => item.tipo === tipo).reduce((total, item) => total + paraCentavos(item.valor), 0);
    const saldo = saldoDeclaradoCentavos();
    const meta = essenciais !== null && meses !== null ? essenciais * meses : null;
    const calculavel = meta !== null && meta > 0;

    return {
        estado: faltando.length > 0 ? "dados_insuficientes" : calculavel ? "calculada" : "meta_zero",
        faltando,
        despesasEssenciaisMensais: essenciais === null ? null : paraDecimal(essenciais),
        mesesCobertura: meses,
        meta: meta === null ? null : paraDecimal(meta),
        saldoInicial: paraDecimal(banco.saldoInicialCentavos),
        totalAportes: paraDecimal(totalPorTipo("aporte")),
        totalRetiradas: paraDecimal(totalPorTipo("retirada")),
        saldoDeclarado: paraDecimal(saldo),
        progressoPercentual: calculavel ? percentual(saldo * 100, meta * 100) : null,
        mesesCobertos: calculavel && essenciais ? (Math.round((saldo * 10) / essenciais) / 10).toFixed(1) : null,
        marcos:
            calculavel && essenciais && meses
                ? Array.from({ length: meses }, (_, indice) => ({ meses: indice + 1, valor: paraDecimal(essenciais * (indice + 1)) }))
                : [],
        movimentos: [...banco.movimentos].sort((a, b) => b.data.localeCompare(a.data)),
        moeda: "BRL",
        calculadoEm: HOJE,
    };
}

function mesDepois(meses: number): string {
    const [ano, mes] = HOJE.split("-").map(Number);
    const total = ano * 12 + (mes - 1) + meses;
    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

const ETAPAS_EDUCATIVAS: RespostaChat["etapas"] = [
    { agente: "Research", resumo: "Buscou trechos no acervo educativo e consultou seus registros autorizados." },
    { agente: "Analysis", resumo: "Ligou cada afirmação a um trecho ou a um resultado calculado pelo sistema." },
    { agente: "Validation", resumo: "Conferiu citações, valores e dados faltantes. Resultado: aprovado." },
    { agente: "Communication", resumo: "Escreveu a resposta somente com o conteúdo aprovado." },
];

function montarResposta(pergunta: string): RespostaChat {
    const texto = pergunta.toLocaleLowerCase("pt-BR");
    const base = { id: proximoId("c"), correlationId: `demo-${banco.sequencia}` };
    const resposta = (estado: RespostaChat["estado"], blocos: BlocoResposta[], fontes: Evidencia[], limites: string[]): RespostaChat => ({
        ...base,
        estado,
        blocos,
        fontes,
        limites,
        etapas: ETAPAS_EDUCATIVAS,
    });

    if (/gast|despes/.test(texto) && !/50|orçamento|dividir/.test(texto)) {
        const periodo = PERIODOS[0];
        const resumo = calcularResumo(periodo.id);
        const categoria = CATEGORIAS.find((item) => item.tipo === "despesa" && texto.includes(item.nome.toLocaleLowerCase("pt-BR").split(" ")[0]));
        const total = categoria ? (resumo.porCategoria.find((item) => item.categoriaId === categoria.id)?.total ?? "0.00") : resumo.despesas;
        return resposta(
            "respondida",
            [
                {
                    origem: "pessoal",
                    texto: `Você registrou ${reais(total)} em ${categoria ? categoria.nome.toLocaleLowerCase("pt-BR") : "despesas"} em ${periodo.rotulo.toLocaleLowerCase("pt-BR")}.`,
                    evidencias: [],
                    detalhe: `Total calculado pelo sistema, de 01/11/2026 até ${HOJE.split("-").reverse().join("/")}.`,
                },
            ],
            [],
            ["O total considera apenas o que você declarou. O mês ainda está em andamento."],
        );
    }

    if (/onde|guardar|investir|aplicar|render/.test(texto)) {
        return resposta(
            "respondida",
            [
                {
                    origem: "educativa",
                    texto: "O Banco Central orienta manter a reserva em aplicações de alta liquidez e baixo risco, para que o dinheiro esteja disponível rapidamente e sem perdas quando você precisar.",
                    evidencias: ["F009-p61"],
                },
            ],
            [FONTES_DOCUMENTAIS.bcbLiquidez],
            ["O ContaComEla explica conceitos, mas não recomenda produtos ou ativos específicos para você."],
        );
    }

    if (/50|orçamento|dividir/.test(texto)) {
        return resposta(
            "respondida",
            [
                {
                    origem: "educativa",
                    texto: "O método 50-30-20 divide a renda líquida entre necessidades, desejos e metas financeiras. A própria fonte trata a divisão como referência e admite adaptar os percentuais, por exemplo para 70-20-10.",
                    evidencias: ["F015-p1", "F015-p2"],
                },
                ...(banco.transacoes.length > 0
                    ? [
                          {
                              origem: "pessoal" as const,
                              texto: `Em novembro, suas despesas essenciais representam ${calcularResumo("2026-11").distribuicao[0]?.percentual.replace(".", ",")}% da renda registrada.`,
                              evidencias: [],
                              detalhe: "Percentual calculado pelo sistema a partir dos seus registros de novembro de 2026.",
                          },
                      ]
                    : []),
            ],
            [FONTES_DOCUMENTAIS.serasaMetodo, FONTES_DOCUMENTAIS.serasaAjuste],
            ["O percentual é uma referência de organização, não uma avaliação da sua situação."],
        );
    }

    if (/reserva|emerg|meta|começar|comecar/.test(texto)) {
        const reserva = calcularReserva();
        if (reserva.estado !== "calculada") {
            return resposta(
                "dados_faltantes",
                [
                    {
                        origem: "pessoal",
                        texto: "Ainda não consigo calcular sua meta. Falta informar suas despesas essenciais mensais e quantos meses você quer cobrir.",
                        evidencias: [],
                    },
                    {
                        origem: "educativa",
                        texto: "O Banco Central descreve a reserva de emergência como um cuidado para cobrir eventualidades sem cair no endividamento.",
                        evidencias: ["F009-p42"],
                    },
                ],
                [FONTES_DOCUMENTAIS.bcbReserva],
                ["Nenhum valor foi presumido. A meta depende dos dados que você confirmar."],
            );
        }
        return resposta(
            "respondida",
            [
                {
                    origem: "pessoal",
                    texto: `Sua meta é de ${reais(reserva.meta as string)}, e você declarou ${reais(reserva.saldoDeclarado)} até agora (${reserva.progressoPercentual?.replace(".", ",")}%).`,
                    evidencias: [],
                    detalhe: `Cálculo do sistema: ${reais(reserva.despesasEssenciaisMensais as string)} de despesas essenciais × ${reserva.mesesCobertura} ${reserva.mesesCobertura === 1 ? "mês" : "meses"}.`,
                },
                {
                    origem: "educativa",
                    texto: `O Banco Central apresenta a reserva como proteção contra imprevistos. Já o guia da CVM orienta cobrir de 6 a 12 meses do custo de vida${(reserva.mesesCobertura as number) < 6 ? ", então a cobertura que você escolheu pode funcionar como uma primeira etapa" : ""}.`,
                    evidencias: ["F009-p42", "F005-p9"],
                },
            ],
            [FONTES_DOCUMENTAIS.bcbReserva, FONTES_DOCUMENTAIS.cvmPeriodo],
            ["O saldo é autodeclarado e não foi conferido com o seu banco.", "A cobertura ideal depende da sua situação. A escolha dos meses é sua."],
        );
    }

    return {
        ...resposta(
            "abstencao",
            [
                {
                    origem: "educativa",
                    texto: "Não encontrei fontes confiáveis no acervo para responder a essa pergunta, então prefiro não afirmar nada sobre o assunto.",
                    evidencias: [],
                },
            ],
            [],
            ["Tente perguntar sobre seus gastos, orçamento ou reserva de emergência."],
        ),
        etapas: [
            { agente: "Research", resumo: "Não encontrou trechos relevantes no acervo." },
            { agente: "Validation", resumo: "Bloqueou a resposta por falta de evidências." },
            { agente: "Communication", resumo: "Informou o limite sem criar conteúdo." },
        ],
    };
}

export const mockApi = {
    iniciarSessao(modo: ModoSessao | null): void {
        versaoSessao += 1;
        cenario = "normal";
        bancoGuardado = null;
        banco = modo === "demonstracao" ? bancoDemonstracao() : bancoNovo();
    },

    cancelarOperacoesPendentes(): void {
        versaoSessao += 1;
    },

    definirCenario(novo: Cenario): void {
        if (novo === "vazio" && cenario !== "vazio") {
            bancoGuardado = banco;
            banco = { ...bancoNovo(), perfil: { ...banco.perfil } };
        } else if (novo !== "vazio" && bancoGuardado) {
            banco = bancoGuardado;
            bancoGuardado = null;
        }
        cenario = novo;
    },

    // O contexto ignora o cenário para que a navegação continue disponível.
    obterContexto: (): Promise<Contexto> =>
        Promise.resolve({ perfil: { ...banco.perfil }, periodoAtual: PERIODOS[0], periodos: PERIODOS }),

    salvarPerfil: (perfil: Omit<Perfil, "cadastroConcluido">): Promise<Perfil> =>
        operar(() => {
            if (!perfil.nome.trim()) {
                throw new ApiError("Informe como podemos chamar você.", "nome");
            }
            banco.perfil = { ...perfil, nome: perfil.nome.trim(), cadastroConcluido: true };
            return { ...banco.perfil };
        }),

    listarCategorias: (): Promise<Categoria[]> => responder(() => CATEGORIAS),

    obterRenda: (): Promise<ResumoRenda> =>
        responder(() => {
            const total = (fontes: FonteRenda[]) => paraDecimal(fontes.reduce((soma, item) => soma + paraCentavos(item.valorMensal), 0));
            const comPrazo = banco.fontes.filter((item) => item.terminoPrevisto);
            const terminos = comPrazo.map((item) => item.terminoPrevisto as string).sort();
            return {
                fontes: [...banco.fontes],
                totalMensal: total(banco.fontes),
                totalComPrazo: total(comPrazo),
                proximoTermino: terminos[0] ?? null,
                moeda: "BRL",
            };
        }),

    criarFonteRenda: (dados: NovaFonteRenda): Promise<FonteRenda> =>
        operar(() => {
            if (!dados.nome.trim()) {
                throw new ApiError("Dê um nome para esta renda.", "nome");
            }
            if (paraCentavos(dados.valorMensal) <= 0) {
                throw new ApiError("O valor precisa ser maior que zero.", "valor");
            }
            const fonte = { ...dados, nome: dados.nome.trim(), id: proximoId("r") };
            banco.fontes.push(fonte);
            return fonte;
        }),

    removerFonteRenda: (id: string): Promise<void> =>
        operar(() => {
            banco.fontes = banco.fontes.filter((item) => item.id !== id);
        }),

    listarTransacoes: (filtro: FiltroTransacoes): Promise<ListaTransacoes> =>
        responder(() => {
            const periodo = buscarPeriodo(filtro.periodoId);
            const itens = banco.transacoes
                .filter(
                    (item) =>
                        item.data.startsWith(filtro.periodoId) &&
                        (!filtro.categoriaId || item.categoriaId === filtro.categoriaId) &&
                        (!filtro.tipo || item.tipo === filtro.tipo),
                )
                .sort((a, b) => b.data.localeCompare(a.data) || b.id.localeCompare(a.id));
            return {
                itens,
                totalReceitas: paraDecimal(somar(itens.filter((item) => item.tipo === "receita"))),
                totalDespesas: paraDecimal(somar(itens.filter((item) => item.tipo === "despesa"))),
                periodo,
                moeda: "BRL",
            };
        }),

    criarTransacao: (dados: DadosTransacao): Promise<Transacao> =>
        operar(() => {
            validarTransacao(dados);
            const nova: Transacao = { ...dados, descricao: dados.descricao.trim(), id: proximoId("t"), moeda: "BRL" };
            banco.transacoes.push(nova);
            return nova;
        }),

    editarTransacao: (id: string, dados: DadosTransacao): Promise<Transacao> =>
        operar(() => {
            validarTransacao(dados);
            const indice = banco.transacoes.findIndex((item) => item.id === id);
            if (indice < 0) {
                throw new ApiError("Movimentação não encontrada.");
            }
            banco.transacoes[indice] = { ...banco.transacoes[indice], ...dados, descricao: dados.descricao.trim() };
            return banco.transacoes[indice];
        }),

    excluirTransacao: (id: string): Promise<void> =>
        operar(() => {
            banco.transacoes = banco.transacoes.filter((item) => item.id !== id);
        }),

    obterResumo: (periodoId: string): Promise<ResumoMensal> => responder(() => calcularResumo(periodoId)),

    obterReserva: (): Promise<Reserva> => responder(calcularReserva),

    definirPlanoReserva: (plano: { despesasEssenciaisMensais: Decimal; mesesCobertura: number }): Promise<Reserva> =>
        operar(() => {
            if (!Number.isInteger(plano.mesesCobertura) || plano.mesesCobertura < 1 || plano.mesesCobertura > 24) {
                throw new ApiError("Informe de 1 a 24 meses de cobertura.", "meses");
            }
            banco.essenciaisCentavos = paraCentavos(plano.despesasEssenciaisMensais);
            banco.mesesCobertura = plano.mesesCobertura;
            return calcularReserva();
        }),

    registrarMovimento: (dados: Omit<MovimentoReserva, "id">): Promise<Reserva> =>
        operar(() => {
            const centavos = paraCentavos(dados.valor);
            if (centavos <= 0) {
                throw new ApiError("O valor precisa ser maior que zero.", "valor");
            }
            if (dados.tipo === "retirada" && centavos > saldoDeclaradoCentavos()) {
                throw new ApiError("A retirada é maior que o saldo declarado.", "valor");
            }
            banco.movimentos.push({ ...dados, id: proximoId("m") });
            return calcularReserva();
        }),

    simularAporte: (aporteMensal: Decimal): Promise<Simulacao> =>
        responder(() => {
            const reserva = calcularReserva();
            const aporte = paraCentavos(aporteMensal);
            if (aporte <= 0) {
                throw new ApiError("Informe um aporte maior que zero.", "valor");
            }
            if (reserva.meta === null) {
                throw new ApiError("Defina sua meta antes de simular.");
            }
            const restante = Math.max(paraCentavos(reserva.meta) - saldoDeclaradoCentavos(), 0);
            const mesesParaMeta = Math.ceil(restante / aporte);
            return {
                aporteMensal: paraDecimal(aporte),
                restante: paraDecimal(restante),
                mesesParaMeta,
                mesEstimado: mesesParaMeta > 0 ? mesDepois(mesesParaMeta) : null,
            };
        }),

    perguntar: (pergunta: string): Promise<RespostaChat> =>
        operar(() => {
            return montarResposta(pergunta);
        }, atrasoMs * 6),

    extrairComprovante: (arquivo: { type: string; size: number }): Promise<PreviaComprovante> =>
        operar(() => {
            if (!["image/jpeg", "image/png", "image/webp", "image/svg+xml"].includes(arquivo.type)) {
                throw new ApiError("Envie uma imagem em JPG, PNG ou WebP.");
            }
            if (arquivo.size > 5 * 1024 * 1024) {
                throw new ApiError("A imagem precisa ter até 5 MB.");
            }
            const previa: PreviaComprovante = {
                id: proximoId("p"),
                chaveIdempotencia: proximoId("k"),
                valor: {
                    valor: null,
                    status: "ambiguo",
                    opcoes: [
                        { valor: "43.90", rotulo: "R$ 43,90 (total)" },
                        { valor: "48.90", rotulo: "R$ 48,90 (subtotal)" },
                    ],
                    observacao: "Encontramos dois valores. Escolha o que foi pago.",
                },
                data: { valor: null, status: "ausente", observacao: "A data não está legível na imagem." },
                estabelecimento: { valor: "Padaria Exemplo", status: "legivel" },
                categoriaSugeridaId: "alimentacao",
            };
            banco.previas.set(previa.id, previa);
            return previa;
        }, atrasoMs * 5),

    confirmarPrevia: (previaId: string, chave: string, dados: ConfirmacaoPrevia): Promise<Transacao> =>
        operar(() => {
            const existente = banco.confirmacoes.get(chave);
            if (existente) {
                return existente;
            }
            if (!banco.previas.has(previaId)) {
                throw new ApiError("Esta prévia não está mais disponível.");
            }
            const nova = {
                tipo: "despesa" as const,
                descricao: dados.estabelecimento,
                valor: dados.valor,
                data: dados.data,
                categoriaId: dados.categoriaId,
                essencial: dados.essencial,
            };
            validarTransacao(nova);
            const registrada: Transacao = { ...nova, id: proximoId("t"), moeda: "BRL" };
            banco.transacoes.push(registrada);
            banco.confirmacoes.set(chave, registrada);
            banco.previas.delete(previaId);
            return registrada;
        }),
};
