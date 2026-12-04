/**
 * Cliente HTTP da API Django (FE-02 / #90): sessão em cookie, CSRF nas escritas
 * e erros traduzidos para mensagens que a pessoa entende.
 *
 * Com `VITE_API_MODO=api`, autenticação, perfil e contas usam o servidor. Sem
 * a variável, o aplicativo continua na demonstração local.
 */
export const modoServidor = import.meta.env.VITE_API_MODO === "api";

const FALHA_DE_REDE = "Não foi possível falar com o servidor agora. Confira a conexão e tente de novo.";

const MENSAGENS_STATUS: Record<number, string> = {
    401: "Sua sessão terminou. Entre novamente.",
    403: "O servidor recusou a operação. Recarregue a página e tente de novo.",
    404: "Não encontramos este registro.",
    409: "Já existe um registro com estes dados.",
    422: "Confira os campos destacados.",
};

/** Mensagens para os tipos de erro de validação do Django Ninja (o `msg` pode vir em inglês). */
const MENSAGENS_TIPO: Record<string, string> = {
    missing: "Preencha este campo.",
    string_too_short: "Preencha este campo.",
    string_too_long: "Este texto passou do tamanho permitido.",
    string_pattern_mismatch: "Use só letras, números e pontuação comum.",
    enum: "Escolha uma das opções.",
    literal_error: "Escolha uma das opções.",
    extra_forbidden: "Este campo não pode ser enviado.",
};

/** Tipos cujo `msg` já vem em português do próprio backend. */
const MENSAGEM_DO_SERVIDOR = new Set(["value_error", "username_invalido", "senha_invalida", "referencia_invalida", "filtro_desconhecido"]);

export class ErroServidor extends Error {
    constructor(
        public readonly status: number,
        mensagem: string,
        /** Erros por campo (último item de `loc` do 422). */
        public readonly campos: Record<string, string> = {},
    ) {
        super(mensagem);
        this.name = "ErroServidor";
    }
}

interface ErroValidacao {
    type?: string;
    loc?: (string | number)[];
    msg?: string;
}

function mensagemDoCampo(erro: ErroValidacao): string {
    const tipo = erro.type ?? "";
    if (MENSAGEM_DO_SERVIDOR.has(tipo) && erro.msg) return erro.msg.replace(/^Value error, /, "");
    return MENSAGENS_TIPO[tipo] ?? "Confira este campo.";
}

/** Converte uma resposta de erro da API em `ErroServidor`. Exportada para os testes. */
export async function lerErro(resposta: Response): Promise<ErroServidor> {
    const status = resposta.status;
    let detalhe: unknown = null;
    try {
        detalhe = ((await resposta.json()) as { detail?: unknown }).detail ?? null;
    } catch {
        // Corpo vazio ou não JSON: fica a mensagem padrão do status.
    }
    if (status === 422 && Array.isArray(detalhe)) {
        const campos: Record<string, string> = {};
        for (const item of detalhe as ErroValidacao[]) {
            const campo = String(item.loc?.at(-1) ?? "");
            if (campo && !campos[campo]) campos[campo] = mensagemDoCampo(item);
        }
        return new ErroServidor(status, MENSAGENS_STATUS[422], campos);
    }
    // 401 e 403 têm mensagens fixas: o detalhe do Django vem em inglês ("Unauthorized").
    const usarDetalhe = typeof detalhe === "string" && status !== 401 && status !== 403;
    const mensagem = usarDetalhe ? (detalhe as string) : MENSAGENS_STATUS[status] ?? FALHA_DE_REDE;
    return new ErroServidor(status, mensagem);
}

async function buscar(rota: string, opcoes: RequestInit): Promise<Response> {
    let resposta: Response;
    try {
        resposta = await fetch(rota, { credentials: "same-origin", cache: "no-store", ...opcoes });
    } catch (erro) {
        if (erro instanceof DOMException && erro.name === "AbortError") throw erro;
        throw new ErroServidor(0, FALHA_DE_REDE);
    }
    if (!resposta.ok) throw await lerErro(resposta);
    return resposta;
}

async function tokenCsrf(signal?: AbortSignal): Promise<string> {
    const resposta = await buscar("/api/auth/csrf", { signal });
    return ((await resposta.json()) as { csrf_token: string }).csrf_token;
}

export async function obter<T>(rota: string, signal?: AbortSignal): Promise<T> {
    const resposta = await buscar(rota, { signal });
    return (await resposta.json()) as T;
}

/**
 * POST, PUT ou DELETE com um token CSRF novo a cada escrita: o login troca o token,
 * então um token guardado deixaria de valer.
 */
export async function escrever<T>(metodo: "POST" | "PUT" | "DELETE", rota: string, dados?: object, signal?: AbortSignal): Promise<T | null> {
    const token = await tokenCsrf(signal);
    const resposta = await buscar(rota, {
        method: metodo,
        headers: { "X-CSRFToken": token, ...(dados && { "Content-Type": "application/json" }) },
        body: dados ? JSON.stringify(dados) : undefined,
        signal,
    });
    if (resposta.status === 204) return null;
    return (await resposta.json()) as T;
}
