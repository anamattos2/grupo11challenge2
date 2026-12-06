"""Executa três cenários da entrega S4-08 com fixtures locais."""
import json
from datetime import date

from finance_ai.agents.analysis import AnalysisAgent
from finance_ai.agents.communication import CommunicationAgent
from finance_ai.agents.contratos import ContextoAutorizado, Permissao
from finance_ai.agents.fixtures import ConsultaFinanceiraFixture, RetrieverFixture
from finance_ai.agents.grafo import Agentes, construir_grafo, executar_fluxo
from finance_ai.agents.research import ResearchAgent
from finance_ai.agents.validation import ValidationAgent


def main() -> int:
    cenarios = (
        ("pergunta-mista",
         "Quanto gastei com despesas essenciais em outubro e por que devo ter uma reserva de emergência?",
         ConsultaFinanceiraFixture(), "respondida"),
        ("sem-evidencias", "Qual a capital da Mongólia?",
         ConsultaFinanceiraFixture(), "abstencao"),
        ("fonte-indisponivel", "Quanto gastei com despesas essenciais em outubro?",
         ConsultaFinanceiraFixture(falhar_com="indisponivel"), "falha"),
    )
    registros = []
    for nome, pergunta, fonte, esperado in cenarios:
        agentes = Agentes(
            research=ResearchAgent(RetrieverFixture(), fonte),
            analysis=AnalysisAgent().executar,
            validation=ValidationAgent(),
            communication=CommunicationAgent(),
        )
        contexto = ContextoAutorizado(
            correlation_id=f"demo-s4-08-{nome}",
            usuaria_ref="usuaria-ficticia-a",
            conversa_id="conv-demo-s4-08",
            permissoes=[Permissao.DOCUMENTOS_LER, Permissao.FINANCEIRO_LER],
            data_referencia=date(2026, 11, 18),
        )
        resposta = executar_fluxo(construir_grafo(agentes), contexto, pergunta)
        registros.append({
            "cenario": nome,
            "pergunta": pergunta,
            "estado_esperado": esperado,
            "resposta": resposta.model_dump(mode="json"),
        })

    print(json.dumps(registros, ensure_ascii=False, indent=2))
    return int(any(item["resposta"]["estado"] != item["estado_esperado"] for item in registros))


if __name__ == "__main__":
    raise SystemExit(main())
