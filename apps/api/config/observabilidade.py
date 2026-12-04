"""Rastreio por requisição e logs sanitizados (S6-03 / #101).

- **ID de correlação:** cada requisição HTTP recebe um ``req-<20 hex>`` gerado no
  servidor (o cabeçalho ``X-Correlation-ID`` enviado pelo cliente é ignorado). O
  mesmo ID volta no cabeçalho da resposta, entra no ``ContextoAutorizado`` dos
  agentes, acompanha as ferramentas financeiras (inclusive nas threads dos
  agentes) e aparece em toda linha de log como ``[req-...]``.
- **Sanitização:** todo registro que passa pelos handlers configurados em
  ``settings.LOGGING`` tem senhas, tokens, cookies, CPF, números de cartão,
  imagens em base64, bytes e blocos longos de conteúdo trocados por marcadores,
  inclusive no traceback. Mensagens muito longas são cortadas.

A sanitização é uma segunda barreira: o código continua sem registrar pergunta,
resposta, valores, parâmetros de ferramentas nem conteúdo de comprovantes.
"""
from __future__ import annotations

from contextlib import contextmanager
import contextvars
import functools
import logging
import re
from typing import Callable, Iterator, TypeVar
from uuid import uuid4

T = TypeVar("T")

CABECALHO = "X-Correlation-ID"
SEM_CORRELACAO = "-"
PADRAO_CORRELATION_ID = re.compile(r"^req-[0-9a-f]{20}$")
TAMANHO_MAXIMO = 4000

_correlation_id: contextvars.ContextVar[str] = contextvars.ContextVar("correlation_id", default=SEM_CORRELACAO)


def novo_correlation_id() -> str:
    return f"req-{uuid4().hex[:20]}"


def correlation_id_atual() -> str:
    """ID da requisição em andamento, ou ``"-"`` fora de uma requisição."""
    return _correlation_id.get()


@contextmanager
def usar_correlation_id(correlation_id: str) -> Iterator[str]:
    token = _correlation_id.set(correlation_id)
    try:
        yield correlation_id
    finally:
        _correlation_id.reset(token)


def com_correlation_id(funcao: Callable[..., T], correlation_id: str) -> Callable[..., T]:
    """Fixa o ID ao chamar ``funcao``, mesmo numa thread auxiliar dos agentes."""
    @functools.wraps(funcao)
    def envolvida(*args, **kwargs):
        with usar_correlation_id(correlation_id):
            return funcao(*args, **kwargs)
    return envolvida


class CorrelacaoMiddleware:
    """Gera o ID de cada requisição e o devolve no cabeçalho ``X-Correlation-ID``."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        correlation_id = novo_correlation_id()
        request.correlation_id = correlation_id
        with usar_correlation_id(correlation_id):
            response = self.get_response(request)
        response[CABECALHO] = correlation_id
        return response


# --------------------------------------------------------------------------
# Sanitização
# --------------------------------------------------------------------------

REMOVIDO = "[removido]"

_CHAVES_SENSIVEIS = (
    r"senha\w*|password\w*|passwd|pwd|token\w*|csrf\w*|sessionid|session_key|secret\w*|api[_-]?key"
    r"|authorization|cookie|cpf|cartao\w*|card_?number|cvv|agencia|numero_?conta|conta_?bancaria"
)
_SUBSTITUICOES: tuple[tuple[re.Pattern[str], str], ...] = (
    # Imagens e bytes antes das chaves, para não sobrar conteúdo parcial.
    (re.compile(r"data:[\w.+-]+/[\w.+-]+;base64,[A-Za-z0-9+/=\s]+"), "[imagem removida]"),
    (re.compile(r"""b(['"])(?:\\x[0-9a-fA-F]{2}|\\.|(?!\1).){40,}?\1"""), "[bytes removidos]"),
    (re.compile(r"[A-Za-z0-9+/=_-]{200,}"), "[conteudo removido]"),
    (re.compile(r"(?i)\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+"), rf"\1 {REMOVIDO}"),
    # chave=valor, chave: valor, "chave": "valor", chave=valor&... (também DJANGO_SECRET_KEY=...)
    (re.compile(rf"""(?i)(["']?(?<![a-z0-9])(?:{_CHAVES_SENSIVEIS})\b["']?\s*[:=]\s*)"""
                r"""(?!(?:Bearer|Basic) \[removido\])("[^"]*"|'[^']*'|[^\s,;&}\]]+)"""),
     rf"\1{REMOVIDO}"),
    (re.compile(r"\b\d{3}\.\d{3}\.\d{3}-\d{2}\b"), "[cpf removido]"),
    (re.compile(r"\b(?:\d[ -]?){12,18}\d\b"), "[numero removido]"),
)


def sanitizar(texto: str) -> str:
    """Troca dados sensíveis por marcadores e corta textos longos demais."""
    for padrao, troca in _SUBSTITUICOES:
        texto = padrao.sub(troca, texto)
    if len(texto) > TAMANHO_MAXIMO:
        texto = texto[:TAMANHO_MAXIMO] + " [cortado]"
    return texto


class FiltroCorrelacao(logging.Filter):
    """Acrescenta ``correlation_id`` a todo registro (usado no formato do log)."""

    def filter(self, record: logging.LogRecord) -> bool:
        if not getattr(record, "correlation_id", None):
            record.correlation_id = correlation_id_atual()
        return True


class FiltroSanitizador(logging.Filter):
    """Sanitiza mensagem e traceback antes de qualquer handler escrever o registro."""

    def filter(self, record: logging.LogRecord) -> bool:
        try:
            mensagem = record.getMessage()
        except Exception:  # noqa: BLE001 - mensagem malformada não derruba o log
            mensagem = str(record.msg)
        record.msg, record.args = sanitizar(mensagem), None
        if record.exc_info:
            record.exc_text = sanitizar(logging.Formatter().formatException(record.exc_info))
            record.exc_info = None
        elif record.exc_text:
            record.exc_text = sanitizar(record.exc_text)
        if record.stack_info:
            record.stack_info = sanitizar(record.stack_info)
        return True
