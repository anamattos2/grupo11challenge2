"""Memória conversacional limitada e isolada do chat (S6-02 / #100).

A memória fica na sessão do Django (``request.session``), que já é exclusiva de
uma usuária autenticada:

- **Isolamento:** a sessão é de um navegador e de uma usuária. Além disso, a
  memória guarda o ``pk`` da dona e é descartada se outra usuária a ler.
- **Limites:** no máximo ``CHAT_MEMORIA_ITENS`` itens (padrão e teto: 5), cada
  um com até ``CHAT_MEMORIA_CARACTERES`` caracteres (padrão e teto: 500), os
  mesmos limites do campo ``ContextoAutorizado.memoria`` dos agentes.
- **Expiração:** sem perguntas por ``CHAT_MEMORIA_INATIVIDADE`` minutos (padrão
  30), a memória deixa de ser usada. Ela é descartada da sessão no próximo
  acesso ao chat, ou pelo comando ``limpar_sessoes``, o que vier primeiro. O
  logout apaga a sessão na hora. Sessões vencidas (``SESSION_COOKIE_AGE``, 8
  horas) continuam em ``django_session`` até o ``limpar_sessoes`` rodar, por
  isso ele deve ser agendado (ver ``contracts/chat.md``).
- **O que entra:** pergunta e texto da resposta de turnos ``respondida``,
  ``abstencao`` e ``pedido_complemento``. Turnos com ``falha`` não entram.
  Nada da memória vai para os logs.

Duas perguntas simultâneas na mesma sessão podem gravar fora de ordem; a última
gravação vence. A tela deve esperar a resposta antes de enviar outra pergunta.
"""
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any, Optional
from uuid import uuid4

from django.conf import settings
from django.utils import timezone

CHAVE_SESSAO = "chat_memoria"
TETO_ITENS = 5
TETO_CARACTERES = 500
ESTADOS_MEMORIZADOS = frozenset({"respondida", "abstencao", "pedido_complemento"})


@dataclass(frozen=True)
class Memoria:
    conversa_id: str
    itens: tuple[str, ...]


def limite_itens() -> int:
    return max(0, min(int(settings.CHAT_MEMORIA_ITENS), TETO_ITENS))


def limite_caracteres() -> int:
    return max(1, min(int(settings.CHAT_MEMORIA_CARACTERES), TETO_CARACTERES))


def inatividade() -> timedelta:
    return timedelta(minutes=float(settings.CHAT_MEMORIA_INATIVIDADE))


def novo_conversa_id() -> str:
    return f"conv-{uuid4().hex[:20]}"


def _vazia(usuaria, agora: datetime) -> dict[str, Any]:
    return {
        "usuaria_id": usuaria.pk,
        "conversa_id": novo_conversa_id(),
        "atualizada_em": agora.isoformat(),
        "itens": [],
    }


def vencida(dados: Any, agora: datetime) -> bool:
    """Memória malformada ou sem pergunta há mais que ``CHAT_MEMORIA_INATIVIDADE``."""
    if not isinstance(dados, dict):
        return True
    if not isinstance(dados.get("conversa_id"), str) or not isinstance(dados.get("itens"), list):
        return True
    try:
        atualizada_em = datetime.fromisoformat(dados["atualizada_em"])
    except (KeyError, TypeError, ValueError):
        return True
    return agora - atualizada_em > inatividade()


def _valida(dados: Any, usuaria, agora: datetime) -> bool:
    """Só aceita memória bem formada, da mesma usuária e dentro do prazo."""
    return isinstance(dados, dict) and dados.get("usuaria_id") == usuaria.pk and not vencida(dados, agora)


def _estado(session, usuaria, agora: datetime) -> dict[str, Any]:
    dados = session.get(CHAVE_SESSAO)
    if not _valida(dados, usuaria, agora):
        dados = _vazia(usuaria, agora)
        session[CHAVE_SESSAO] = dados
    return dados


def carregar(session, usuaria, agora: Optional[datetime] = None) -> Memoria:
    """Memória que vai no ``ContextoAutorizado`` desta pergunta."""
    dados = _estado(session, usuaria, agora or timezone.now())
    itens = [str(item)[: limite_caracteres()] for item in dados["itens"]]
    quantidade = limite_itens()
    return Memoria(dados["conversa_id"], tuple(itens[-quantidade:] if quantidade else ()))


def resumir_turno(pergunta: str, texto_resposta: str) -> str:
    """Um item da memória: pergunta e resposta, cortados no limite de caracteres."""
    item = f"Pergunta: {' '.join(pergunta.split())} | Resposta: {' '.join(texto_resposta.split())}"
    limite = limite_caracteres()
    return item if len(item) <= limite else item[: limite - 1] + "…"


def registrar_turno(session, usuaria, pergunta: str, resposta: dict[str, Any],
                    agora: Optional[datetime] = None) -> None:
    """Guarda o turno, se o estado permitir, mantendo só os últimos itens."""
    agora = agora or timezone.now()
    dados = _estado(session, usuaria, agora)
    if resposta.get("estado") in ESTADOS_MEMORIZADOS and limite_itens():
        dados["itens"] = [*dados["itens"], resumir_turno(pergunta, resposta.get("texto", ""))][-limite_itens():]
    dados["atualizada_em"] = agora.isoformat()
    session[CHAVE_SESSAO] = dados
    session.modified = True


def nova_conversa(session, usuaria, agora: Optional[datetime] = None) -> str:
    """Apaga a memória da sessão e começa outra conversa."""
    dados = _vazia(usuaria, agora or timezone.now())
    session[CHAVE_SESSAO] = dados
    return dados["conversa_id"]
