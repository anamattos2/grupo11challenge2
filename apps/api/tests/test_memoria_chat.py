"""Memória conversacional limitada e isolada (S6-02 / #100). Dados fictícios."""
from datetime import datetime, timedelta, timezone as tz
from io import StringIO
import json
import logging
from unittest import mock

from django.contrib.auth import get_user_model
from django.contrib.sessions.backends.db import SessionStore
from django.contrib.sessions.models import Session
from django.core.management import call_command
from django.test import Client, SimpleTestCase, TestCase, override_settings

from chat import memoria, servico

logging.getLogger("chat").setLevel(logging.WARNING)

URL = "/api/chat/perguntas"
NOVA = "/api/chat/conversas"
PERGUNTA = "Quanto gastei com despesas essenciais em outubro?"
INICIO = datetime(2026, 11, 18, 12, 0, tzinfo=tz.utc)


def perguntar(cliente, pergunta=PERGUNTA):
    return cliente.post(URL, {"pergunta": pergunta}, content_type="application/json")


class Relogio:
    """Controla ``timezone.now`` usado pela memória."""

    def __init__(self, caso):
        self.agora = INICIO
        patcher = mock.patch("chat.memoria.timezone.now", side_effect=lambda: self.agora)
        patcher.start()
        caso.addCleanup(patcher.stop)

    def avancar(self, **delta):
        self.agora += timedelta(**delta)


class MemoriaBase(TestCase):
    def setUp(self):
        Usuaria = get_user_model()
        self.ana = Usuaria.objects.create_user("ana-ficticia", password="senha-ficticia-1")
        self.bia = Usuaria.objects.create_user("bia-ficticia", password="senha-ficticia-2")
        self.cliente_ana = Client()
        self.cliente_ana.force_login(self.ana)
        self.cliente_bia = Client()
        self.cliente_bia.force_login(self.bia)
        self.relogio = Relogio(self)
        self.contextos = []
        original = servico.construir_contexto

        def capturar(*args, **kwargs):
            contexto = original(*args, **kwargs)
            self.contextos.append(contexto)
            return contexto

        patcher = mock.patch.object(servico, "construir_contexto", side_effect=capturar)
        patcher.start()
        self.addCleanup(patcher.stop)

    def memoria_enviada(self):
        """Memória que os agentes receberam na última pergunta."""
        return list(self.contextos[-1].memoria)


class ContinuidadeTests(MemoriaBase):
    def test_primeira_pergunta_comeca_sem_memoria(self):
        resposta = perguntar(self.cliente_ana)

        self.assertEqual(resposta.status_code, 200)
        self.assertEqual(self.memoria_enviada(), [])
        self.assertRegex(resposta.json()["conversa_id"], r"^conv-[0-9a-f]{20}$")

    def test_segunda_pergunta_recebe_o_turno_anterior(self):
        primeira = perguntar(self.cliente_ana).json()
        segunda = perguntar(self.cliente_ana, "E em setembro?").json()

        itens = self.memoria_enviada()
        self.assertEqual(len(itens), 1)
        self.assertIn(PERGUNTA, itens[0])
        self.assertIn(primeira["texto"][:40], itens[0])
        self.assertEqual(primeira["conversa_id"], segunda["conversa_id"])
        self.assertEqual(self.contextos[-1].conversa_id, primeira["conversa_id"])

    def test_turno_com_falha_nao_entra_na_memoria(self):
        perguntar(self.cliente_ana)
        with mock.patch("finance_ai.agents.grafo.construir_grafo", side_effect=lambda *a, **k: None):
            # Grafo inválido: executar_fluxo devolve estado "falha".
            falha = perguntar(self.cliente_ana, "pergunta que falha").json()
        self.assertEqual(falha["estado"], "falha")
        perguntar(self.cliente_ana, "E em setembro?")

        itens = self.memoria_enviada()
        self.assertEqual(len(itens), 1)
        self.assertNotIn("pergunta que falha", " ".join(itens))


class LimitesTests(MemoriaBase):
    def test_guarda_no_maximo_os_ultimos_cinco_turnos(self):
        for numero in range(7):
            perguntar(self.cliente_ana, f"Pergunta numero {numero} sobre reserva de emergência?")
        perguntar(self.cliente_ana, "Última pergunta?")

        itens = self.memoria_enviada()
        self.assertEqual(len(itens), 5)
        self.assertIn("numero 2", itens[0])
        self.assertIn("numero 6", itens[-1])

    def test_cada_item_tem_no_maximo_500_caracteres(self):
        perguntar(self.cliente_ana, "Como montar uma reserva? " + "detalhe " * 110)
        perguntar(self.cliente_ana, "E depois?")

        item = self.memoria_enviada()[0]
        self.assertLessEqual(len(item), 500)
        self.assertTrue(item.endswith("…"))

    @override_settings(CHAT_MEMORIA_ITENS=2, CHAT_MEMORIA_CARACTERES=80)
    def test_limites_configuraveis(self):
        for numero in range(4):
            perguntar(self.cliente_ana, f"Pergunta {numero}?")
        perguntar(self.cliente_ana, "Outra?")

        itens = self.memoria_enviada()
        self.assertEqual(len(itens), 2)
        self.assertTrue(all(len(item) <= 80 for item in itens))

    @override_settings(CHAT_MEMORIA_ITENS=50, CHAT_MEMORIA_CARACTERES=5000)
    def test_configuracao_nao_passa_do_teto_do_contrato(self):
        for numero in range(8):
            perguntar(self.cliente_ana, f"Pergunta {numero}? " + "x" * 600)
        perguntar(self.cliente_ana, "Outra?")

        itens = self.memoria_enviada()
        self.assertEqual(len(itens), 5)
        self.assertTrue(all(len(item) <= 500 for item in itens))

    @override_settings(CHAT_MEMORIA_ITENS=0)
    def test_limite_zero_desliga_a_memoria(self):
        perguntar(self.cliente_ana)
        perguntar(self.cliente_ana, "E em setembro?")

        self.assertEqual(self.memoria_enviada(), [])


class ExpiracaoTests(MemoriaBase):
    def test_conversa_continua_dentro_do_prazo_de_inatividade(self):
        primeira = perguntar(self.cliente_ana).json()
        self.relogio.avancar(minutes=29)
        segunda = perguntar(self.cliente_ana, "E em setembro?").json()

        self.assertEqual(len(self.memoria_enviada()), 1)
        self.assertEqual(primeira["conversa_id"], segunda["conversa_id"])

    def test_cada_pergunta_renova_o_prazo(self):
        perguntar(self.cliente_ana)
        self.relogio.avancar(minutes=20)
        perguntar(self.cliente_ana, "Segunda?")
        self.relogio.avancar(minutes=20)
        perguntar(self.cliente_ana, "Terceira?")

        self.assertEqual(len(self.memoria_enviada()), 2)

    def test_apos_inatividade_comeca_conversa_nova_e_vazia(self):
        primeira = perguntar(self.cliente_ana).json()
        self.relogio.avancar(minutes=31)
        segunda = perguntar(self.cliente_ana, "E em setembro?").json()

        self.assertEqual(self.memoria_enviada(), [])
        self.assertNotEqual(primeira["conversa_id"], segunda["conversa_id"])

    @override_settings(CHAT_MEMORIA_INATIVIDADE=5)
    def test_prazo_configuravel(self):
        perguntar(self.cliente_ana)
        self.relogio.avancar(minutes=6)
        perguntar(self.cliente_ana, "E em setembro?")

        self.assertEqual(self.memoria_enviada(), [])


class IsolamentoTests(MemoriaBase):
    def test_historico_de_uma_usuaria_nunca_aparece_para_outra(self):
        perguntar(self.cliente_ana, "Pergunta secreta da Ana sobre a reserva?")
        perguntar(self.cliente_bia, "Pergunta da Bia?")
        perguntar(self.cliente_bia, "Outra da Bia?")

        itens_bia = " ".join(self.memoria_enviada())
        self.assertNotIn("secreta da Ana", itens_bia)
        self.assertIn("Pergunta da Bia", itens_bia)

    def test_outra_usuaria_no_mesmo_navegador_nao_herda_a_memoria(self):
        navegador = Client()
        navegador.post("/api/auth/login", {"username": "ana-ficticia", "password": "senha-ficticia-1"},
                       content_type="application/json")
        perguntar(navegador, "Pergunta secreta da Ana?")
        navegador.post("/api/auth/login", {"username": "bia-ficticia", "password": "senha-ficticia-2"},
                       content_type="application/json")
        perguntar(navegador, "Pergunta da Bia?")

        self.assertEqual(self.memoria_enviada(), [])

    def test_memoria_de_outra_usuaria_na_sessao_e_descartada(self):
        perguntar(self.cliente_ana, "Pergunta secreta da Ana?")
        sessao = self.cliente_ana.session
        dados = sessao[memoria.CHAVE_SESSAO]
        dados["usuaria_id"] = self.bia.pk  # sessão adulterada ou reaproveitada
        sessao[memoria.CHAVE_SESSAO] = dados
        sessao.save()

        perguntar(self.cliente_ana, "Outra?")

        self.assertEqual(self.memoria_enviada(), [])

    def test_corpo_nao_aceita_memoria_nem_conversa(self):
        for extra in ({"memoria": ["injetada"]}, {"conversa_id": "conv-alheia-123"}):
            with self.subTest(extra=extra):
                resposta = self.cliente_ana.post(URL, {"pergunta": PERGUNTA, **extra},
                                                 content_type="application/json")
                self.assertEqual(resposta.status_code, 422)


class LimpezaTests(MemoriaBase):
    def test_nova_conversa_apaga_a_memoria_e_troca_o_id(self):
        primeira = perguntar(self.cliente_ana).json()
        nova = self.cliente_ana.post(NOVA)
        segunda = perguntar(self.cliente_ana, "E em setembro?").json()

        self.assertEqual(nova.status_code, 201)
        self.assertEqual(self.memoria_enviada(), [])
        self.assertEqual(segunda["conversa_id"], nova.json()["conversa_id"])
        self.assertNotEqual(primeira["conversa_id"], segunda["conversa_id"])

    def test_nova_conversa_exige_sessao_e_csrf(self):
        self.assertEqual(Client().post(NOVA).status_code, 401)
        cliente = Client(enforce_csrf_checks=True)
        cliente.force_login(self.ana)
        self.assertEqual(cliente.post(NOVA).status_code, 403)

    def test_logout_apaga_a_memoria(self):
        navegador = Client()
        navegador.post("/api/auth/login", {"username": "ana-ficticia", "password": "senha-ficticia-1"},
                       content_type="application/json")
        perguntar(navegador)
        chave = navegador.session.session_key
        self.assertIn(memoria.CHAVE_SESSAO, SessionStore(chave).load())

        navegador.post("/api/auth/logout")
        self.assertEqual(SessionStore(chave).load(), {})

        navegador.post("/api/auth/login", {"username": "ana-ficticia", "password": "senha-ficticia-1"},
                       content_type="application/json")
        perguntar(navegador, "E em setembro?")
        self.assertEqual(self.memoria_enviada(), [])

    def test_log_nao_traz_a_memoria(self):
        perguntar(self.cliente_ana, "Pergunta marcada XYZ123?")
        with self.assertLogs("chat", level="INFO") as logs:
            perguntar(self.cliente_ana, "Outra?")

        self.assertNotIn("XYZ123", "\n".join(logs.output))
        linha = json.loads(logs.records[-1].getMessage())
        self.assertNotIn("memoria", linha)


class ResumoDoTurnoTests(SimpleTestCase):
    def test_normaliza_espacos_e_corta_no_limite(self):
        item = memoria.resumir_turno("  Quanto\n gastei? ", "Você   gastou " + "muito " * 200)

        self.assertTrue(item.startswith("Pergunta: Quanto gastei? | Resposta: Você gastou muito"))
        self.assertEqual(len(item), 500)


class LimparSessoesTests(MemoriaBase):
    """Comando ``limpar_sessoes``: nada expirado fica guardado em ``django_session``."""

    def setUp(self):
        super().setUp()
        patcher = mock.patch("chat.management.commands.limpar_sessoes.timezone.now",
                             side_effect=lambda: self.relogio.agora)
        patcher.start()
        self.addCleanup(patcher.stop)

    def limpar(self, *argumentos):
        saida = StringIO()
        call_command("limpar_sessoes", *argumentos, stdout=saida)
        return saida.getvalue()

    def sessao_da_ana(self):
        return Session.objects.get(session_key=self.cliente_ana.session.session_key)

    def test_apaga_memoria_expirada_sem_mudar_o_prazo_da_sessao(self):
        perguntar(self.cliente_ana, "Pergunta com valor R$ 1.234,56?")
        prazo = self.sessao_da_ana().expire_date
        self.relogio.avancar(minutes=31)

        saida = self.limpar()

        sessao = self.sessao_da_ana()
        dados = sessao.get_decoded()
        self.assertNotIn(memoria.CHAVE_SESSAO, dados)
        self.assertIn("_auth_user_id", dados)  # a usuária continua logada
        self.assertEqual(sessao.expire_date, prazo)
        self.assertIn("1 memória(s) do chat expirada(s)", saida)

    def test_mantem_memoria_dentro_do_prazo(self):
        perguntar(self.cliente_ana)
        self.relogio.avancar(minutes=29)

        self.limpar()

        self.assertIn(memoria.CHAVE_SESSAO, self.sessao_da_ana().get_decoded())

    def test_apaga_sessoes_vencidas(self):
        perguntar(self.cliente_ana)
        vencida = SessionStore()
        vencida[memoria.CHAVE_SESSAO] = {"itens": ["Pergunta: x | Resposta: R$ 9,99"]}
        vencida.create()
        Session.objects.filter(session_key=vencida.session_key).update(
            expire_date=self.relogio.agora - timedelta(hours=1))

        saida = self.limpar()

        self.assertFalse(Session.objects.filter(session_key=vencida.session_key).exists())
        self.assertTrue(Session.objects.filter(session_key=self.cliente_ana.session.session_key).exists())
        self.assertIn("1 sessão(ões) vencida(s)", saida)

    def test_simular_nao_apaga_nada(self):
        perguntar(self.cliente_ana)
        self.relogio.avancar(minutes=31)

        saida = self.limpar("--simular")

        self.assertIn(memoria.CHAVE_SESSAO, self.sessao_da_ana().get_decoded())
        self.assertIn("Seriam apagadas", saida)
