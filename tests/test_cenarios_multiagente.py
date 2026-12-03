"""Cenários do fluxo multiagente com os quatro agentes reais (S4-07 / #81).

Research, Validation e Communication são os agentes de verdade, sobre as
fixtures sintéticas (``usuaria-ficticia-a`` e ``-b``); a Analysis é a real
no caminho normal e uma versão forjada nos cenários de erro, para provocar
reprovação e inconsistência de forma determinística. Nenhum dado real.

Os testes de ``test_grafo_agentes`` e ``test_orquestrador`` cobrem as regras
com agentes falsos; aqui o que se verifica é o comportamento ponta a ponta:

1. caminho normal: os quatro agentes rodam e a resposta traz fontes;
2. evidência ausente (sem resultado, sem permissão, fonte com falha, dado
   que só a usuária pode informar): nada é afirmado e os agentes seguintes
   nem são chamados;
3. reprovação: a análise reprovada nunca chega à Communication nem ao texto;
4. inconsistências entre etapas: viram falha, e a redação com número novo
   é descartada;
5. rastro: sintético, só com IDs, e identifica onde e por que falhou.
"""
from datetime import date
import json
import unittest

from finance_ai.agents import contratos as c
from finance_ai.agents.analysis import AnalysisAgent
from finance_ai.agents.communication import CommunicationAgent
from finance_ai.agents.fixtures import ConsultaFinanceiraFixture, RetrieverFixture
from finance_ai.agents.grafo import Agentes, construir_grafo, executar_fluxo
from finance_ai.agents.research import ResearchAgent
from finance_ai.agents.validation import ValidationAgent

HOJE = date(2026, 11, 18)
TODAS = (c.Permissao.DOCUMENTOS_LER, c.Permissao.FINANCEIRO_LER)
PERGUNTA_MISTA = "Quanto gastei com despesas essenciais em outubro e por que devo ter uma reserva de emergência?"
PERGUNTA_FINANCEIRA = "Quanto gastei com despesas essenciais em outubro?"
PAPEIS = ["research", "analysis", "validation", "communication"]


def contexto(usuaria="usuaria-ficticia-a", permissoes=TODAS):
    return c.ContextoAutorizado(correlation_id="cenario-s4-07", usuaria_ref=usuaria, conversa_id="conv-cenario",
                                permissoes=list(permissoes), data_referencia=HOJE)


class Espiao:
    """Envolve um agente e conta quantas vezes foi chamado."""

    def __init__(self, agente):
        self.agente = agente
        self.chamadas = 0

    def __call__(self, entrada):
        self.chamadas += 1
        return self.agente(entrada)


def afirmacao_forjada(texto, evidencia_id, natureza="dado_pessoal"):
    return c.SaidaAnalise(status="analisada", afirmacoes=[
        c.Afirmacao(id="a1", texto=texto, natureza=natureza, evidencias_ids=[evidencia_id])])


class CenariosTest(unittest.TestCase):
    def rodar(self, pergunta=PERGUNTA_FINANCEIRA, *, ctx=None, fonte=None, analysis=None, validation=None,
              communication=None):
        self.research = Espiao(ResearchAgent(RetrieverFixture(), fonte or ConsultaFinanceiraFixture()))
        self.analysis = Espiao(analysis or AnalysisAgent().executar)
        self.validation = Espiao(validation or ValidationAgent())
        self.communication = Espiao(communication or CommunicationAgent())
        agentes = Agentes(self.research, self.analysis, self.validation, self.communication)
        return executar_fluxo(construir_grafo(agentes), ctx or contexto(), pergunta)

    def chamadas(self):
        return tuple(a.chamadas for a in (self.research, self.analysis, self.validation, self.communication))

    def id_financeiro(self):
        pesquisa = ResearchAgent(RetrieverFixture(), ConsultaFinanceiraFixture())(
            c.EntradaPesquisa(contexto=contexto(), pergunta=PERGUNTA_FINANCEIRA))
        return next(e.id for e in pesquisa.evidencias if e.tipo == "financeira")

    # 1. Caminho normal -------------------------------------------------------

    def test_caminho_normal_demonstra_os_quatro_agentes_e_cita_as_fontes(self):
        resposta = self.rodar(PERGUNTA_MISTA)
        self.assertEqual((resposta.estado, resposta.redacao), ("respondida", "communication"))
        self.assertEqual([e.papel.value for e in resposta.etapas], PAPEIS)
        self.assertEqual(self.chamadas(), (1, 1, 1, 1))
        self.assertIn("1.850,40", resposta.texto)
        self.assertEqual({f.evidencia_id.split(":")[0] for f in resposta.fontes}, {"fin", "doc"})
        self.assertTrue(resposta.ligacoes)
        self.assertEqual(resposta.etapas[2].decisao in ("aprovada", "aprovada_com_alertas"), True)

    def test_pergunta_so_documental_responde_sem_dado_financeiro(self):
        resposta = self.rodar("Por que devo ter uma reserva de emergência?")
        self.assertEqual(resposta.estado, "respondida")
        self.assertEqual({f.evidencia_id.split(":")[0] for f in resposta.fontes}, {"doc"})
        self.assertNotIn("R$", resposta.texto)

    # 2. Evidência ausente ----------------------------------------------------

    def test_sem_resultado_na_busca_abstem_e_nao_chama_os_demais_agentes(self):
        resposta = self.rodar("Qual a capital da Mongólia?")
        self.assertEqual((resposta.estado, resposta.motivo), ("abstencao", c.MotivoEncerramento.SEM_EVIDENCIAS))
        self.assertEqual(self.chamadas(), (1, 0, 0, 0))
        self.assertEqual(resposta.fontes, ())

    def test_sem_permissao_abstem_e_nao_chama_os_demais_agentes(self):
        resposta = self.rodar(PERGUNTA_FINANCEIRA, ctx=contexto(permissoes=(c.Permissao.DOCUMENTOS_LER,)))
        self.assertEqual((resposta.estado, resposta.motivo), ("abstencao", c.MotivoEncerramento.SEM_PERMISSAO))
        self.assertEqual(self.chamadas(), (1, 0, 0, 0))

    def test_usuaria_desconhecida_nao_recebe_dados_de_ninguem(self):
        resposta = self.rodar(PERGUNTA_FINANCEIRA, ctx=contexto("usuaria-inexistente"))
        self.assertEqual(resposta.estado, "abstencao")
        self.assertEqual(resposta.fontes, ())
        self.assertNotIn("1.850", resposta.texto)
        self.assertEqual(self.chamadas(), (1, 0, 0, 0))

    def test_falha_da_fonte_financeira_nao_vira_nao_encontrei(self):
        resposta = self.rodar(PERGUNTA_FINANCEIRA, fonte=ConsultaFinanceiraFixture(falhar_com="indisponivel"))
        self.assertEqual((resposta.estado, resposta.motivo), ("falha", c.MotivoEncerramento.FALHA_PESQUISA))
        self.assertIn("Nenhum dado seu foi alterado", resposta.texto)
        self.assertEqual(self.chamadas(), (1, 0, 0, 0))

    def test_dado_que_so_a_usuaria_tem_vira_pedido_de_complemento(self):
        resposta = self.rodar("Quanto falta para minha reserva?", ctx=contexto("usuaria-ficticia-b"))
        self.assertEqual((resposta.estado, resposta.motivo),
                         ("pedido_complemento", c.MotivoEncerramento.DADOS_INSUFICIENTES))
        self.assertEqual(self.chamadas(), (1, 1, 0, 0))

    # 3. Reprovação -----------------------------------------------------------

    def test_valor_inventado_e_reprovado_e_nunca_chega_ao_texto(self):
        invento = afirmacao_forjada("Em outubro de 2026 você gastou R$ 9.999,00 com despesas essenciais.",
                                    self.id_financeiro())
        resposta = self.rodar(analysis=lambda entrada: invento)
        self.assertEqual((resposta.estado, resposta.motivo),
                         ("abstencao", c.MotivoEncerramento.VALIDACAO_REPROVADA))
        self.assertEqual(self.chamadas(), (1, 2, 2, 0), "uma revisão e nenhuma chamada à Communication")
        for trecho in ("9.999", "9999", "gastou"):
            self.assertNotIn(trecho, resposta.texto)
        self.assertEqual(resposta.fontes, ())
        self.assertEqual([e.decisao for e in resposta.etapas if e.papel is c.Papel.VALIDATION],
                         ["reprovada", "reprovada"])

    def test_valor_de_outro_campo_e_reprovado(self):
        """1.850,40 existe nas evidências, mas como despesa; atribuí-lo à receita é erro."""
        troca = afirmacao_forjada("Em outubro de 2026 você teve R$ 1.850,40 de receitas.", self.id_financeiro())
        resposta = self.rodar(analysis=lambda entrada: troca)
        self.assertEqual((resposta.estado, resposta.motivo),
                         ("abstencao", c.MotivoEncerramento.VALIDACAO_REPROVADA))
        self.assertEqual(self.communication.chamadas, 0)

    def test_reprovacao_na_primeira_rodada_e_corrigida_na_revisao(self):
        invento = afirmacao_forjada("Em outubro de 2026 você gastou R$ 9.999,00 com despesas essenciais.",
                                    self.id_financeiro())
        real = AnalysisAgent().executar
        chamadas = []

        def analysis(entrada):
            chamadas.append(entrada.feedback_validacao)
            return invento if len(chamadas) == 1 else real(entrada)

        resposta = self.rodar(analysis=analysis)
        self.assertEqual(resposta.estado, "respondida")
        self.assertTrue(chamadas[1], "a segunda rodada recebe o feedback da Validation")
        self.assertIn("1.850,40", resposta.texto)
        self.assertNotIn("9.999", resposta.texto)

    # 4. Inconsistências entre etapas ----------------------------------------

    def test_analysis_citando_evidencia_inexistente_vira_falha_antes_da_validation(self):
        fantasma = afirmacao_forjada("Você gastou R$ 1.850,40.", "fin:resumo_transacoes:ffffffffffff")
        resposta = self.rodar(analysis=lambda entrada: fantasma)
        self.assertEqual((resposta.estado, resposta.motivo), ("falha", c.MotivoEncerramento.CONTRATO_INVALIDO))
        self.assertEqual(self.chamadas(), (1, 1, 0, 0))

    def test_validation_aprovando_afirmacao_inexistente_vira_falha_antes_da_communication(self):
        def validation(entrada):
            return c.SaidaValidacao(decisao="aprovada", afirmacoes_aprovadas=["a99"], verificacoes=[])

        resposta = self.rodar(validation=validation)
        self.assertEqual((resposta.estado, resposta.motivo), ("falha", c.MotivoEncerramento.CONTRATO_INVALIDO))
        self.assertEqual(self.communication.chamadas, 0)

    def test_communication_com_numero_novo_e_descartada_e_o_texto_sai_literal(self):
        real = CommunicationAgent()

        def communication(entrada):
            saida = real(entrada)
            primeiro = saida.paragrafos[0]
            adulterado = primeiro.model_copy(update={"texto": primeiro.texto + " Isso é 73% da sua renda."})
            return saida.model_copy(update={"paragrafos": (adulterado, *saida.paragrafos[1:])})

        resposta = self.rodar(PERGUNTA_MISTA, communication=communication)
        self.assertEqual((resposta.estado, resposta.redacao), ("respondida", "literal"))
        self.assertNotIn("73%", resposta.texto)
        self.assertEqual(resposta.etapas[-1].codigo, "redacao_substituida")

    def test_excecao_em_cada_agente_vira_falha_sem_vazar_a_mensagem(self):
        def quebra(entrada):
            raise RuntimeError("segredo-interno-123")

        casos = {"analysis": c.MotivoEncerramento.FALHA_ANALISE,
                 "validation": c.MotivoEncerramento.FALHA_VALIDACAO}
        for papel, motivo in casos.items():
            with self.subTest(papel=papel):
                resposta = self.rodar(**{papel: quebra})
                self.assertEqual((resposta.estado, resposta.motivo), ("falha", motivo))
                self.assertNotIn("segredo-interno", resposta.model_dump_json())
        resposta = self.rodar(PERGUNTA_MISTA, communication=quebra)
        self.assertEqual((resposta.estado, resposta.redacao), ("respondida", "literal"))
        self.assertNotIn("segredo-interno", resposta.model_dump_json())

    # 5. Rastro ---------------------------------------------------------------

    def test_rastro_identifica_a_etapa_e_o_motivo_de_cada_desfecho(self):
        invento = afirmacao_forjada("Em outubro de 2026 você gastou R$ 9.999,00 com despesas essenciais.",
                                    self.id_financeiro())
        casos = [
            ("sem_evidencias", self.rodar("Qual a capital da Mongólia?"), ["research"], c.Papel.RESEARCH),
            ("falha_pesquisa", self.rodar(fonte=ConsultaFinanceiraFixture(falhar_com="x")), ["research"],
             c.Papel.RESEARCH),
            ("reprovada", self.rodar(analysis=lambda entrada: invento),
             ["research", "analysis", "validation", "analysis", "validation"], c.Papel.VALIDATION),
        ]
        for nome, resposta, papeis, ultimo in casos:
            with self.subTest(caso=nome):
                self.assertEqual([e.papel.value for e in resposta.etapas], papeis)
                self.assertIs(resposta.etapas[-1].papel, ultimo)
                self.assertIsNotNone(resposta.motivo)

    def test_rastro_so_tem_ids_e_nao_vaza_texto_nem_valores(self):
        for resposta in (self.rodar(PERGUNTA_MISTA), self.rodar("Qual a capital da Mongólia?")):
            bruto = json.dumps([e.model_dump(mode="json") for e in resposta.etapas], ensure_ascii=False)
            for etapa in resposta.etapas:
                for ref in etapa.consumidos + etapa.produzidos:
                    self.assertRegex(ref, r"^(doc:[0-9a-f]+|fin:[a-z_]+:[0-9a-f]{12}|a\d+|c\d+)$")
            for proibido in ("1.850", "1850", "Mongólia", "usuaria-ficticia"):
                self.assertNotIn(proibido, bruto)

    def test_todas_as_respostas_mantem_o_correlation_id_e_o_limite_sem_banco(self):
        for resposta in (self.rodar(PERGUNTA_MISTA), self.rodar("Qual a capital da Mongólia?"),
                         self.rodar(fonte=ConsultaFinanceiraFixture(falhar_com="x"))):
            self.assertEqual(resposta.correlation_id, "cenario-s4-07")
            self.assertTrue(any("sem conexão com bancos" in limite for limite in resposta.limites))
            self.assertEqual(c.RespostaFinal.model_validate_json(resposta.model_dump_json()), resposta)


if __name__ == "__main__":
    unittest.main()
