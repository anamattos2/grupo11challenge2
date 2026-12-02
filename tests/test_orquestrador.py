"""Orquestrador: prazos, rastro com IDs e garantia de só leitura (S4-06 / #80).

Os agentes são falsos. Os que "travam" esperam um ``threading.Event`` em vez
de ``sleep``: o teste não depende de tempo real e libera a thread no fim.
"""
import json
import threading
import unittest
from unittest import mock

from finance_ai.agents import contratos as c
from finance_ai.agents import grafo
from finance_ai.agents.backend import FonteFinanceiraBackend
from finance_ai.agents.contratos import EntradaPesquisa
from finance_ai.agents.fixtures import RetrieverFixture
from finance_ai.agents.grafo import Agentes, construir_grafo, executar_fluxo
from finance_ai.agents.prazos import PRAZOS_PADRAO, PrazosFluxo, executar_com_prazo
from finance_ai.agents.research import ResearchAgent
from test_grafo_agentes import Roteiro, exemplo

CURTO = 0.05
"""Prazo curto dos testes de timeout, em segundos."""


class Trava:
    """Agente falso que só termina quando o teste libera (ou depois de um teto)."""

    def __init__(self, resposta=None):
        self.liberar = threading.Event()
        self.resposta = resposta
        self.chamadas = 0

    def __call__(self, entrada):
        self.chamadas += 1
        self.liberar.wait(5)
        return self.resposta


class PrazoTest(unittest.TestCase):
    def test_sem_prazo_roda_na_mesma_thread(self):
        self.assertEqual(executar_com_prazo(threading.get_ident, None), threading.get_ident())

    def test_dentro_do_prazo_devolve_o_valor_e_repassa_excecoes(self):
        self.assertEqual(executar_com_prazo(lambda: 7, 1), 7)
        with self.assertRaises(ZeroDivisionError):
            executar_com_prazo(lambda: 1 / 0, 1)

    def test_estourar_o_prazo_levanta_timeout_do_python(self):
        trava = Trava()
        self.addCleanup(trava.liberar.set)
        with self.assertRaises(TimeoutError):
            executar_com_prazo(lambda: trava(None), CURTO)

    def test_resultado_tardio_e_descartado_sem_derrubar_nada(self):
        trava = Trava(resposta="tarde")
        with self.assertRaises(TimeoutError):
            executar_com_prazo(lambda: trava(None), CURTO)
        trava.liberar.set()  # a thread abandonada termina sozinha

    def test_prazos_invalidos_sao_recusados(self):
        for invalido in (0, -1):
            with self.assertRaises(ValueError):
                PrazosFluxo(research=invalido)
        self.assertIsNone(PrazosFluxo(total=None).total)


class FluxoComPrazosTest(unittest.TestCase):
    def setUp(self):
        self.contexto = exemplo("ContextoAutorizado.requisicao_chat")
        self.pergunta = "Quanto gastei com despesas essenciais em outubro?"
        self.travas: list[Trava] = []

    def tearDown(self):
        for trava in self.travas:
            trava.liberar.set()

    def trava(self, resposta=None) -> Trava:
        trava = Trava(resposta)
        self.travas.append(trava)
        return trava

    def rodar(self, prazos=PRAZOS_PADRAO, **agentes):
        padrao = dict(
            research=Roteiro(exemplo("SaidaPesquisa.concluida")),
            analysis=Roteiro(exemplo("SaidaAnalise.analisada")),
            validation=Roteiro(exemplo("SaidaValidacao.aprovada")),
            communication=Roteiro(exemplo("SaidaComunicacao.paragrafos")),
        )
        self.agentes = Agentes(**{**padrao, **agentes})
        return executar_fluxo(construir_grafo(self.agentes, prazos=prazos), self.contexto, self.pergunta)

    # Prazo por agente -------------------------------------------------------

    def test_agente_que_trava_vira_tempo_esgotado_em_cada_etapa_que_bloqueia(self):
        casos = {
            "research": ("research", c.Papel.RESEARCH),
            "analysis": ("analysis", c.Papel.ANALYSIS),
            "validation": ("validation", c.Papel.VALIDATION),
        }
        for nome, (campo, papel) in casos.items():
            with self.subTest(etapa=nome):
                trava = self.trava()
                resposta = self.rodar(PrazosFluxo(**{campo: CURTO}), **{campo: trava})
                self.assertEqual((resposta.estado, resposta.motivo),
                                 ("falha", c.MotivoEncerramento.TEMPO_ESGOTADO))
                ultima = resposta.etapas[-1]
                self.assertEqual((ultima.papel, ultima.status, ultima.codigo), (papel, "erro", "tempo_esgotado"))
                self.assertEqual(trava.chamadas, 1)
                self.assertIn("Nenhum dado seu foi alterado.", resposta.texto)

    def test_communication_que_trava_cai_no_texto_literal_aprovado(self):
        resposta = self.rodar(PrazosFluxo(communication=CURTO), communication=self.trava())
        self.assertEqual((resposta.estado, resposta.redacao), ("respondida", "literal"))
        etapa = next(e for e in resposta.etapas if e.papel is c.Papel.COMMUNICATION)
        self.assertEqual((etapa.status, etapa.codigo), ("erro", "tempo_esgotado"))
        self.assertIn(exemplo("SaidaAnalise.analisada").afirmacoes[0].texto, resposta.texto)

    def test_o_fluxo_nao_espera_pela_thread_travada(self):
        trava = self.trava()
        resposta = self.rodar(PrazosFluxo(research=CURTO), research=trava)
        self.assertEqual(resposta.estado, "falha")
        self.assertFalse(trava.liberar.is_set(), "a resposta saiu com o agente ainda preso")

    # Prazo total ------------------------------------------------------------

    def relogio(self, avanco_por_agente):
        """Relógio falso: cada agente que roda avança o tempo, sem esperar de verdade."""
        agora = [1000.0]
        return agora, mock.patch.object(grafo.time, "monotonic", side_effect=lambda: agora[0])

    def gastar(self, agora, segundos, resposta):
        def agente(entrada):
            agora[0] += segundos
            return resposta
        return agente

    def test_prazo_total_esgotado_antes_da_analysis_nao_chama_os_agentes_seguintes(self):
        agora, relogio = self.relogio(0)
        analysis = Roteiro(exemplo("SaidaAnalise.analisada"))
        with relogio:
            resposta = self.rodar(
                PrazosFluxo(total=10.0),
                research=self.gastar(agora, 11.0, exemplo("SaidaPesquisa.concluida")),
                analysis=analysis,
            )
        self.assertEqual((resposta.estado, resposta.motivo), ("falha", c.MotivoEncerramento.TEMPO_ESGOTADO))
        self.assertEqual(analysis.entradas, [])
        ultima = resposta.etapas[-1]
        self.assertEqual((ultima.papel, ultima.codigo), (c.Papel.ANALYSIS, "tempo_total_esgotado"))

    def test_prazo_total_conta_as_revisoes_e_as_rodadas_de_calculo(self):
        agora, relogio = self.relogio(0)
        reprovada = exemplo("SaidaValidacao.reprovada")
        validation = Roteiro(reprovada)
        with relogio:
            resposta = self.rodar(
                PrazosFluxo(total=10.0),
                research=Roteiro(exemplo("SaidaPesquisa.concluida")),
                analysis=self.gastar(agora, 6.0, exemplo("SaidaAnalise.analisada")),
                validation=validation,
            )
        # A reprovação manda revisar; a 2ª Analysis gasta mais 6 s (12 s > 10 s) e a 2ª Validation
        # já não é chamada: a revisão conta no mesmo prazo total.
        self.assertEqual((resposta.estado, resposta.motivo), ("falha", c.MotivoEncerramento.TEMPO_ESGOTADO))
        self.assertEqual(len(validation.entradas), 1)
        self.assertEqual([e.papel.value for e in resposta.etapas],
                         ["research", "analysis", "validation", "analysis", "validation"])
        self.assertEqual(resposta.etapas[-1].codigo, "tempo_total_esgotado")

    def test_prazo_total_esgotado_antes_da_communication_responde_com_o_texto_aprovado(self):
        agora, relogio = self.relogio(0)
        communication = Roteiro(exemplo("SaidaComunicacao.paragrafos"))
        with relogio:
            resposta = self.rodar(
                PrazosFluxo(total=10.0),
                validation=self.gastar(agora, 11.0, exemplo("SaidaValidacao.aprovada")),
                communication=communication,
            )
        self.assertEqual((resposta.estado, resposta.redacao), ("respondida", "literal"))
        self.assertEqual(communication.entradas, [])
        etapa = next(e for e in resposta.etapas if e.papel is c.Papel.COMMUNICATION)
        self.assertEqual(etapa.codigo, "tempo_total_esgotado")

    def test_sem_prazo_total_o_fluxo_roda_normalmente(self):
        resposta = self.rodar(PrazosFluxo(total=None, research=None, analysis=None, validation=None,
                                          communication=None))
        self.assertEqual(resposta.estado, "respondida")

    # Todas as saídas de falha -----------------------------------------------

    def test_matriz_de_falhas_por_etapa(self):
        """4 etapas × (timeout, contrato inválido, exceção) → desfecho definido."""
        invalido = {"status": "analisada", "afirmacoes": []}
        esperado = {
            # etapa: (campo, motivo de timeout, de contrato inválido, de exceção)
            "research": ("research", c.MotivoEncerramento.TEMPO_ESGOTADO, c.MotivoEncerramento.CONTRATO_INVALIDO,
                         c.MotivoEncerramento.FALHA_PESQUISA),
            "analysis": ("analysis", c.MotivoEncerramento.TEMPO_ESGOTADO, c.MotivoEncerramento.CONTRATO_INVALIDO,
                         c.MotivoEncerramento.FALHA_ANALISE),
            "validation": ("validation", c.MotivoEncerramento.TEMPO_ESGOTADO, c.MotivoEncerramento.CONTRATO_INVALIDO,
                           c.MotivoEncerramento.FALHA_VALIDACAO),
        }
        for nome, (campo, m_tempo, m_contrato, m_excecao) in esperado.items():
            for causa, agente, motivo in (
                ("timeout", Roteiro(TimeoutError()), m_tempo),
                ("contrato", Roteiro(invalido), m_contrato),
                ("excecao", Roteiro(RuntimeError("segredo-do-modelo")), m_excecao),
            ):
                with self.subTest(etapa=nome, causa=causa):
                    resposta = self.rodar(**{campo: agente})
                    self.assertEqual((resposta.estado, resposta.motivo), ("falha", motivo))
                    self.assertNotIn("segredo-do-modelo", json.dumps(resposta.model_dump(mode="json")))
        for causa, agente in (("timeout", Roteiro(TimeoutError())), ("contrato", Roteiro(invalido)),
                              ("excecao", Roteiro(RuntimeError("x")))):
            with self.subTest(etapa="communication", causa=causa):
                resposta = self.rodar(communication=agente)
                self.assertEqual((resposta.estado, resposta.redacao), ("respondida", "literal"))

    def test_reprovacao_abstem_sem_alterar_nada_e_sem_chamar_communication(self):
        communication = Roteiro(exemplo("SaidaComunicacao.paragrafos"))
        resposta = self.rodar(validation=Roteiro(exemplo("SaidaValidacao.reprovada"),
                                                 exemplo("SaidaValidacao.reprovada")),
                              analysis=Roteiro(exemplo("SaidaAnalise.analisada"),
                                               exemplo("SaidaAnalise.analisada")),
                              communication=communication)
        self.assertEqual((resposta.estado, resposta.motivo),
                         ("abstencao", c.MotivoEncerramento.VALIDACAO_REPROVADA))
        self.assertEqual(communication.entradas, [])


class RastroTest(unittest.TestCase):
    def setUp(self):
        self.contexto = exemplo("ContextoAutorizado.requisicao_chat")

    def rodar(self, **agentes):
        padrao = dict(
            research=Roteiro(exemplo("SaidaPesquisa.concluida")),
            analysis=Roteiro(exemplo("SaidaAnalise.analisada")),
            validation=Roteiro(exemplo("SaidaValidacao.aprovada")),
            communication=Roteiro(exemplo("SaidaComunicacao.paragrafos")),
        )
        return executar_fluxo(construir_grafo(Agentes(**{**padrao, **agentes})), self.contexto, "pergunta")

    def test_cada_etapa_liga_o_que_consumiu_ao_que_produziu(self):
        pesquisa = exemplo("SaidaPesquisa.concluida")
        analise = exemplo("SaidaAnalise.analisada")
        validacao = exemplo("SaidaValidacao.aprovada")
        research, analysis, validation, communication = self.rodar().etapas
        ids_evidencias = tuple(e.id for e in pesquisa.evidencias)
        ids_afirmacoes = tuple(a.id for a in analise.afirmacoes)

        self.assertEqual((research.consumidos, research.produzidos), ((), ids_evidencias))
        self.assertEqual((analysis.consumidos, analysis.produzidos), (ids_evidencias, ids_afirmacoes))
        self.assertEqual((validation.consumidos, validation.produzidos, validation.decisao),
                         (ids_afirmacoes, validacao.afirmacoes_aprovadas, validacao.decisao))
        self.assertEqual(communication.consumidos, validacao.afirmacoes_aprovadas)
        self.assertEqual(set(communication.produzidos), set(validacao.afirmacoes_aprovadas))
        self.assertIsNone(research.decisao)

    def test_rodada_de_calculo_registra_o_pedido_na_research_e_na_analysis(self):
        from test_grafo_agentes import pesquisa_de_setembro

        resposta = self.rodar(
            research=Roteiro(exemplo("SaidaPesquisa.concluida"), pesquisa_de_setembro()),
            analysis=Roteiro(exemplo("SaidaAnalise.precisa_calculo"), exemplo("SaidaAnalise.analisada")),
        )
        primeira_analise, segunda_pesquisa = resposta.etapas[1], resposta.etapas[2]
        self.assertEqual(primeira_analise.produzidos, ("c1",))
        self.assertEqual(segunda_pesquisa.consumidos, ("c1",))
        self.assertEqual(segunda_pesquisa.produzidos, ("fin:resumo_transacoes:aaaaaaaaaaaa",))

    def test_falha_nao_inventa_ids_de_saida(self):
        resposta = self.rodar(analysis=Roteiro(RuntimeError("x")))
        analysis = resposta.etapas[-1]
        self.assertEqual(analysis.produzidos, ())
        self.assertTrue(analysis.consumidos)

    def test_rastro_so_tem_ids_e_nao_vaza_texto_nem_valores(self):
        resposta = self.rodar()
        bruto = json.dumps([e.model_dump(mode="json") for e in resposta.etapas])
        for etapa in resposta.etapas:
            for ref in etapa.consumidos + etapa.produzidos:
                self.assertRegex(ref, r"^(doc:[0-9a-f]+|fin:[a-z_]+:[0-9a-f]{12}|a\d+|c\d+)$")
        for afirmacao in exemplo("SaidaAnalise.analisada").afirmacoes:
            self.assertNotIn(afirmacao.texto, bruto)
        self.assertNotIn("1.850", bruto)

    def test_o_rastro_sobrevive_a_ida_e_volta_em_json(self):
        resposta = self.rodar()
        de_volta = c.RespostaFinal.model_validate_json(resposta.model_dump_json())
        self.assertEqual(de_volta.etapas, resposta.etapas)

    def test_ids_fora_do_formato_sao_recusados_no_rastro(self):
        for invalido in ("R$ 1.850,40", "Quanto gastei?", "fin:x:y"):
            with self.assertRaises(Exception):
                c.EtapaRastro(papel=c.Papel.RESEARCH, status="ok", duracao_ms=1, produzidos=(invalido,))

    def test_registrar_recebe_a_resposta_final_com_o_rastro(self):
        recebidas = []
        resposta = executar_fluxo(
            construir_grafo(Agentes(Roteiro(exemplo("SaidaPesquisa.concluida")),
                                    Roteiro(exemplo("SaidaAnalise.analisada")),
                                    Roteiro(exemplo("SaidaValidacao.aprovada")),
                                    Roteiro(exemplo("SaidaComunicacao.paragrafos")))),
            self.contexto, "pergunta", registrar=recebidas.append)
        self.assertEqual(recebidas, [resposta])
        self.assertEqual(len(recebidas[0].etapas), 4)

    def test_falha_ao_registrar_nao_muda_a_resposta(self):
        def quebrado(_resposta):
            raise OSError("disco cheio")

        resposta = executar_fluxo(
            construir_grafo(Agentes(Roteiro(exemplo("SaidaPesquisa.concluida")),
                                    Roteiro(exemplo("SaidaAnalise.analisada")),
                                    Roteiro(exemplo("SaidaValidacao.aprovada")),
                                    Roteiro(exemplo("SaidaComunicacao.paragrafos")))),
            self.contexto, "pergunta", registrar=quebrado)
        self.assertEqual(resposta.estado, "respondida")


class SomenteLeituraTest(unittest.TestCase):
    """O orquestrador não tem caminho de escrita: só ferramentas de leitura da lista fechada."""

    def test_lista_de_operacoes_e_ferramentas_e_fechada_e_so_de_leitura(self):
        self.assertEqual({o.value for o in c.OperacaoFinanceira},
                         {"resumo_transacoes", "listar_contas", "situacao_reserva"})
        self.assertEqual(set(c.ChamadaFerramenta.model_fields["ferramenta"].annotation.__args__),
                         {"documentos.buscar", "financeiro.consultar"})

    def test_pedido_de_calculo_com_operacao_de_escrita_e_recusado(self):
        for operacao in ("criar_despesa", "apagar_transacao", "atualizar_reserva", "sql"):
            with self.subTest(operacao=operacao):
                with self.assertRaises(Exception):
                    c.PedidoCalculo.model_validate(
                        {"id": "c1", "operacao": operacao, "motivo": "teste"})

    def test_identidade_e_sql_nos_parametros_sao_recusados(self):
        for extra in ({"usuaria_id": 2}, {"usuaria_ref": "outra"}, {"sql": "DROP TABLE x"}):
            with self.subTest(extra=extra):
                with self.assertRaises(Exception):
                    c.ParametrosFinanceiros.model_validate(extra)

    def test_analysis_pedindo_ferramenta_fora_da_lista_nao_chega_a_research(self):
        proibido = {"status": "precisa_calculo", "calculos": [
            {"id": "c1", "operacao": "criar_despesa", "motivo": "registrar gasto"}]}
        research = Roteiro(exemplo("SaidaPesquisa.concluida"))
        resposta = executar_fluxo(
            construir_grafo(Agentes(research, Roteiro(proibido), Roteiro(), Roteiro())),
            exemplo("ContextoAutorizado.requisicao_chat"), "pergunta")
        self.assertEqual((resposta.estado, resposta.motivo), ("falha", c.MotivoEncerramento.CONTRATO_INVALIDO))
        self.assertEqual(len(research.entradas), 1, "a Research só rodou a pesquisa inicial")

    def test_backend_so_recebe_ferramentas_de_leitura_e_a_usuaria_da_sessao(self):
        chamadas = []
        sessao = mock.Mock(is_authenticated=True)

        def executar_ferramenta(usuaria, nome, parametros):
            chamadas.append((usuaria, nome, dict(parametros)))
            raise RuntimeError("sem backend neste teste")

        fonte = FonteFinanceiraBackend(executar_ferramenta,
                                       resolver_usuaria=lambda ref: sessao if ref == "usuaria-ficticia-a" else None)
        research = ResearchAgent(RetrieverFixture(), fonte)
        contexto = exemplo("ContextoAutorizado.requisicao_chat").model_copy(update={"usuaria_ref": "usuaria-ficticia-a"})
        calculos = tuple(
            c.ChamadaFerramenta(ferramenta="financeiro.consultar", operacao=o, pedido_id=f"c{i}")
            for i, o in enumerate(c.OperacaoFinanceira, 1))
        research(EntradaPesquisa(contexto=contexto, pergunta="pergunta", chamadas_solicitadas=calculos))
        self.assertEqual(len(chamadas), 3)
        self.assertEqual({nome for _, nome, _ in chamadas},
                         {"totais_por_categoria", "saldos_contas", "consultar_reserva"})
        self.assertTrue(all(usuaria is sessao for usuaria, _, _ in chamadas))
        for _, _, parametros in chamadas:
            self.assertFalse({"usuaria_id", "usuaria", "sql"} & set(parametros))

    def test_usuaria_desconhecida_nunca_chega_ao_backend(self):
        chamadas = []
        fonte = FonteFinanceiraBackend(lambda *a: chamadas.append(a), resolver_usuaria=lambda ref: None)
        research = ResearchAgent(RetrieverFixture(), fonte)
        calculo = c.ChamadaFerramenta(ferramenta="financeiro.consultar", operacao="listar_contas", pedido_id="c1")
        saida = research(EntradaPesquisa(contexto=exemplo("ContextoAutorizado.requisicao_chat"),
                                         pergunta="pergunta", chamadas_solicitadas=(calculo,)))
        self.assertEqual(chamadas, [])
        self.assertNotEqual(saida.status, "concluida")


if __name__ == "__main__":
    unittest.main()
