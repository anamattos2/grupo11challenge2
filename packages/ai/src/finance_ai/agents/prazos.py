"""Prazos do orquestrador: tempo por agente e tempo total (S4-06 / #80).

``executar_com_prazo`` roda o agente numa thread auxiliar e para de esperar
quando o prazo vence. A thread não é interrompida (Python não permite): ela
termina sozinha e o resultado tardio é descartado. Por isso os agentes só
podem ter efeitos que não importam se ficarem pela metade, e hoje todos são de
leitura (ver ``docs/arquitetura/agentes/orquestrador.md``).
"""

from __future__ import annotations

from dataclasses import dataclass
import contextvars
import threading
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
            if valor is not None and valor <= 0:
                raise ValueError(f"prazo '{nome}' deve ser positivo ou None")


PRAZOS_PADRAO = PrazosFluxo()


def executar_com_prazo(chamada: Callable[[], R], prazo_s: float | None) -> R:
    """Executa ``chamada`` e levanta ``TimeoutError`` se passar de ``prazo_s``.

    Exceções da chamada sobem iguais. Sem prazo, roda na própria thread.
    """
    if prazo_s is None:
        return chamada()
    contexto = contextvars.copy_context()
    caixa: dict[str, object] = {}
    pronto = threading.Event()

    def trabalhar() -> None:
        try:
            caixa["valor"] = contexto.run(chamada)
        except BaseException as erro:  # noqa: BLE001 - repassada ao chamador
            caixa["erro"] = erro
        finally:
            pronto.set()

    threading.Thread(target=trabalhar, name="agente-com-prazo", daemon=True).start()
    if not pronto.wait(prazo_s):
        raise TimeoutError(f"o agente passou de {prazo_s:g}s")
    if "erro" in caixa:
        raise caixa["erro"]  # type: ignore[misc]
    return caixa["valor"]  # type: ignore[return-value]
