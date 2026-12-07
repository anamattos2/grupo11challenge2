"""Endpoint de chat (S6-01 / #99). Dados fictícios; sem Chroma nem Ollama."""
from datetime import date
from decimal import Decimal
import json
import logging
import threading
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import Client, SimpleTestCase, TestCase, TransactionTestCase, override_settings

from chat import servico
from financas.models import Categoria, TipoLancamento, Transacao

logging.getLogger("chat").setLevel(logging.WARNING)  # sem ruído; assertLogs liga o INFO

URL = "/api/chat/perguntas"
PERGUNTA = "Quanto gastei com despesas essenciais em outubro?"
HOJE = date(2026, 11, 18)


def perguntar(cliente, pergunta=PERGUNTA, **extras):
    return cliente.post(URL, {"pergunta": pergunta, **extras}, content_type="application/json")


class ChatBase(TestCase):
    def setUp(self):
        self.ana = get_user_model().objects.create_user("ana-ficticia", password="senha-ficticia-1")
        self.cliente = Client()
        self.cliente.force_login(self.ana)


class SegurancaTests(ChatBase):
    def test_sem_sessao_responde_401_e_nao_monta_os_agentes(self):
        with mock.patch.object(servico, "construir_agentes") as montar:
            resposta = perguntar(Client())
        self.assertEqual(resposta.status_code, 401)
        montar.assert_not_called()

    def test_post_sem_csrf_e_recusado(self):
        cliente = Client(enforce_csrf_checks=True)
        cliente.force_login(self.ana)
        with mock.patch.object(servico, "construir_agentes") as montar:
            resposta = perguntar(cliente)
        self.assertEqual(resposta.status_code, 403)
        montar.assert_not_called()

    def test_corpo_com_identidade_permissoes_ou_id_e_recusado(self):
        for extra in ({"usuaria_id": 99}, {"permissoes": ["financeiro:ler"]}, {"correlation_id": "req-12345678"},
                      {"usuaria_ref": "usuaria-2"}):
            with self.subTest(extra=extra), mock.patch.object(servico, "construir_agentes") as montar:
                resposta = perguntar(self.cliente, **extra)
                self.assertEqual(resposta.status_code, 422)
                montar.assert_not_called()

    def test_pergunta_vazia_ou_longa_demais_e_recusada(self):
        for pergunta in ("", "x" * 1001):
            with self.subTest(tamanho=len(pergunta)):
                self.assertEqual(perguntar(self.cliente, pergunta).status_code, 422)


class FixturesTests(ChatBase):
    def test_responde_com_fontes_e_cabecalho_de_correlacao(self):
        resposta = perguntar(self.cliente)
        self.assertEqual(resposta.status_code, 200, resposta.content)
        corpo = resposta.json()
        self.assertEqual((corpo["estado"], corpo["modo"]), ("respondida", "fixtures"))
        self.assertTrue(corpo["fontes"])
        self.assertTrue(corpo["ligacoes"])
        self.assertEqual(resposta["X-Correlation-ID"], corpo["correlation_id"])
        self.assertEqual([e["papel"] for e in corpo["etapas"]],
                         ["research", "analysis", "validation", "communication"])

    def test_cada_pergunta_tem_um_id_de_correlacao_novo(self):
        ids = {perguntar(self.cliente).json()["correlation_id"] for _ in range(3)}
        self.assertEqual(len(ids), 3)

    def test_pergunta_sem_base_abstem_sem_inventar(self):
        resposta = perguntar(self.cliente, "Qual a previsão do tempo para amanhã?")
        self.assertEqual(resposta.status_code, 200)
        self.assertIn(resposta.json()["estado"], ("abstencao", "falha", "pedido_complemento"))
        self.assertEqual(resposta.json()["fontes"], [])

    @override_settings(CHAT_MODO="fixtures", CHAT_OLLAMA_MODELO="modelo-ficticio")
    def test_fixtures_ignora_o_modelo_do_ollama(self):
        with mock.patch.object(servico, "_modelo_llm") as modelo, \
                mock.patch("finance_ai.agents.planejador.modelo_ollama") as ollama:
            resposta = perguntar(self.cliente)
        self.assertEqual(resposta.status_code, 200, resposta.content)
        self.assertEqual((resposta.json()["estado"], resposta.json()["modo"]), ("respondida", "fixtures"))
        modelo.assert_not_called()
        ollama.assert_not_called()

    @override_settings(CHAT_MODO="fixtures", CHAT_OLLAMA_MODELO="modelo-ficticio")
    def test_fixtures_monta_os_agentes_sem_llm(self):
        with mock.patch("finance_ai.agents.planejador.modelo_ollama") as ollama:
            _agentes, research, ref = servico.construir_agentes(self.ana)
        ollama.assert_not_called()
        self.assertEqual(ref, servico.USUARIA_DA_FIXTURE)
        from finance_ai.agents.planejador import PlanejadorPorRegras

        self.assertIsInstance(research.planejador, PlanejadorPorRegras)

    def test_gera_uma_linha_de_log_sem_pergunta_nem_texto(self):
        with self.assertLogs("chat", level="INFO") as capturado:
            corpo = perguntar(self.cliente).json()
        self.assertEqual(len(capturado.records), 1)
        linha = json.loads(capturado.records[0].getMessage())
        self.assertEqual(set(linha), {"correlation_id", "usuaria_id", "estado", "motivo", "modo", "etapas"})
        self.assertEqual((linha["correlation_id"], linha["usuaria_id"]), (corpo["correlation_id"], self.ana.pk))
        self.assertTrue(all(set(e) == {"papel", "status", "codigo", "duracao_ms"} for e in linha["etapas"]))
        bruto = capturado.output[0]
        self.assertNotIn("despesas essenciais", bruto)
        self.assertNotIn(corpo["texto"], bruto)


class IndisponibilidadeTests(ChatBase):
    def test_camada_de_ia_ausente_responde_503(self):
        with mock.patch.object(servico, "construir_agentes", side_effect=ImportError("finance_ai")):
            resposta = perguntar(self.cliente)
        self.assertEqual(resposta.status_code, 503)
        self.assertEqual(resposta.json()["codigo"], "ia_indisponivel")

    def test_configuracao_quebrada_responde_503_sem_detalhes_internos(self):
        with mock.patch.object(servico, "construir_agentes", side_effect=RuntimeError("caminho secreto /srv/x")):
            resposta = perguntar(self.cliente)
        self.assertEqual(resposta.status_code, 503)
        self.assertNotIn("secreto", resposta.content.decode())

    @override_settings(CHAT_MODO="integrado", CHAT_CHROMA_DB="", CHAT_CHROMA_COLECAO="", CHAT_OLLAMA_MODELO="")
    def test_modo_integrado_sem_chroma_nao_cai_em_fixtures(self):
        resposta = perguntar(self.cliente)
        self.assertEqual(resposta.status_code, 503)
        self.assertEqual(resposta.json()["codigo"], "ia_indisponivel")


class ConexaoTests(SimpleTestCase):
    def test_fecha_a_conexao_so_em_thread_auxiliar(self):
        chamadas = []
        funcao = servico.fechar_conexao_da_thread(lambda x: x * 2, threading.get_ident())
        with mock.patch.object(servico.connections, "close_all", side_effect=lambda: chamadas.append(1)):
            self.assertEqual(funcao(2), 4)
            self.assertEqual(chamadas, [], "na thread da requisição não fecha nada")
            resultado = []
            thread = threading.Thread(target=lambda: resultado.append(funcao(3)))
            thread.start()
            thread.join()
        self.assertEqual((resultado, chamadas), ([6], [1]))

    def test_fecha_a_conexao_mesmo_quando_a_ferramenta_falha(self):
        chamadas = []

        def quebra():
            raise ValueError("falha")

        funcao = servico.fechar_conexao_da_thread(quebra, thread_da_requisicao=-1)
        with mock.patch.object(servico.connections, "close_all", side_effect=lambda: chamadas.append(1)):
            with self.assertRaises(ValueError):
                funcao()
        self.assertEqual(chamadas, [1])


@override_settings(CHAT_MODO="integrado", CHAT_CHROMA_DB="ficticio",
                   CHAT_CHROMA_COLECAO="ficticia", CHAT_OLLAMA_MODELO="")
class IntegradoComBancoTests(TransactionTestCase):
    """Dados reais do banco, lidos em threads dos agentes (por isso TransactionTestCase).

    O índice de documentos é a fixture: só o lado financeiro é real, e por isso
    a resposta sai marcada com ``modo = fixtures``.
    """

    def setUp(self):
        from finance_ai.agents.fixtures import RetrieverFixture

        usuarias = get_user_model().objects
        self.ana = usuarias.create_user("ana-ficticia", password="senha-ficticia-1")
        self.bia = usuarias.create_user("bia-ficticia", password="senha-ficticia-2")
        for dona, valor in ((self.ana, "1234.56"), (self.bia, "7777.77")):
            categoria = Categoria.objects.create(usuaria=dona, nome="Moradia", tipo=TipoLancamento.DESPESA,
                                                 essencial=True)
            Transacao.objects.create(usuaria=dona, categoria=categoria, tipo=TipoLancamento.DESPESA,
                                     valor=Decimal(valor), data=date(2026, 10, 10))
        retriever = mock.patch.object(servico, "_retriever_integrado", return_value=RetrieverFixture())
        retriever.start()
        self.addCleanup(retriever.stop)
        relogio = mock.patch("django.utils.timezone.localdate", return_value=HOJE)
        relogio.start()
        self.addCleanup(relogio.stop)

    def cliente(self, usuaria):
        cliente = Client()
        cliente.force_login(usuaria)
        return cliente

    def test_a_resposta_usa_so_os_dados_da_usuaria_da_sessao(self):
        da_ana = perguntar(self.cliente(self.ana)).json()
        da_bia = perguntar(self.cliente(self.bia)).json()
        self.assertEqual(da_ana["estado"], "respondida", da_ana)
        self.assertIn("1.234,56", da_ana["texto"], da_ana)
        self.assertNotIn("7.777,77", da_ana["texto"])
        self.assertIn("7.777,77", da_bia["texto"])
        self.assertNotIn("1.234,56", da_bia["texto"])
        self.assertEqual(da_ana["modo"], "fixtures")

    def test_total_acima_de_12_digitos_chega_a_resposta(self):
        """Valores individuais têm até 12 dígitos, mas a soma da BE-06 vai até 18."""
        categoria = Categoria.objects.get(usuaria=self.ana)
        for _ in range(2):
            Transacao.objects.create(usuaria=self.ana, categoria=categoria, tipo=TipoLancamento.DESPESA,
                                     valor=Decimal("999999999999.99"), data=date(2026, 10, 11))
        corpo = perguntar(self.cliente(self.ana)).json()
        self.assertEqual(corpo["estado"], "respondida", corpo)
        # 1.234,56 + 2 × 999.999.999.999,99 = 2.000.000.001.234,54 (13 dígitos inteiros)
        self.assertIn("2.000.000.001.234,54", corpo["texto"], corpo)
        self.assertTrue(any(f["evidencia_id"].startswith("fin:") for f in corpo["fontes"]))

    def test_as_conexoes_das_threads_dos_agentes_sao_fechadas(self):
        cliente = self.cliente(self.ana)
        perguntar(cliente)  # aquece
        antes = self._conexoes_abertas()
        for _ in range(8):
            self.assertEqual(perguntar(cliente).status_code, 200)
        self.assertLessEqual(self._conexoes_abertas(), antes)

    @staticmethod
    def _conexoes_abertas() -> int:
        with connection.cursor() as cursor:
            cursor.execute("SELECT count(*) FROM pg_stat_activity WHERE datname = current_database()")
            return cursor.fetchone()[0]
