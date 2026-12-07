import type { CampoExtraido, Categoria, ConfirmacaoPrevia, PreviaComprovante, Transacao } from "./types";

export type DespesaConfirmada = Pick<Transacao, "descricao" | "valor" | "data">;

export const comprovantesIntegrados = import.meta.env.VITE_COMPROVANTES_MODO === "api";

interface CampoOCR {
    estado: "presente" | "ausente" | "ambiguo";
    valor: string | null;
    candidatos: string[];
    motivo: string | null;
}

export class ErroComprovante extends Error {
    constructor(message: string, readonly codigo?: string) {
        super(message);
    }
}

async function conferir(resposta: Response): Promise<Response> {
    if (resposta.ok) return resposta;
    const dados = await resposta.json().catch(() => ({})) as {
        codigo?: string;
        detail?: string | { msg: string }[];
    };
    if (resposta.status === 401 || resposta.status === 403) {
        throw new ErroComprovante("Entre na sessão do servidor para continuar.", dados.codigo);
    }
    const detalhe = typeof dados.detail === "string" ? dados.detail : dados.detail?.[0]?.msg;
    throw new ErroComprovante(detalhe || "Não foi possível concluir a operação.", dados.codigo);
}

async function enviar(rota: string, corpo?: FormData | object): Promise<Response> {
    const token = await conferir(await fetch("/api/auth/csrf", { cache: "no-store", credentials: "same-origin" }));
    const { csrf_token } = await token.json() as { csrf_token: string };
    const multipart = corpo instanceof FormData;
    return fetch(rota, {
        method: "POST",
        credentials: "same-origin",
        headers: { "X-CSRFToken": csrf_token, ...(corpo && !multipart ? { "Content-Type": "application/json" } : {}) },
        body: multipart ? corpo : corpo ? JSON.stringify(corpo) : undefined,
    });
}

export async function categoriasDoComprovante(): Promise<Categoria[]> {
    const resposta = await conferir(await fetch("/api/categorias", { credentials: "same-origin", cache: "no-store" }));
    const categorias = await resposta.json() as { id: number; nome: string; tipo: Categoria["tipo"]; essencial: boolean }[];
    return categorias.map(({ id, nome, tipo, essencial }) => ({ id: String(id), nome, tipo, essencialPadrao: essencial }));
}

function campo(campoOCR?: CampoOCR): CampoExtraido {
    return {
        status: campoOCR?.estado === "presente" ? "legivel" : campoOCR?.estado ?? "ausente",
        valor: campoOCR?.valor ?? null,
        observacao: campoOCR?.motivo ?? undefined,
        opcoes: campoOCR?.candidatos.map((valor) => ({ valor, rotulo: valor })),
    };
}

export async function revisarComprovante(arquivo: File): Promise<PreviaComprovante> {
    const form = new FormData();
    form.set("arquivo", arquivo);
    const upload = await conferir(await enviar("/api/comprovantes", form));
    const { id, duplicacao_provavel } = await upload.json() as { id: string; duplicacao_provavel: boolean };
    const extracao = await enviar(`/api/comprovantes/${id}/extracao`);
    const campos = extracao.status === 503 ? undefined : (await (await conferir(extracao)).json() as {
        campos: { valor_total: CampoOCR; data: CampoOCR; estabelecimento: CampoOCR };
    }).campos;
    return {
        id,
        chaveIdempotencia: id,
        valor: campo(campos?.valor_total),
        data: campo(campos?.data),
        estabelecimento: campo(campos?.estabelecimento),
        categoriaSugeridaId: "",
        duplicacaoProvavel: duplicacao_provavel,
        aviso: campos ? undefined : "A leitura automática está indisponível. Preencha os campos manualmente.",
    };
}

export async function confirmarComprovante(id: string, dados: ConfirmacaoPrevia, aceitarDuplicacao: boolean): Promise<DespesaConfirmada> {
    const resposta = await conferir(await enviar(`/api/comprovantes/${id}/confirmacao`, {
        valor: dados.valor,
        data: dados.data,
        descricao: dados.estabelecimento,
        categoria_id: Number(dados.categoriaId),
        aceitar_duplicacao: aceitarDuplicacao,
    }));
    return await resposta.json() as DespesaConfirmada;
}
