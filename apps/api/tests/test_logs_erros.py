"""Logs sanitizados, ID de correlação e tratamento de erros (S6-03 / #101). Dados fictícios."""
from contextlib import contextmanager
from datetime import date
from decimal import Decimal
from io import BytesIO, StringIO
import base64
import json
import logging
from pathlib import Path
import re
import shutil
import tempfile
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError, OperationalError, transaction
from django.test import Client, SimpleTestCase, TestCase, TransactionTestCase, override_settings
from PIL import Image

from chat import servico
from comprovantes.models import Comprovante
from config.observabilidade import (
    CABECALHO,
    FiltroSanitizador,
    MENSAGEM_OMITIDA,
    PADRAO_CORRELATION_ID,
    TAMANHO_MAXIMO,
    sanitizar,
)
from financas.models import (
    Categoria,
    ContaManual,
    MovimentacaoReserva,
    ReservaEmergencia,
    TipoLancamento,
    Transacao,
)

LOGGERS = ("api", "chat", "comprovantes", "financas", "autenticacao", "django.request")
HOJE = date(2026, 11, 18)
PERGUNTA = "Quanto gastei com despesas essenciais em outubro?"
SEGREDO_INTERNO = "10.0.0.5"


@contextmanager
def capturar_logs(nivel=logging.INFO):
    """Lê o que o handler ``console`` de ``settings.LOGGING`` realmente escreve.

    Usa o handler configurado (com os filtros de correlação e sanitização), e não
    ``assertLogs``, que troca os handlers e pularia os filtros.
    """
    handler = logging.getLogger("api").handlers[0]
    buffer = StringIO()
    anterior = handler.setStream(buffer)
    niveis = {nome: logging.getLogger(nome).level for nome in LOGGERS}
    for nome in LOGGERS:
        logging.getLogger(nome).setLevel(nivel)
    try:
        yield buffer
    finally:
        handler.setStream(anterior)
        for nome, valor in niveis.items():
            logging.getLogger(nome).setLevel(valor)


def png() -> bytes:
    saida = BytesIO()
    Image.new("RGB", (64, 64), (200, 30, 30)).save(saida, format="PNG")
    return saida.getvalue()


def contagens():
    return (Transacao.objects.count(), ContaManual.objects.count(), ReservaEmergencia.objects.count(),
            Comprovante.objects.count(), Categoria.objects.count())


# --------------------------------------------------------------------------
# Sanitização
# --------------------------------------------------------------------------


class SanitizarTests(SimpleTestCase):
    def test_remove_senhas_tokens_e_cookies(self):
        casos = {
            "login senha=Segredo123 usuaria=3": "Segredo123",
            'corpo {"username": "ana", "password": "Segredo123"}': "Segredo123",
            "password: 'Segredo123'": "Segredo123",
            "csrftoken=abcDEF123; sessionid=xyz987": "xyz987",
            "Cookie: sessionid=xyz987": "xyz987",
            "Authorization: Bearer eyJhbGciOi.abc.def": "eyJhbGciOi",
            "api_key=chave-super-secreta": "chave-super-secreta",
            "DJANGO_SECRET_KEY=chave-ficticia": "chave-ficticia",
        }
        for texto, segredo in casos.items():
            with self.subTest(texto=texto):
                limpo = sanitizar(texto)
                self.assertNotIn(segredo, limpo)
                self.assertIn("[removido]", limpo)

    def test_remove_documentos_e_cartoes(self):
        limpo = sanitizar("cpf 123.456.789-09 cartão 4111 1111 1111 1111 e 5500-0000-0000-0004")

        self.assertNotIn("123.456.789-09", limpo)
        self.assertNotIn("4111 1111", limpo)
        self.assertNotIn("5500-0000", limpo)

    def test_remove_imagens_bytes_e_conteudo_longo(self):
        imagem = base64.b64encode(png()).decode()
        casos = [
            f"data:image/png;base64,{imagem}",
            repr(png()),
            "extrato " + "A1b2C3d4" * 40,
        ]
        for texto in casos:
            with self.subTest(inicio=texto[:20]):
                limpo = sanitizar(texto)
                self.assertNotIn(imagem[:40], limpo)
                self.assertNotIn("IHDR", limpo)
                self.assertLess(len(limpo), 120)

    def test_traceback_longo_guarda_o_final(self):
        texto = sanitizar("inicio " + "linha\n" * 5000 + "ValueError: fim", manter_final=True)
        self.assertTrue(texto.startswith("[cortado] "))
        self.assertTrue(texto.endswith("ValueError: fim"))

    def test_corta_mensagens_longas(self):
        limpo = sanitizar("palavra " * 2000)

        self.assertLessEqual(len(limpo), TAMANHO_MAXIMO + len(" [cortado]"))
        self.assertTrue(limpo.endswith("[cortado]"))

    def test_mantem_as_linhas_normais_do_projeto(self):
        linhas = [
            "ferramenta nome=saldos_contas usuaria=7 status=ok codigo=- duracao_ms=3",
            "comprovante recebido id=43c8083c-6abf-418b-bf42-fdd94822e04a usuaria=61 formato=png tamanho=1234",
            '{"correlation_id": "req-0123456789abcdef0123", "estado": "respondida", "usuaria_id": 7}',
        ]
        for linha in linhas:
            with self.subTest(linha=linha):
                self.assertEqual(sanitizar(linha), linha)

    def test_filtro_sanitiza_argumentos_e_traceback(self):
        try:
            raise ValueError("falhou com senha=Segredo123")
        except ValueError:
            registro = logging.LogRecord("api", logging.ERROR, __file__, 1, "login %s token=%s",
                                         ("ana", "tok-123456"), exc_info=True)
            registro.exc_info = __import__("sys").exc_info()

        FiltroSanitizador().filter(registro)
        texto = logging.Formatter().format(registro)

        self.assertIn("login ana token=[removido]", texto)
        self.assertIn("ValueError", texto)
        self.assertNotIn("Segredo123", texto)
        self.assertNotIn("tok-123456", texto)

    def test_traceback_guarda_tipos_e_linhas_mas_nao_a_mensagem_das_excecoes(self):
        # Montada aqui para que o texto não apareça na linha de código mostrada no traceback.
        linha_do_banco = "(7, " + ", ".join(("Aluguel da Ana", "-150.75", "12345678909")) + ")"
        detalhe = "Failing" + " row contains "

        class Diagnostico:
            sqlstate, constraint_name, table_name = "23514", "transacao_valor_positivo", "financas_transacao"

        class ErroDoDriver(Exception):
            diag = Diagnostico()

        try:
            try:
                raise ErroDoDriver(detalhe + linha_do_banco)
            except ErroDoDriver as causa:
                raise IntegrityError(f"violates check constraint\nDETAIL:  {detalhe}{linha_do_banco}.") from causa
        except IntegrityError:
            registro = logging.LogRecord("api", logging.ERROR, __file__, 1, "erro inesperado", (),
                                         exc_info=__import__("sys").exc_info())

        FiltroSanitizador().filter(registro)
        texto = logging.Formatter().format(registro)

        self.assertIn("Traceback (most recent call last)", texto)
        self.assertIn("direct cause", texto)
        self.assertIn(f"django.db.utils.IntegrityError: {MENSAGEM_OMITIDA}", texto)
        self.assertIn("sqlstate=23514 restricao=transacao_valor_positivo tabela=financas_transacao", texto)
        for vazado in ("Aluguel", "150.75", "12345678909", "Failing row"):
            self.assertNotIn(vazado, texto)

    def test_remove_detalhes_de_linhas_do_postgresql_da_mensagem(self):
        texto = sanitizar('violates check constraint "x"\nDETAIL:  Failing row contains (7, Aluguel, -1.00, 12345678909).'
                          "\nKey (username)=(ana.silva) already exists.")
        self.assertNotIn("Aluguel", texto)
        self.assertNotIn("12345678909", texto)
        self.assertNotIn("ana.silva", texto)
        self.assertIn("DETAIL: [removido]", texto)
        self.assertIn('violates check constraint "x"', texto)


# --------------------------------------------------------------------------
# ID de correlação
# --------------------------------------------------------------------------


class CorrelacaoTests(TestCase):
    def setUp(self):
        self.ana = get_user_model().objects.create_user("ana-ficticia", password="senha-ficticia-1")
        self.cliente = Client()
        self.cliente.force_login(self.ana)

    def test_toda_resposta_traz_o_cabecalho(self):
        respostas = [
            Client().get("/api/health"),
            Client().get("/api/transacoes"),  # 401
            self.cliente.get("/api/transacoes/999999"),  # 404
            self.cliente.get("/api/consultas/resumo-periodo"),  # 422
            self.cliente.get("/api/transacoes"),  # 200
        ]
        for resposta in respostas:
            with self.subTest(status=resposta.status_code):
                self.assertRegex(resposta[CABECALHO], PADRAO_CORRELATION_ID)

    def test_cada_requisicao_tem_id_proprio_e_o_do_cliente_e_ignorado(self):
        enviado = "req-aaaaaaaaaaaaaaaaaaaa"
        primeira = self.cliente.get("/api/transacoes", HTTP_X_CORRELATION_ID=enviado)
        segunda = self.cliente.get("/api/transacoes", HTTP_X_CORRELATION_ID=enviado)

        self.assertNotEqual(primeira[CABECALHO], enviado)
        self.assertNotEqual(primeira[CABECALHO], segunda[CABECALHO])

    def test_linha_da_ferramenta_leva_o_id_da_rota(self):
        with capturar_logs() as logs:
            resposta = self.cliente.get("/api/consultas/resumo-periodo?data_inicio=2026-10-01&data_fim=2026-10-31")

        self.assertEqual(resposta.status_code, 200)
        linhas = [linha for linha in logs.getvalue().splitlines() if "ferramenta nome=resumo_periodo" in linha]
        self.assertEqual(len(linhas), 1)
        self.assertIn(f"[{resposta[CABECALHO]}]", linhas[0])
        self.assertIn(f"usuaria={self.ana.pk} status=ok", linhas[0])
        self.assertNotIn("2026-10-01", linhas[0])  # parâmetros não vão para o log

    def test_recusa_de_ferramenta_e_registrada_sem_parametros(self):
        from financas.ferramentas import ParametrosInvalidos, executar_ferramenta

        with capturar_logs() as logs, self.assertRaises(ParametrosInvalidos):
            executar_ferramenta(self.ana, "resumo_periodo", {"sql": "DROP TABLE x; senha=123"})

        texto = logs.getvalue()
        self.assertIn("status=recusada codigo=parametros_invalidos", texto)
        self.assertNotIn("DROP TABLE", texto)


@override_settings(CHAT_MODO="integrado", CHAT_CHROMA_DB="ficticio",
                   CHAT_CHROMA_COLECAO="ficticia", CHAT_OLLAMA_MODELO="")
class CorrelacaoNoChatTests(TransactionTestCase):
    """API, agentes e ferramentas com o mesmo ID (ferramentas rodam nas threads dos agentes)."""

    def setUp(self):
        from finance_ai.agents.fixtures import RetrieverFixture

        self.ana = get_user_model().objects.create_user("ana-ficticia", password="senha-ficticia-1")
        categoria = Categoria.objects.create(usuaria=self.ana, nome="Moradia", tipo=TipoLancamento.DESPESA,
                                             essencial=True)
        Transacao.objects.create(usuaria=self.ana, categoria=categoria, tipo=TipoLancamento.DESPESA,
                                 valor=Decimal("1234.56"), data=date(2026, 10, 10))
        for alvo, valor in (("_retriever_integrado", RetrieverFixture()),):
            patcher = mock.patch.object(servico, alvo, return_value=valor)
            patcher.start()
            self.addCleanup(patcher.stop)
        relogio = mock.patch("django.utils.timezone.localdate", return_value=HOJE)
        relogio.start()
        self.addCleanup(relogio.stop)
        self.cliente = Client()
        self.cliente.force_login(self.ana)

    def test_mesmo_id_no_cabecalho_na_resposta_no_log_do_chat_e_nas_ferramentas(self):
        with capturar_logs() as logs:
            resposta = self.cliente.post("/api/chat/perguntas", {"pergunta": PERGUNTA},
                                         content_type="application/json")

        self.assertEqual(resposta.status_code, 200)
        correlation_id = resposta[CABECALHO]
        self.assertEqual(resposta.json()["correlation_id"], correlation_id)
        linhas = logs.getvalue().splitlines()
        do_chat = [linha for linha in linhas if " chat [" in linha]
        das_ferramentas = [linha for linha in linhas if "ferramenta nome=" in linha]
        self.assertTrue(do_chat)
        self.assertTrue(das_ferramentas)
        for linha in do_chat + das_ferramentas:
            self.assertIn(f"[{correlation_id}]", linha)
        self.assertIn(f'"correlation_id": "{correlation_id}"', do_chat[-1])

    def test_logs_do_chat_nao_trazem_pergunta_resposta_nem_valores(self):
        with capturar_logs() as logs:
            resposta = self.cliente.post("/api/chat/perguntas", {"pergunta": PERGUNTA},
                                         content_type="application/json")

        texto = logs.getvalue()
        self.assertIn("1.234,56", resposta.json()["texto"])
        for proibido in (PERGUNTA, "1234.56", "1.234,56", resposta.json()["texto"]):
            self.assertNotIn(proibido, texto)


# --------------------------------------------------------------------------
# Falhas: LLM, índice vetorial, upload, autorização, cálculo e banco
# --------------------------------------------------------------------------


class ModeloForaDoAr:
    """Imita um ChatOllama que não responde: toda chamada falha com detalhes internos."""

    def _falhar(self, *_args, **_kwargs):
        raise ConnectionError(f"ollama fora do ar em http://{SEGREDO_INTERNO}:11434 senha=Segredo123")

    def bind_tools(self, *_args, **_kwargs):
        from langchain_core.runnables import RunnableLambda

        return RunnableLambda(self._falhar)

    def with_structured_output(self, *_args, **_kwargs):
        from langchain_core.runnables import RunnableLambda

        return RunnableLambda(self._falhar)

    def invoke(self, *args, **kwargs):
        self._falhar()


def busca_quebrada(*_args, **_kwargs):
    raise RuntimeError(f"chroma corrompido em /srv/{SEGREDO_INTERNO}/indice")


@override_settings(CHAT_MODO="integrado", CHAT_CHROMA_DB="ficticio",
                   CHAT_CHROMA_COLECAO="ficticia", CHAT_OLLAMA_MODELO="")
class FalhasDaIATests(TransactionTestCase):
    def setUp(self):
        from finance_ai.agents.fixtures import RetrieverFixture

        self.ana = get_user_model().objects.create_user("ana-ficticia", password="senha-ficticia-1")
        categoria = Categoria.objects.create(usuaria=self.ana, nome="Moradia", tipo=TipoLancamento.DESPESA,
                                             essencial=True)
        Transacao.objects.create(usuaria=self.ana, categoria=categoria, tipo=TipoLancamento.DESPESA,
                                 valor=Decimal("1234.56"), data=date(2026, 10, 10))
        self.retriever = RetrieverFixture()
        patcher = mock.patch.object(servico, "_retriever_integrado", side_effect=lambda: self.retriever)
        patcher.start()
        self.addCleanup(patcher.stop)
        relogio = mock.patch("django.utils.timezone.localdate", return_value=HOJE)
        relogio.start()
        self.addCleanup(relogio.stop)
        self.cliente = Client()
        self.cliente.force_login(self.ana)

    def perguntar(self, pergunta=PERGUNTA):
        antes = contagens()
        with capturar_logs() as logs:
            resposta = self.cliente.post("/api/chat/perguntas", {"pergunta": pergunta},
                                         content_type="application/json")
        self.assertEqual(contagens(), antes, "a falha não pode gravar nada")
        self.assertEqual(resposta.status_code, 200)
        corpo, texto_logs = resposta.content.decode(), logs.getvalue()
        for vazado in (SEGREDO_INTERNO, "Segredo123", "Traceback"):
            self.assertNotIn(vazado, corpo)
        self.assertNotIn(SEGREDO_INTERNO, texto_logs)
        self.assertNotIn("Segredo123", texto_logs)
        self.assertEqual(resposta.json()["correlation_id"], resposta[CABECALHO])
        return resposta.json()

    def test_llm_fora_do_ar_nao_derruba_o_chat(self):
        with mock.patch.object(servico, "_modelo_llm", return_value=ModeloForaDoAr()):
            dados = self.perguntar("Como montar uma reserva de emergência?")

        self.assertIn(dados["estado"], ("respondida", "abstencao", "pedido_complemento", "falha"))
        self.assertTrue(dados["texto"])

    def test_llm_fora_do_ar_deixa_aviso_com_o_id_da_requisicao(self):
        pergunta = "Quanto gastei com despesas essenciais em outubro?"
        with mock.patch.object(servico, "_modelo_llm", return_value=ModeloForaDoAr()), \
             capturar_logs() as logs:
            resposta = self.cliente.post("/api/chat/perguntas", {"pergunta": pergunta},
                                         content_type="application/json")

        avisos = [linha for linha in logs.getvalue().splitlines() if "llm_reserva" in linha]
        self.assertTrue(avisos, "a troca do LLM pelas regras precisa aparecer no log")
        self.assertTrue(all("WARNING finance_ai.agents" in linha for linha in avisos))
        self.assertTrue(all(f"[{resposta[CABECALHO]}]" in linha for linha in avisos))
        self.assertIn("etapa=planejador motivo=modelo_indisponivel", avisos[0])
        for linha in avisos:
            self.assertNotIn(pergunta, linha)
            self.assertNotIn("1234", linha)
            self.assertNotIn(SEGREDO_INTERNO, linha)

    def test_indice_vetorial_fora_do_ar_nao_derruba_o_chat(self):
        from finance_ai.agents.ferramentas import RetrieverChroma

        self.retriever = RetrieverChroma(db_path=Path("indice"), colecao="corpus", busca=busca_quebrada)
        dados = self.perguntar("Como montar uma reserva de emergência?")

        self.assertNotEqual(dados["estado"], "respondida")

    def test_falha_de_calculo_na_ferramenta_vira_resposta_segura(self):
        with mock.patch("financas.ferramentas.resumir_periodo",
                        side_effect=ArithmeticError(f"divisao por zero {SEGREDO_INTERNO}")):
            dados = self.perguntar()

        self.assertNotEqual(dados["estado"], "respondida")


class FalhasDaApiTests(TestCase):
    def setUp(self):
        self.pasta = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.pasta, ignore_errors=True)
        configuracao = override_settings(COMPROVANTES_DIR=self.pasta)
        configuracao.enable()
        self.addCleanup(configuracao.disable)
        usuarias = get_user_model().objects
        self.ana = usuarias.create_user("ana-ficticia", password="senha-ficticia-1")
        self.bia = usuarias.create_user("bia-ficticia", password="senha-ficticia-2")
        self.cliente_ana, self.cliente_bia = Client(), Client()
        self.cliente_ana.force_login(self.ana)
        self.cliente_bia.force_login(self.bia)
        ReservaEmergencia.objects.create(usuaria=self.ana, saldo_inicial=Decimal("500.00"), meses_cobertura=3)

    def enviar(self, cliente=None):
        arquivo = SimpleUploadedFile("extrato-ana.png", png(), content_type="image/png")
        return (cliente or self.cliente_ana).post("/api/comprovantes", {"arquivo": arquivo})

    def conferir_erro_seguro(self, resposta, status, codigo, logs):
        self.assertEqual(resposta.status_code, status)
        corpo = resposta.json()
        self.assertEqual(set(corpo), {"codigo", "detail", "correlation_id"})
        self.assertEqual(corpo["codigo"], codigo)
        self.assertEqual(corpo["correlation_id"], resposta[CABECALHO])
        for vazado in (SEGREDO_INTERNO, "Segredo123", "Traceback", "File \""):
            self.assertNotIn(vazado, resposta.content.decode())
        texto = logs.getvalue()
        self.assertIn(f"[{corpo['correlation_id']}]", texto)
        self.assertIn("Traceback", texto)  # o log guarda o traceback, sanitizado
        self.assertNotIn("Segredo123", texto)

    def test_falha_de_calculo_responde_500_sem_alterar_dados(self):
        antes = contagens()
        with capturar_logs() as logs, mock.patch(
                "financas.consultas.calcular_cobertura",
                side_effect=ArithmeticError(f"divisao invalida senha=Segredo123 {SEGREDO_INTERNO}")):
            resposta = self.cliente_ana.get("/api/reserva")

        self.conferir_erro_seguro(resposta, 500, "erro_interno", logs)
        self.assertEqual(contagens(), antes)
        self.assertEqual(ReservaEmergencia.objects.get(usuaria=self.ana).saldo_inicial, Decimal("500.00"))

    @override_settings(DEBUG=True)
    def test_mesmo_com_debug_o_erro_nao_devolve_traceback(self):
        with capturar_logs() as logs, mock.patch(
                "financas.consultas.calcular_cobertura", side_effect=ZeroDivisionError("senha=Segredo123")):
            resposta = self.cliente_ana.get("/api/reserva")

        self.conferir_erro_seguro(resposta, 500, "erro_interno", logs)

    def test_banco_fora_do_ar_responde_503(self):
        erro = OperationalError(f"could not connect to server at {SEGREDO_INTERNO} password=Segredo123")
        with capturar_logs() as logs, mock.patch("financas.consultas.resumir_reserva", side_effect=erro), \
                mock.patch("financas.api_reserva.resumir_reserva", side_effect=erro):
            resposta = self.cliente_ana.get("/api/reserva")

        self.conferir_erro_seguro(resposta, 503, "banco_indisponivel", logs)

    def test_violacao_de_restricao_no_banco_nao_vaza_a_linha_rejeitada(self):
        categoria = Categoria.objects.create(usuaria=self.ana, nome="Moradia", tipo=TipoLancamento.DESPESA)

        # Fora das linhas que aparecem no traceback: só a mensagem do banco poderia vazá-los.
        descricao, valor = " ".join(("Aluguel", "12345678909")), -Decimal("150.75")

        def gravar_linha_invalida(*args, **kwargs):
            # Erro real do banco: no PostgreSQL, a mensagem traz "Failing row contains (...)".
            with transaction.atomic():
                Transacao.objects.create(usuaria=self.ana, categoria=categoria, tipo=TipoLancamento.DESPESA,
                                         valor=valor, data=HOJE, descricao=descricao)

        antes = contagens()
        with capturar_logs() as logs, mock.patch("financas.consultas.calcular_cobertura",
                                                 side_effect=gravar_linha_invalida):
            resposta = self.cliente_ana.get("/api/reserva")

        self.conferir_erro_seguro(resposta, 500, "erro_interno", logs)
        self.assertIn(f"IntegrityError: {MENSAGEM_OMITIDA}", logs.getvalue())
        for vazado in ("Aluguel", "150.75", "12345678909", "Failing row"):
            self.assertNotIn(vazado, logs.getvalue())
            self.assertNotIn(vazado, resposta.content.decode())
        self.assertEqual(contagens(), antes)

    @override_settings(DEBUG=True, SESSION_SAVE_EVERY_REQUEST=True)
    def test_falha_ao_salvar_a_sessao_responde_503_em_json(self):
        erro = OperationalError(f"could not connect to server at {SEGREDO_INTERNO} password=Segredo123")
        with capturar_logs() as logs, mock.patch(
                "django.contrib.sessions.backends.db.SessionStore.save", side_effect=erro):
            resposta = self.cliente_ana.get("/api/transacoes")

        self.assertEqual(resposta["Content-Type"], "application/json")
        self.conferir_erro_seguro(resposta, 503, "banco_indisponivel", logs)
        self.assertIn("falha ao salvar a sessao", logs.getvalue())
        self.assertNotIn(SEGREDO_INTERNO, logs.getvalue())

    @override_settings(DEBUG=True, SESSION_SAVE_EVERY_REQUEST=True)
    def test_outra_falha_ao_salvar_a_sessao_responde_500_em_json(self):
        with capturar_logs() as logs, mock.patch(
                "django.contrib.sessions.backends.db.SessionStore.save",
                side_effect=RuntimeError(f"falhou senha=Segredo123 {SEGREDO_INTERNO}")):
            resposta = self.cliente_ana.get("/api/transacoes")

        self.conferir_erro_seguro(resposta, 500, "erro_interno", logs)
        self.assertNotIn(SEGREDO_INTERNO, logs.getvalue())

    def test_falha_ao_gravar_upload_nao_deixa_registro_nem_arquivo(self):
        antes = contagens()
        with capturar_logs() as logs, mock.patch(
                "comprovantes.api.gravar", side_effect=OSError(f"disco cheio em /srv/{SEGREDO_INTERNO}")):
            resposta = self.enviar()

        self.conferir_erro_seguro(resposta, 500, "erro_interno", logs)
        self.assertEqual(contagens(), antes)
        self.assertEqual(list(self.pasta.rglob("*.*")), [])

    def test_falha_ao_salvar_upload_remove_o_arquivo_gravado(self):
        antes = contagens()
        with capturar_logs() as logs, mock.patch.object(
                Comprovante, "save", side_effect=OperationalError(f"conexao perdida {SEGREDO_INTERNO}")):
            resposta = self.enviar()

        self.conferir_erro_seguro(resposta, 503, "banco_indisponivel", logs)
        self.assertEqual(contagens(), antes)
        self.assertEqual([p for p in self.pasta.rglob("*") if p.is_file()], [])

    def test_upload_nao_registra_conteudo_nem_nome_do_arquivo(self):
        with capturar_logs() as logs:
            resposta = self.enviar()

        self.assertEqual(resposta.status_code, 201)
        texto = logs.getvalue()
        self.assertIn("comprovante recebido", texto)
        self.assertIn(f"[{resposta[CABECALHO]}]", texto)
        self.assertNotIn("extrato-ana", texto)
        self.assertNotIn("IHDR", texto)
        self.assertNotIn(base64.b64encode(png()).decode()[:30], texto)

    def test_autorizacao_negada_nao_altera_dados_da_outra_usuaria(self):
        comprovante_id = self.enviar().json()["id"]
        categoria = Categoria.objects.create(usuaria=self.ana, nome="Lazer", tipo=TipoLancamento.DESPESA)
        transacao = Transacao.objects.create(usuaria=self.ana, categoria=categoria, tipo=TipoLancamento.DESPESA,
                                             valor=Decimal("99.90"), data=date(2026, 10, 1))
        aporte = MovimentacaoReserva.objects.create(usuaria=self.ana, tipo="aporte", valor=Decimal("50.00"),
                                                    data=date(2026, 10, 2))
        antes = contagens()

        tentativas = [
            self.cliente_bia.delete(f"/api/comprovantes/{comprovante_id}"),
            self.cliente_bia.post(f"/api/comprovantes/{comprovante_id}/extracao"),
            self.cliente_bia.delete(f"/api/transacoes/{transacao.id}"),
            self.cliente_bia.delete(f"/api/reserva/movimentacoes/{aporte.id}"),
            Client().post("/api/chat/perguntas", {"pergunta": PERGUNTA}, content_type="application/json"),
        ]

        for resposta in tentativas:
            with self.subTest(status=resposta.status_code):
                self.assertIn(resposta.status_code, (401, 404))
                self.assertRegex(resposta[CABECALHO], PADRAO_CORRELATION_ID)
        self.assertEqual(contagens(), antes)
        self.assertEqual(Transacao.objects.get(id=transacao.id).valor, Decimal("99.90"))
        self.assertTrue(MovimentacaoReserva.objects.filter(id=aporte.id).exists())

    def test_login_com_senha_errada_nao_registra_a_senha(self):
        cliente = Client()
        with capturar_logs(logging.DEBUG) as logs:
            resposta = cliente.post("/api/auth/login", {"username": "ana-ficticia", "password": "Segredo123"},
                                    content_type="application/json")
            with mock.patch("autenticacao.api.authenticate",
                            side_effect=RuntimeError("falha ao validar password=Segredo123")):
                quebrada = cliente.post("/api/auth/login", {"username": "ana-ficticia", "password": "Segredo123"},
                                        content_type="application/json")

        self.assertIn(resposta.status_code, (400, 401, 403))
        self.assertEqual(quebrada.status_code, 500)
        self.assertNotIn("Segredo123", quebrada.content.decode())
        self.assertNotIn("Segredo123", logs.getvalue())
        self.assertIn(f"RuntimeError: {MENSAGEM_OMITIDA}", logs.getvalue())
