"""Rota do chat (S6-01 / #99). Contrato em ``contracts/chat.md``.

Exige sessão e, por ser POST, token CSRF. O corpo só aceita ``pergunta``: quem
é a usuária, o que ela pode consultar e o ID de correlação vêm do servidor.
"""
from typing import Literal

from django.http import HttpResponse
from ninja import Field, Router, Schema

from financas.api import ERROS_ESCRITA, EntradaEstrita

from . import memoria
from .servico import IAIndisponivel, responder

router = Router(tags=["chat"])


class PerguntaIn(EntradaEstrita):
    pergunta: str = Field(min_length=1, max_length=1000, examples=["Quanto gastei com despesas essenciais em outubro?"])


class FonteOut(Schema):
    evidencia_id: str
    rotulo: str


class LigacaoOut(Schema):
    afirmacao_id: str
    evidencias_ids: list[str]


class EtapaOut(Schema):
    """Rastro de uma etapa: só IDs, nunca texto nem valores."""

    papel: str
    status: str
    duracao_ms: int
    codigo: str | None = None
    consumidos: list[str] = []
    produzidos: list[str] = []
    decisao: str | None = None


class RespostaChatOut(Schema):
    correlation_id: str
    estado: Literal["respondida", "abstencao", "pedido_complemento", "falha"]
    texto: str
    redacao: Literal["communication", "literal"] | None = None
    fontes: list[FonteOut] = []
    ligacoes: list[LigacaoOut] = []
    limites: list[str] = []
    perguntas_complemento: list[str] = []
    motivo: str | None = None
    etapas: list[EtapaOut] = []
    modo: Literal["integrado", "fixtures"]
    conversa_id: str = Field(description="Conversa da sessão; muda após 'nova conversa', logout ou inatividade.")


class ConversaOut(Schema):
    conversa_id: str


class ErroIAOut(Schema):
    codigo: str
    detail: str


@router.post(
    "/perguntas",
    response={200: RespostaChatOut, 503: ErroIAOut, **ERROS_ESCRITA},
)
def perguntar(request, response: HttpResponse, dados: PerguntaIn):
    """Responde a pergunta com o fluxo de quatro agentes, para a usuária da sessão."""
    try:
        resposta = responder(request.auth, dados.pergunta.strip(), request.session)
    except IAIndisponivel as erro:
        return 503, {"codigo": erro.codigo, "detail": str(erro)}
    response["X-Correlation-ID"] = resposta.correlation_id
    return 200, resposta.dados


@router.post("/conversas", response={201: ConversaOut, **ERROS_ESCRITA})
def nova_conversa(request):
    """Apaga a memória do chat desta sessão e começa uma conversa nova."""
    return 201, {"conversa_id": memoria.nova_conversa(request.session, request.auth)}
