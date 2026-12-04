/**
 * Autenticação, perfil financeiro e contas manuais (FE-02 / #90).
 *
 * `contaServidor` fala com a API Django (contratos em `contracts/perfil-contas.md`
 * e no README da API). `contaMemoria` reproduz as mesmas regras na demonstração
 * local, sem servidor. As contas são cadastros manuais: não há conexão bancária.
 */
import { ErroServidor, escrever, modoServidor, obter } from "./servidor";

export interface Usuaria {
    id: number;
    username: string;
}

export type Previsibilidade = "fixa" | "variavel" | "mista" | "nao_informada";

export const PREVISIBILIDADES: { valor: Previsibilidade; rotulo: string }[] = [
    { valor: "nao_informada", rotulo: "Prefiro não informar" },
    { valor: "fixa", rotulo: "Fixa: recebo o mesmo valor todo mês" },
    { valor: "variavel", rotulo: "Variável: o valor muda de mês para mês" },
    { valor: "mista", rotulo: "Mista: parte fixa e parte variável" },
];

export interface DadosPerfil {
    nome_exibicao: string;
    previsibilidade_renda: Previsibilidade;
}

export interface PerfilFinanceiro extends DadosPerfil {
    criado_em: string;
    atualizado_em: string;
}

export type TipoConta = "corrente" | "poupanca" | "carteira" | "reserva" | "outra";

export const TIPOS_CONTA: { valor: TipoConta; rotulo: string }[] = [
    { valor: "corrente", rotulo: "Conta corrente" },
    { valor: "poupanca", rotulo: "Poupança" },
    { valor: "carteira", rotulo: "Carteira" },
    { valor: "reserva", rotulo: "Reserva" },
    { valor: "outra", rotulo: "Outra" },
];

export interface DadosConta {
    nome: string;
    tipo: TipoConta;
    /** Texto decimal com ponto, como "1500.50"; pode ser negativo. */
    saldo_declarado: string;
}

export interface Conta extends DadosConta {
    id: number;
    moeda: "BRL";
    criado_em: string;
    atualizado_em: string;
}

export interface ClienteConta {
    usuariaAtual(signal?: AbortSignal): Promise<Usuaria | null>;
    entrar(username: string, senha: string): Promise<Usuaria>;
    cadastrar(username: string, senha: string): Promise<Usuaria>;
    sair(signal?: AbortSignal): Promise<void>;
    /** `null` enquanto o perfil não existir (404 da API). */
    obterPerfil(signal?: AbortSignal): Promise<PerfilFinanceiro | null>;
    salvarPerfil(dados: DadosPerfil): Promise<PerfilFinanceiro>;
    listarContas(): Promise<Conta[]>;
    criarConta(dados: DadosConta): Promise<Conta>;
    editarConta(id: number, dados: DadosConta): Promise<Conta>;
}

export const MENSAGEM_LOGIN_INVALIDO = "E-mail ou senha incorretos.";
export const MENSAGEM_CONTA_DUPLICADA = "Já existe uma conta com este nome.";

/**
 * E-mails entram em minúsculas no cadastro e no login: o servidor recusa nomes
 * que só diferem na caixa, mas o login compara o texto exato.
 */
export function normalizarUsername(texto: string): string {
    const limpo = texto.trim();
    return limpo.includes("@") ? limpo.toLowerCase() : limpo;
}

/** Converte o saldo digitado ("-1.234,56") em decimal com sinal ("-1234.56"). */
export function paraSaldo(entrada: string, paraDecimal: (texto: string) => string | null): string | null {
    const texto = entrada.trim();
    const negativo = /^[-−]/.test(texto);
    const decimal = paraDecimal(texto.replace(/^[-−]\s*/, ""));
    if (decimal === null) return null;
    return negativo && Number(decimal) !== 0 ? `-${decimal}` : decimal;
}

export const contaServidor: ClienteConta = {
    async usuariaAtual(signal) {
        try {
            return await obter<Usuaria>("/api/auth/me", signal);
        } catch (erro) {
            if (erro instanceof ErroServidor && erro.status === 401) return null;
            throw erro;
        }
    },

    async entrar(username, senha) {
        try {
            return (await escrever<Usuaria>("POST", "/api/auth/login", { username: normalizarUsername(username), password: senha }))!;
        } catch (erro) {
            if (erro instanceof ErroServidor && erro.status === 401) throw new ErroServidor(401, MENSAGEM_LOGIN_INVALIDO);
            throw erro;
        }
    },

    async cadastrar(username, senha) {
        return (await escrever<Usuaria>("POST", "/api/auth/cadastro", { username: normalizarUsername(username), password: senha }))!;
    },

    async sair(signal) {
        try {
            await escrever("POST", "/api/auth/logout", undefined, signal);
        } catch (erro) {
            // Sessão já encerrada no servidor: para a tela, a saída deu certo.
            if (!(erro instanceof ErroServidor && erro.status === 401)) throw erro;
        }
    },

    async obterPerfil(signal) {
        try {
            return await obter<PerfilFinanceiro>("/api/perfil", signal);
        } catch (erro) {
            if (erro instanceof ErroServidor && erro.status === 404) return null;
            throw erro;
        }
    },

    async salvarPerfil(dados) {
        return (await escrever<PerfilFinanceiro>("PUT", "/api/perfil", { ...dados, nome_exibicao: dados.nome_exibicao.trim() }))!;
    },

    listarContas: () => obter<Conta[]>("/api/contas"),

    async criarConta(dados) {
        return (await escrever<Conta>("POST", "/api/contas", { ...dados, nome: dados.nome.trim() }))!;
    },

    async editarConta(id, dados) {
        return (await escrever<Conta>("PUT", `/api/contas/${id}`, { ...dados, nome: dados.nome.trim() }))!;
    },
};

/** Demonstração local com as mesmas regras do servidor; os dados somem ao sair. */
export function contaMemoria(): ClienteConta & { reiniciar(comDados: boolean): void } {
    const agora = () => new Date().toISOString();
    let perfil: PerfilFinanceiro | null = null;
    let contas: Conta[] = [];
    let proximoId = 1;

    const exemplo = (): void => {
        const criado = agora();
        perfil = { nome_exibicao: "Clara", previsibilidade_renda: "variavel", criado_em: criado, atualizado_em: criado };
        contas = [
            { id: 1, nome: "Conta universitária", tipo: "corrente", saldo_declarado: "850.00", moeda: "BRL", criado_em: criado, atualizado_em: criado },
            { id: 2, nome: "Reserva", tipo: "reserva", saldo_declarado: "600.00", moeda: "BRL", criado_em: criado, atualizado_em: criado },
        ];
        proximoId = 3;
    };

    const validarConta = (dados: DadosConta, id?: number): DadosConta => {
        const nome = dados.nome.trim();
        const campos: Record<string, string> = {};
        if (!nome) campos.nome = "Preencha este campo.";
        else if (nome.length > 80) campos.nome = "Este texto passou do tamanho permitido.";
        if (!/^-?\d{1,12}\.\d{2}$/.test(dados.saldo_declarado)) campos.saldo_declarado = "Informe o saldo, como 1.500,50.";
        if (Object.keys(campos).length) throw new ErroServidor(422, "Confira os campos destacados.", campos);
        if (contas.some((conta) => conta.id !== id && conta.nome.toLowerCase() === nome.toLowerCase())) {
            throw new ErroServidor(409, MENSAGEM_CONTA_DUPLICADA);
        }
        return { ...dados, nome };
    };

    exemplo();

    return {
        reiniciar(comDados) {
            perfil = null;
            contas = [];
            proximoId = 1;
            if (comDados) exemplo();
        },
        usuariaAtual: async () => null,
        entrar: async (username) => ({ id: 1, username: normalizarUsername(username) }),
        cadastrar: async (username) => ({ id: 1, username: normalizarUsername(username) }),
        sair: async () => undefined,
        obterPerfil: async () => (perfil ? { ...perfil } : null),
        async salvarPerfil(dados) {
            const nome = dados.nome_exibicao.trim();
            if (!nome || nome.length > 80) {
                throw new ErroServidor(422, "Confira os campos destacados.", { nome_exibicao: "Informe como podemos chamar você." });
            }
            const momento = agora();
            perfil = { ...dados, nome_exibicao: nome, criado_em: perfil?.criado_em ?? momento, atualizado_em: momento };
            return { ...perfil };
        },
        listarContas: async () => contas.map((conta) => ({ ...conta })),
        async criarConta(dados) {
            const validos = validarConta(dados);
            const momento = agora();
            const conta: Conta = { ...validos, id: proximoId++, moeda: "BRL", criado_em: momento, atualizado_em: momento };
            contas = [...contas, conta];
            return { ...conta };
        },
        async editarConta(id, dados) {
            const atual = contas.find((conta) => conta.id === id);
            if (!atual) throw new ErroServidor(404, "Não encontramos este registro.");
            const conta: Conta = { ...atual, ...validarConta(dados, id), atualizado_em: agora() };
            contas = contas.map((item) => (item.id === id ? conta : item));
            return { ...conta };
        },
    };
}

export const memoriaDemonstracao = contaMemoria();

/** Cliente usado pelas telas: o servidor com `VITE_API_MODO=api`, a memória na demonstração. */
export const contaApi: ClienteConta = modoServidor ? contaServidor : memoriaDemonstracao;
