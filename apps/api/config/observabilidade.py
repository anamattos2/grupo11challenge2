"""Rastreio por requisição e logs sanitizados (S6-03 / #101).

- **ID de correlação:** cada requisição HTTP recebe um ``req-<20 hex>`` gerado no
  servidor (o cabeçalho ``X-Correlation-ID`` enviado pelo cliente é ignorado). O
  mesmo ID volta no cabeçalho da resposta, entra no ``ContextoAutorizado`` dos
  agentes, acompanha as ferramentas financeiras (inclusive nas threads dos
  agentes) e aparece em toda linha de log como ``[req-...]``.
- **Sanitização:** todo registro que passa pelos handlers configurados em
  ``settings.LOGGING`` tem senhas, tokens, cookies, CPF, números de cartão,
  imagens em base64, bytes e blocos longos de conteúdo trocados por marcadores.
  Mensagens muito longas são cortadas.
- **Tracebacks sem mensagem:** o traceback registrado mantém arquivos, linhas e
  tipos das exceções, mas nunca o texto delas, que pode trazer dados da usuária
  (ex.: ``Failing row contains (...)`` do PostgreSQL). Dos erros de banco ficam
  só o SQLSTATE e o nome da restrição/tabela.
- **Falhas fora do Django Ninja:** ``SessaoSeguraMiddleware`` trata falhas ao
  salvar a sessão (depois da rota) com a mesma resposta JSON segura da API.

A sanitização é uma segunda barreira: o código continua sem registrar pergunta,
resposta, valores, parâmetros de ferramentas nem conteúdo de comprovantes.
"""
from __future__ import annotations

from contextlib import contextmanager
import contextvars
import functools
import logging
import re
import traceback
from typing import Callable, Iterator, TypeVar
from uuid import uuid4

from django.contrib.sessions.middleware import SessionMiddleware
from django.db import InterfaceError, OperationalError
from django.http import JsonResponse

T = TypeVar("T")

CABECALHO = "X-Correlation-ID"
SEM_CORRELACAO = "-"
PADRAO_CORRELATION_ID = re.compile(r"^req-[0-9a-f]{20}$")
TAMANHO_MAXIMO = 4000
TAMANHO_MAXIMO_TRACEBACK = 16000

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
    # Detalhes do PostgreSQL trazem a linha inteira ou o valor da chave (ex.: descrição,
    # valor e CPF sem pontuação): some a linha toda.
    (re.compile(r"(?im)^(\s*DETAIL:).*$"), rf"\1 {REMOVIDO}"),
    (re.compile(r"(?i)(Failing row contains|Key \([^)\n]*\)=)\s*\(.*"), rf"\1 {REMOVIDO}"),
    (re.compile(r"\b\d{3}\.\d{3}\.\d{3}-\d{2}\b"), "[cpf removido]"),
    (re.compile(r"\b(?:\d[ -]?){12,18}\d\b"), "[numero removido]"),
)


def sanitizar(texto: str, *, manter_final: bool = False) -> str:
    """Troca dados sensíveis por marcadores e corta textos longos demais.

    Com ``manter_final`` (tracebacks), o limite é maior e o corte guarda o fim do
    texto, onde estão a chamada que falhou e o tipo da exceção.
    """
    for padrao, troca in _SUBSTITUICOES:
        texto = padrao.sub(troca, texto)
    if manter_final and len(texto) > TAMANHO_MAXIMO_TRACEBACK:
        texto = "[cortado] " + texto[-TAMANHO_MAXIMO_TRACEBACK:]
    elif not manter_final and len(texto) > TAMANHO_MAXIMO:
        texto = texto[:TAMANHO_MAXIMO] + " [cortado]"
    return texto


MENSAGEM_OMITIDA = "[mensagem omitida]"
_CAUSA = "\nThe above exception was the direct cause of the following exception:\n\n"
_CONTEXTO = "\nDuring handling of the above exception, another exception occurred:\n\n"


def _detalhes_do_banco(erro: BaseException) -> str:
    """SQLSTATE e nomes de restrição/tabela (esquema, nunca dados) de um erro do driver."""
    for candidato in (erro, erro.__cause__):
        diagnostico = getattr(candidato, "diag", None)
        if diagnostico is None:
            continue
        campos = (("sqlstate", "sqlstate"), ("restricao", "constraint_name"), ("tabela", "table_name"))
        partes = [f"{rotulo}={valor}" for rotulo, atributo in campos
                  if (valor := getattr(diagnostico, atributo, None))]
        return f" ({' '.join(partes)})" if partes else ""
    return ""


def formatar_traceback_seguro(erro: BaseException) -> str:
    """Traceback com arquivos, linhas e tipos, mas sem o texto das exceções.

    A mensagem de uma exceção é conteúdo arbitrário (valores, SQL, linhas do banco),
    então é trocada por ``[mensagem omitida]``. A cadeia ``__cause__``/``__context__``
    é mantida, na mesma ordem do traceback padrão do Python.
    """
    cadeia: list[tuple[BaseException, str]] = []
    vistos: set[int] = set()
    atual: BaseException | None = erro
    ligacao = ""
    while atual is not None and id(atual) not in vistos:
        vistos.add(id(atual))
        cadeia.append((atual, ligacao))
        if atual.__cause__ is not None:
            atual, ligacao = atual.__cause__, _CAUSA
        elif atual.__context__ is not None and not atual.__suppress_context__:
            atual, ligacao = atual.__context__, _CONTEXTO
        else:
            atual = None

    partes: list[str] = []
    for excecao, ligacao in reversed(cadeia):
        if excecao.__traceback__ is not None:
            partes.append("Traceback (most recent call last):\n")
            partes.extend(traceback.format_tb(excecao.__traceback__))
        tipo = type(excecao)
        nome = tipo.__qualname__ if tipo.__module__ in ("builtins", "__main__") else (
            f"{tipo.__module__}.{tipo.__qualname__}")
        partes.append(f"{nome}: {MENSAGEM_OMITIDA}{_detalhes_do_banco(excecao)}\n")
        if ligacao:
            partes.append(ligacao)
    return "".join(partes).rstrip("\n")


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
            erro = record.exc_info[1]
            texto = (formatar_traceback_seguro(erro) if erro is not None
                     else logging.Formatter().formatException(record.exc_info))
            record.exc_text = sanitizar(texto, manter_final=True)
            record.exc_info = None
        elif record.exc_text:
            record.exc_text = sanitizar(record.exc_text, manter_final=True)
        if record.stack_info:
            record.stack_info = sanitizar(record.stack_info)
        return True


# --------------------------------------------------------------------------
# Falhas fora do Django Ninja
# --------------------------------------------------------------------------

_logger_api = logging.getLogger("api")

DETALHE_BANCO_INDISPONIVEL = "O serviço está temporariamente indisponível. Tente de novo em instantes."
DETALHE_ERRO_INTERNO = ("Não foi possível concluir a operação. Se o problema continuar, "
                        "informe o código de rastreio ao suporte.")


def resposta_de_erro(erro: BaseException, correlation_id: str) -> tuple[int, dict[str, str]]:
    """Status e corpo seguros para uma exceção não tratada (mesmo formato da API)."""
    if isinstance(erro, (OperationalError, InterfaceError)):
        return 503, {"codigo": "banco_indisponivel", "detail": DETALHE_BANCO_INDISPONIVEL,
                     "correlation_id": correlation_id}
    return 500, {"codigo": "erro_interno", "detail": DETALHE_ERRO_INTERNO, "correlation_id": correlation_id}


class SessaoSeguraMiddleware(SessionMiddleware):
    """``SessionMiddleware`` que não devolve HTML nem detalhes internos se salvar a sessão falhar.

    A sessão é salva depois da rota, fora dos handlers de erro do Django Ninja: sem
    isto, um banco fora do ar nesse ponto vira o 500 em HTML do Django (com a
    mensagem interna quando ``DEBUG=True``) e um traceback sem sanitização no log
    ``django.request``.
    """

    def process_response(self, request, response):
        try:
            return super().process_response(request, response)
        except Exception as erro:  # noqa: BLE001 - qualquer falha aqui vira resposta segura
            correlation_id = getattr(request, "correlation_id", None) or correlation_id_atual()
            status, corpo = resposta_de_erro(erro, correlation_id)
            _logger_api.error("falha ao salvar a sessao metodo=%s rota=%s erro=%s",
                              request.method, request.path, type(erro).__name__, exc_info=erro)
            return JsonResponse(corpo, status=status)
