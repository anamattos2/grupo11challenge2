export interface RespostaChatApi {
    correlation_id: string;
    estado: "respondida" | "abstencao" | "pedido_complemento" | "falha";
    texto: string;
    fontes: { evidencia_id: string; rotulo: string }[];
    ligacoes: { afirmacao_id: string; evidencias_ids: string[] }[];
    limites: string[];
    perguntas_complemento: string[];
    motivo: string | null;
    etapas: { papel: string; status: string; codigo: string | null; decisao: string | null; duracao_ms: number }[];
    modo: "integrado" | "fixtures";
}

// Com VITE_API_MODO=api (FE-02 / #90), o app todo usa a sessão do servidor, inclusive o chat.
export const chatIntegrado = import.meta.env.VITE_CHAT_MODO === "api" || import.meta.env.VITE_API_MODO === "api";
export const LIMITE_PERGUNTA = 1000;

const erros: Record<number, string> = {
    401: "Entre no chat com sua conta do servidor.",
    403: "O servidor recusou a operação. Tente novamente.",
    422: "Confira os dados enviados e tente novamente.",
    503: "O assistente está indisponível no servidor.",
};

export class ErroChat extends Error {
    constructor(public readonly status: number) {
        super(erros[status] ?? "Não foi possível acessar o chat agora.");
    }
}

async function conferir(resposta: Response): Promise<Response> {
    if (!resposta.ok) throw new ErroChat(resposta.status);
    return resposta;
}

async function enviar(rota: string, dados?: object, signal?: AbortSignal): Promise<Response> {
    const csrf = await conferir(await fetch("/api/auth/csrf", { credentials: "same-origin", cache: "no-store", signal }));
    const { csrf_token } = await csrf.json() as { csrf_token: string };
    return conferir(await fetch(rota, {
        method: "POST",
        credentials: "same-origin",
        headers: { "X-CSRFToken": csrf_token, ...(dados && { "Content-Type": "application/json" }) },
        body: dados ? JSON.stringify(dados) : undefined,
        signal,
    }));
}

export async function sessaoDoChat(signal: AbortSignal): Promise<boolean> {
    const resposta = await fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store", signal });
    if (resposta.status === 401) return false;
    await conferir(resposta);
    return true;
}

export async function entrarNoChat(username: string, password: string, signal: AbortSignal): Promise<void> {
    await enviar("/api/auth/login", { username, password }, signal);
}

export async function sairDoChat(signal?: AbortSignal): Promise<void> {
    try {
        await enviar("/api/auth/logout", undefined, signal);
    } catch (erro) {
        if (!(erro instanceof ErroChat && erro.status === 401)) throw erro;
    }
}

export async function perguntarAoChat(pergunta: string, signal: AbortSignal): Promise<RespostaChatApi> {
    const limpa = pergunta.trim();
    if (!limpa || [...limpa].length > LIMITE_PERGUNTA) throw new ErroChat(422);
    const resposta = await enviar("/api/chat/perguntas", { pergunta: limpa }, signal);
    return resposta.json() as Promise<RespostaChatApi>;
}
