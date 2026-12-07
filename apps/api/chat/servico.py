"""Monta o contexto, os agentes e o log de uma pergunta do chat (S6-01 / #99).

A usuária vem da sessão. O que os agentes recebem (contexto, permissões, data,
ID de correlação) é montado aqui, nunca pelo corpo da requisição. Tudo que
depende do pacote ``finance_ai`` é importado só na hora do uso: o backend sobe
mesmo sem a camada de IA instalada, e a rota responde ``ia_indisponivel``.

Cada requisição monta os próprios agentes. Eles guardam a usuária da sessão em
uma função (``resolver_usuaria``), então nada com a usuária fica em variável
global entre requisições.
"""
from dataclasses import dataclass
from datetime import date
import json
import logging
import threading
from typing import Any, Callable
from uuid import uuid4

from django.conf import settings
from django.db import connections
from django.utils import timezone

from config.observabilidade import (
    PADRAO_CORRELATION_ID,
    com_correlation_id,
    correlation_id_atual,
    novo_correlation_id as gerar_correlation_id,
)

from . import memoria

logger = logging.getLogger("chat")

#: Usuária fictícia que a fixture financeira conhece (modo ``fixtures``).
USUARIA_DA_FIXTURE = "usuaria-ficticia-a"


class IAIndisponivel(Exception):
    """A camada de IA não está instalada ou não foi configurada."""

    codigo = "ia_indisponivel"


@dataclass(frozen=True)
class Resposta:
    dados: dict[str, Any]
    correlation_id: str


def referencia_da_usuaria(usuaria) -> str:
    """Referência opaca da usuária no contexto dos agentes."""
    return f"usuaria-{usuaria.pk}"


def novo_correlation_id() -> str:
    """ID da requisição em andamento (``CorrelacaoMiddleware``) ou, fora dela, um novo."""
    atual = correlation_id_atual()
    return atual if PADRAO_CORRELATION_ID.match(atual) else gerar_correlation_id()


def fechar_conexao_da_thread(funcao: Callable, thread_da_requisicao: int) -> Callable:
    """Fecha a conexão com o banco que uma thread auxiliar abriu.

    Os agentes rodam em threads com prazo, e cada thread do Django tem a própria
    conexão. Sem fechá-la ao fim da ferramenta, cada requisição deixaria uma
    conexão aberta no PostgreSQL. Na thread da requisição nada é fechado.
    """
    def envolvida(*args, **kwargs):
        try:
            return funcao(*args, **kwargs)
        finally:
            if threading.get_ident() != thread_da_requisicao:
                connections.close_all()
    return envolvida


def _prazos():
    from finance_ai.agents.prazos import PRAZOS_PADRAO, PrazosFluxo

    total, agente = settings.CHAT_PRAZO_TOTAL, settings.CHAT_PRAZO_AGENTE
    if total is None and agente is None:
        return PRAZOS_PADRAO
    por_agente = {} if agente is None else dict.fromkeys(
        ("research", "analysis", "validation", "communication"), agente)
    return PrazosFluxo(**por_agente, **({} if total is None else {"total": total}))


def _modelo_llm():
    """``ChatOllama`` local, ou ``None`` sem ``CHAT_OLLAMA_MODELO``. Só no modo integrado."""
    if not settings.CHAT_OLLAMA_MODELO:
        return None
    from finance_ai.agents.planejador import modelo_ollama

    return modelo_ollama(settings.CHAT_OLLAMA_MODELO, num_predict=settings.OLLAMA_NUM_PREDICT,
                         request_timeout=settings.OLLAMA_REQUEST_TIMEOUT)


def _retriever_integrado():
    from finance_ai.agents.ferramentas import RetrieverChroma, titulos_do_catalogo

    if not settings.CHAT_CHROMA_DB or not settings.CHAT_CHROMA_COLECAO:
        raise IAIndisponivel("CHAT_CHROMA_DB e CHAT_CHROMA_COLECAO são obrigatórios no modo integrado.")
    return RetrieverChroma(
        db_path=settings.CHAT_CHROMA_DB,
        colecao=settings.CHAT_CHROMA_COLECAO,
        titulos=titulos_do_catalogo(settings.CHAT_CATALOGO),
    )


def aquecer_busca() -> threading.Thread:
    """Carrega o modelo de embeddings numa thread; falhas aparecem na primeira pergunta."""
    def carregar():
        try:
            from finance_ai.vector_index import _load_encoder

            _load_encoder()
        except Exception as erro:  # noqa: BLE001 - aquecer é só uma otimização
            logger.warning("chat: não foi possível aquecer a busca (%s)", type(erro).__name__)

    thread = threading.Thread(target=carregar, name="chat-aquecer-busca", daemon=True)
    thread.start()
    return thread


def construir_agentes(usuaria, correlation_id: str | None = None):
    """Devolve ``(Agentes, ResearchAgent, ref_da_usuaria)`` para esta requisição."""
    from finance_ai.agents.analysis import AnalysisAgent, RedatorLLM
    from finance_ai.agents.backend import FonteFinanceiraBackend
    from finance_ai.agents.communication import CommunicationAgent
    from finance_ai.agents.ferramentas import criar_ferramentas
    from finance_ai.agents.fixtures import ConsultaFinanceiraFixture, RetrieverFixture
    from finance_ai.agents.grafo import Agentes
    from finance_ai.agents.planejador import PlanejadorLLM
    from finance_ai.agents.research import ResearchAgent
    from finance_ai.agents.validation import ValidationAgent

    from financas.ferramentas import executar_ferramenta

    # O Ollama só entra no modo integrado: em fixtures o fluxo usa só regras,
    # mesmo com CHAT_OLLAMA_MODELO preenchido, e não depende de modelo local.
    modelo = None
    if settings.CHAT_MODO == "integrado":
        modelo = _modelo_llm()
        ref = referencia_da_usuaria(usuaria)
        retriever = _retriever_integrado()
        ferramenta = fechar_conexao_da_thread(executar_ferramenta, threading.get_ident())
        if correlation_id:
            # As ferramentas rodam nas threads dos agentes: o ID vai junto (S6-03 / #101).
            ferramenta = com_correlation_id(ferramenta, correlation_id)
        fonte = FonteFinanceiraBackend(
            ferramenta,
            resolver_usuaria=lambda referencia: usuaria if referencia == ref else None,
        )
    else:
        ref = USUARIA_DA_FIXTURE
        retriever, fonte = RetrieverFixture(), ConsultaFinanceiraFixture()

    planejador = PlanejadorLLM(modelo, criar_ferramentas(retriever, fonte)) if modelo else None
    research = ResearchAgent(retriever, fonte, planejador)
    analysis = AnalysisAgent(RedatorLLM(modelo) if modelo else None)
    communication = CommunicationAgent(
        (lambda prompt: str(modelo.invoke(prompt).content)) if modelo else None)
    agentes = Agentes(research=research, analysis=analysis, validation=ValidationAgent(),
                      communication=communication)
    return agentes, research, ref


def construir_contexto(ref: str, *, hoje: date | None = None, correlation_id: str | None = None,
                       conversa_id: str | None = None, memoria: tuple[str, ...] = ()):
    """Contexto autorizado: só o backend o monta, a partir da sessão.

    ``conversa_id`` e ``memoria`` vêm da sessão (ver ``chat.memoria``), nunca do
    corpo da requisição.
    """
    from finance_ai.agents.contratos import ContextoAutorizado, Permissao

    return ContextoAutorizado(
        correlation_id=correlation_id or novo_correlation_id(),
        usuaria_ref=ref,
        conversa_id=conversa_id or f"conv-{uuid4().hex[:20]}",
        permissoes=[Permissao.DOCUMENTOS_LER, Permissao.FINANCEIRO_LER],
        data_referencia=hoje or timezone.localdate(),
        memoria=memoria,
    )


def linha_de_log(resposta, *, usuaria_id: int, modo: str) -> dict[str, Any]:
    """Só campos permitidos. Nunca a pergunta nem o texto da resposta."""
    return {
        "correlation_id": resposta.correlation_id,
        "usuaria_id": usuaria_id,
        "estado": resposta.estado,
        "motivo": str(resposta.motivo) if resposta.motivo else None,
        "modo": modo,
        "etapas": [
            {"papel": str(e.papel), "status": e.status, "codigo": e.codigo, "duracao_ms": e.duracao_ms}
            for e in resposta.etapas
        ],
    }


def responder(usuaria, pergunta: str, session=None) -> Resposta:
    """Executa o fluxo para a usuária da sessão e devolve a resposta pronta para a API.

    Com ``session``, lê e atualiza a memória conversacional da sessão (S6-02 / #100).
    """
    try:
        from finance_ai.agents.grafo import construir_grafo, executar_fluxo

        correlation_id = novo_correlation_id()
        agentes, research, ref = construir_agentes(usuaria, correlation_id)
        grafo = construir_grafo(agentes, prazos=_prazos())
    except IAIndisponivel:
        raise
    except ImportError as erro:
        raise IAIndisponivel("A camada de IA (finance_ai) não está instalada.") from erro
    except Exception as erro:  # noqa: BLE001 - configuração quebrada vira 503, sem detalhes
        logger.error("chat: falha ao montar os agentes (%s)", type(erro).__name__)
        raise IAIndisponivel("A camada de IA não está configurada.") from erro

    modo = "integrado" if research.modo == "integrado" else "fixtures"
    lembranca = memoria.carregar(session, usuaria) if session is not None else None
    contexto = construir_contexto(
        ref,
        correlation_id=correlation_id,
        conversa_id=lembranca.conversa_id if lembranca else None,
        memoria=lembranca.itens if lembranca else (),
    )

    def registrar(resposta) -> None:
        logger.info("%s", json.dumps(linha_de_log(resposta, usuaria_id=usuaria.pk, modo=modo),
                                      ensure_ascii=False, sort_keys=True))

    resposta = executar_fluxo(grafo, contexto, pergunta, registrar=registrar)
    dados = resposta.model_dump(mode="json")
    dados["modo"] = modo
    dados["conversa_id"] = contexto.conversa_id
    if session is not None:
        memoria.registrar_turno(session, usuaria, pergunta, dados)
    return Resposta(dados=dados, correlation_id=resposta.correlation_id)
