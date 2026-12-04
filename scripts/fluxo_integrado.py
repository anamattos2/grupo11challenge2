"""Roda o fluxo dos quatro agentes com o índice Chroma real e mede cada etapa (S6-01 / #99).

Sem Django: os dados financeiros são os da fixture (fictícios). O que muda em
relação aos testes é a busca de documentos, que usa o Chroma e o modelo de
embeddings de verdade. Com ``--ollama MODELO``, o planejamento e a redação
usam o LLM local.

    python scripts/fluxo_integrado.py --db .runtime/chroma --colecao NOME \\
        "Como montar uma reserva de emergência?" "Quanto gastei com despesas essenciais em outubro?"
"""
import argparse
from datetime import date
import json
from pathlib import Path
import time
import uuid

from finance_ai.agents.analysis import AnalysisAgent, RedatorLLM
from finance_ai.agents.communication import CommunicationAgent
from finance_ai.agents.contratos import ContextoAutorizado, Permissao
from finance_ai.agents.ferramentas import RetrieverChroma, criar_ferramentas, titulos_do_catalogo
from finance_ai.agents.fixtures import ConsultaFinanceiraFixture
from finance_ai.agents.grafo import Agentes, construir_grafo, executar_fluxo
from finance_ai.agents.planejador import PlanejadorLLM, modelo_ollama
from finance_ai.agents.prazos import PrazosFluxo
from finance_ai.agents.research import ResearchAgent
from finance_ai.agents.validation import ValidationAgent


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("perguntas", nargs="+")
    parser.add_argument("--db", type=Path, required=True)
    parser.add_argument("--colecao", required=True)
    parser.add_argument("--catalogo", type=Path, default=Path("knowledge/catalogo.json"))
    parser.add_argument("--ollama", metavar="MODELO", help="usa o LLM local (padrão: só regras)")
    parser.add_argument("--data", type=date.fromisoformat, default=date(2026, 11, 18))
    parser.add_argument("--prazo", type=float, default=300.0, help="prazo por agente e total, em segundos")
    args = parser.parse_args()

    retriever = RetrieverChroma(db_path=args.db, colecao=args.colecao, titulos=titulos_do_catalogo(args.catalogo))
    fonte = ConsultaFinanceiraFixture()
    modelo = modelo_ollama(args.ollama) if args.ollama else None
    planejador = PlanejadorLLM(modelo, criar_ferramentas(retriever, fonte)) if modelo else None
    agentes = Agentes(
        research=ResearchAgent(retriever, fonte, planejador),
        analysis=AnalysisAgent(RedatorLLM(modelo) if modelo else None),
        validation=ValidationAgent(),
        communication=CommunicationAgent((lambda p: str(modelo.invoke(p).content)) if modelo else None),
    )
    grafo = construir_grafo(agentes, prazos=PrazosFluxo(args.prazo, args.prazo, args.prazo, args.prazo, args.prazo))

    for pergunta in args.perguntas:
        contexto = ContextoAutorizado(
            correlation_id=f"demo-{uuid.uuid4().hex[:12]}", usuaria_ref="usuaria-ficticia-a",
            conversa_id="conv-demo", permissoes=[Permissao.DOCUMENTOS_LER, Permissao.FINANCEIRO_LER],
            data_referencia=args.data)
        inicio = time.perf_counter()
        resposta = executar_fluxo(grafo, contexto, pergunta)
        total_ms = round((time.perf_counter() - inicio) * 1000)
        print(json.dumps({
            "pergunta": pergunta, "estado": resposta.estado, "modo_research": agentes.research.modo,
            "total_ms": total_ms, "motivo": resposta.motivo,
            "etapas": [{"papel": str(e.papel), "status": e.status, "duracao_ms": e.duracao_ms}
                       for e in resposta.etapas],
            "texto": resposta.texto, "fontes": [f.rotulo for f in resposta.fontes],
        }, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
