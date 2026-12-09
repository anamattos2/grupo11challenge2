"""Prazos do orquestrador: tempo por agente e tempo total (S4-06 / #80).

``executar_com_prazo`` roda o agente numa thread auxiliar e para de esperar
quando o prazo vence. A thread não é interrompida (Python não permite): ela
termina sozinha e o resultado tardio é descartado. Por isso os agentes só
podem ter efeitos que não importam se ficarem pela metade, e hoje todos são de
leitura (ver ``docs/arquitetura/agentes/orquestrador.md``).

Como a thread abandonada continua viva, um provedor travado poderia acumular
threads a cada nova requisição. ``LimiteChamadas`` põe um teto no processo: a
chamada ocupa uma vaga ao começar e só a devolve quando a thread termina, mesmo
depois de o prazo vencer. Sem vaga livre, a chamada nem começa e levanta
``LimiteAtingido`` na hora, sem esperar e sem criar thread.
"""

from __future__ import annotations

from dataclasses import dataclass
import contextvars
import threading
import math
import time
from typing import Callable, TypeVar

R = TypeVar("R")


@dataclass(frozen=True)
class PrazosFluxo:
    """Prazos em segundos. ``None`` desliga o limite daquela etapa."""

    research: float | None = 20.0
    analysis: float | None = 45.0
    validation: float | None = 15.0
    communication: float | None = 45.0
    total: float | None = 120.0

    def __post_init__(self) -> None:
        for nome in ("research", "analysis", "validation", "communication", "total"):
            valor = getattr(self, nome)
            if valor is not None and (not math.isfinite(valor) or valor <= 0):
                raise ValueError(f"prazo '{nome}' deve ser positivo ou None")


PRAZOS_PADRAO = PrazosFluxo()


class LimiteAtingido(RuntimeError):
    """Todas as vagas estão ocupadas por chamadas ainda em andamento."""


class LimiteChamadas:
    """Teto de chamadas com prazo rodando ao mesmo tempo, incluindo as expiradas.

    A vaga é devolvida pela própria thread quando a chamada termina, e não
    quando o orquestrador desiste de esperar. Assim, chamadas presas num
    provedor travado continuam contando até terminarem de fato.
    """

    def __init__(self, maximo: int) -> None:
        if maximo < 1:
            raise ValueError("o limite de chamadas deve ser pelo menos 1")
        self.maximo = maximo
        self._trava = threading.Lock()
        self._ocupadas = 0

    @property
    def em_andamento(self) -> int:
        with self._trava:
            return self._ocupadas

    def ocupar(self) -> None:
        with self._trava:
            if self._ocupadas >= self.maximo:
                raise LimiteAtingido(f"{self.maximo} chamadas de agente já estão em andamento")
            self._ocupadas += 1

    def liberar(self) -> None:
        with self._trava:
            self._ocupadas = max(0, self._ocupadas - 1)


_PRAZO_ATUAL: contextvars.ContextVar[float | None] = contextvars.ContextVar("prazo_agente", default=None)
"""Instante (monotônico) em que o LLM da etapa atual precisa desistir."""

MARGEM_RESERVA_MAX_S = 2.0
FRACAO_MARGEM_RESERVA = 0.2


def margem_reserva(prazo_s: float) -> float:
    """Tempo guardado no fim da etapa para o plano ou a redação por regras.

    Sem margem, o corte do LLM coincidia com o fim da etapa: a reserva por regras
    (milissegundos) rodava depois do prazo e a resposta virava ``tempo_esgotado``.
    """
    return min(MARGEM_RESERVA_MAX_S, prazo_s * FRACAO_MARGEM_RESERVA)


def tempo_restante_ollama(limite_s: float) -> float:
    """Orçamento de uma chamada, limitado pelo prazo do LLM na etapa atual.

    Esse prazo é o fim da etapa menos ``margem_reserva``, para sobrar tempo às regras.
    """
    fim = _PRAZO_ATUAL.get()
    restante = limite_s if fim is None else min(limite_s, fim - time.monotonic())
    if restante <= 0:
        raise TimeoutError("Prazo da etapa esgotado antes da chamada ao Ollama.")
    return restante


LIMITE_PADRAO = LimiteChamadas(8)
"""Compartilhado pelo processo inteiro: o limite vale entre requisições."""


def executar_com_prazo(chamada: Callable[[], R], prazo_s: float | None,
                       limite: LimiteChamadas = LIMITE_PADRAO) -> R:
    """Executa ``chamada`` e levanta ``TimeoutError`` se passar de ``prazo_s``.

    Exceções da chamada sobem iguais. Sem prazo, roda na própria thread e não
    ocupa vaga. Com prazo, ocupa uma vaga de ``limite`` até a thread terminar;
    sem vaga, levanta ``LimiteAtingido`` antes de chamar o agente.
    """
    if prazo_s is None:
        return chamada()
    limite.ocupar()
    contexto = contextvars.copy_context()
    fim_llm = time.monotonic() + prazo_s - margem_reserva(prazo_s)
    anterior = contexto.get(_PRAZO_ATUAL)
    contexto.run(_PRAZO_ATUAL.set, min(fim_llm, anterior) if anterior is not None else fim_llm)
    caixa: dict[str, object] = {}
    pronto = threading.Event()

    def trabalhar() -> None:
        try:
            caixa["valor"] = contexto.run(chamada)
        except BaseException as erro:  # noqa: BLE001 - repassada ao chamador
            caixa["erro"] = erro
        finally:
            limite.liberar()
            pronto.set()

    try:
        threading.Thread(target=trabalhar, name="agente-com-prazo", daemon=True).start()
    except BaseException:
        limite.liberar()
        raise
    if not pronto.wait(prazo_s):
        raise TimeoutError(f"o agente passou de {prazo_s:g}s")
    if "erro" in caixa:
        raise caixa["erro"]  # type: ignore[misc]
    return caixa["valor"]  # type: ignore[return-value]
