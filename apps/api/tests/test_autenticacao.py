import re
import threading
import unittest
from io import StringIO
from unittest import mock

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.sessions.models import Session
from django.core.management import CommandError, call_command
from django.db import IntegrityError, connection, transaction
from django.test import Client, TestCase, TransactionTestCase

JSON = "application/json"
SENHA = "senha-ficticia-para-testes-11"
ROTAS_PUBLICAS = {
    ("GET", "/api/health"),
    ("GET", "/api/auth/csrf"),
    ("POST", "/api/auth/login"),
    ("POST", "/api/auth/cadastro"),
}


class BaseAutenticacao(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.ana = get_user_model().objects.create_user("ana.ficticia", password=SENHA)

    def entrar(self, cliente=None, username="ana.ficticia", password=SENHA, **extra):
        return (cliente or self.client).post(
            "/api/auth/login",
            {"username": username, "password": password},
            content_type=JSON,
            **extra,
        )


class LoginTests(BaseAutenticacao):
    def test_login_valido_abre_sessao(self):
        resposta = self.entrar()

        self.assertEqual(resposta.status_code, 200)
        self.assertEqual(resposta.json(), {"id": self.ana.id, "username": "ana.ficticia"})
        self.assertEqual(self.client.get("/api/auth/me").json()["id"], self.ana.id)

    def test_senha_errada_e_usuario_inexistente_tem_a_mesma_resposta(self):
        senha_errada = self.entrar(password="senha-incorreta-ficticia")
        inexistente = self.entrar(username="nao.existe")

        self.assertEqual(senha_errada.status_code, 401)
        self.assertEqual(inexistente.status_code, 401)
        self.assertEqual(senha_errada.content, inexistente.content)
        self.assertNotIn(settings.SESSION_COOKIE_NAME, self.client.cookies)

    def test_usuaria_inativa_nao_entra(self):
        get_user_model().objects.filter(id=self.ana.id).update(is_active=False)

        self.assertEqual(self.entrar().status_code, 401)

    def test_desativar_usuaria_invalida_sessao_aberta(self):
        self.entrar()
        get_user_model().objects.filter(id=self.ana.id).update(is_active=False)

        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)

    def test_login_troca_identificador_da_sessao(self):
        sessao = self.client.session
        sessao["marca"] = "anonima"
        sessao.save()
        anterior = sessao.session_key

        self.entrar()

        self.assertNotEqual(self.client.session.session_key, anterior)

    def test_cookie_de_sessao_nao_fica_acessivel_ao_javascript(self):
        self.entrar()

        cookie = self.client.cookies[settings.SESSION_COOKIE_NAME]
        self.assertTrue(cookie["httponly"])
        self.assertEqual(cookie["samesite"], "Lax")

    def test_erro_de_validacao_nao_devolve_a_senha(self):
        senha_longa = "x" * 4097

        resposta = self.entrar(password=senha_longa)

        self.assertEqual(resposta.status_code, 422)
        self.assertNotIn(senha_longa, resposta.content.decode())


class LogoutTests(BaseAutenticacao):
    def test_logout_encerra_a_sessao(self):
        self.entrar()

        resposta = self.client.post("/api/auth/logout")

        self.assertEqual(resposta.status_code, 204)
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)
        self.assertEqual(Session.objects.count(), 0)

    def test_cookie_antigo_nao_funciona_depois_do_logout(self):
        self.entrar()
        cookie = self.client.cookies[settings.SESSION_COOKIE_NAME].value
        self.client.post("/api/auth/logout")

        repetido = Client()
        repetido.cookies[settings.SESSION_COOKIE_NAME] = cookie

        self.assertEqual(repetido.get("/api/auth/me").status_code, 401)

    def test_logout_sem_sessao_e_recusado(self):
        self.assertEqual(self.client.post("/api/auth/logout").status_code, 401)


class CsrfTests(BaseAutenticacao):
    def setUp(self):
        self.cliente = Client(enforce_csrf_checks=True)

    def token(self):
        return self.cliente.get("/api/auth/csrf").json()["csrf_token"]

    def test_login_sem_token_csrf_e_recusado(self):
        self.assertEqual(self.entrar(self.cliente).status_code, 403)
        self.assertNotIn(settings.SESSION_COOKIE_NAME, self.cliente.cookies)

    def test_fluxo_completo_com_token_csrf(self):
        entrada = self.entrar(self.cliente, headers={"X-CSRFToken": self.token()})
        self.assertEqual(entrada.status_code, 200)

        # O login renova o token; o valor atual fica no cookie.
        token = self.cliente.cookies[settings.CSRF_COOKIE_NAME].value
        saida = self.cliente.post("/api/auth/logout", headers={"X-CSRFToken": token})
        self.assertEqual(saida.status_code, 204)

    def test_logout_sem_token_csrf_mantem_a_sessao(self):
        self.entrar(self.cliente, headers={"X-CSRFToken": self.token()})

        resposta = self.cliente.post("/api/auth/logout")

        self.assertEqual(resposta.status_code, 403)
        self.assertEqual(self.cliente.get("/api/auth/me").status_code, 200)


class CadastroTests(BaseAutenticacao):
    def cadastrar(self, cliente=None, username="clara@exemplo.com", password=SENHA, **extra):
        return (cliente or self.client).post(
            "/api/auth/cadastro",
            {"username": username, "password": password, **extra},
            content_type=JSON,
        )

    def test_cria_usuaria_comum_e_abre_a_sessao(self):
        resposta = self.cadastrar()

        self.assertEqual(resposta.status_code, 201)
        usuaria = get_user_model().objects.get(username="clara@exemplo.com")
        self.assertEqual(resposta.json(), {"id": usuaria.id, "username": "clara@exemplo.com"})
        self.assertTrue(usuaria.check_password(SENHA))
        self.assertFalse(usuaria.is_staff or usuaria.is_superuser)
        self.assertEqual(self.client.get("/api/auth/me").json()["id"], usuaria.id)

    def test_depois_do_cadastro_o_login_funciona(self):
        self.cadastrar(cliente=Client())

        self.assertEqual(self.entrar(username="clara@exemplo.com").status_code, 200)

    def test_nome_em_uso_sem_diferenciar_maiusculas_responde_409(self):
        for username in ("ana.ficticia", "ANA.Ficticia", "  ana.ficticia  "):
            with self.subTest(username=username):
                resposta = self.cadastrar(cliente=Client(), username=username)
                self.assertEqual(resposta.status_code, 409)
                self.assertEqual(resposta.json(), {"detail": "Este nome de usuário já está em uso."})
        self.assertEqual(get_user_model().objects.count(), 1)

    def test_senha_fraca_responde_422_sem_devolver_a_senha(self):
        for senha in ("123", "12345678901", "password", "clara@exemplo.com1"):
            with self.subTest(senha=senha):
                resposta = self.cadastrar(cliente=Client(), password=senha)
                self.assertEqual(resposta.status_code, 422)
                erro = resposta.json()["detail"][0]
                self.assertEqual((erro["type"], erro["loc"]), ("senha_invalida", ["body", "dados", "password"]))
                self.assertNotIn(senha, erro["msg"])
                self.assertEqual(set(erro), {"type", "loc", "msg"})
        self.assertFalse(get_user_model().objects.filter(username="clara@exemplo.com").exists())

    def test_nome_de_usuario_invalido_responde_422(self):
        for username in ("nome com espaço", "a" * 151, " "):
            with self.subTest(username=username):
                resposta = self.cadastrar(cliente=Client(), username=username)
                self.assertEqual(resposta.status_code, 422)
                self.assertIn("username", resposta.json()["detail"][0]["loc"])
        self.assertEqual(get_user_model().objects.count(), 1)

    def test_campos_extras_sao_recusados(self):
        for extra in ({"is_staff": True}, {"is_superuser": True}, {"id": 99}):
            with self.subTest(extra=extra):
                self.assertEqual(self.cadastrar(cliente=Client(), **extra).status_code, 422)
        self.assertEqual(get_user_model().objects.count(), 1)

    def test_cadastro_sem_token_csrf_e_recusado(self):
        cliente = Client(enforce_csrf_checks=True)

        self.assertEqual(self.cadastrar(cliente=cliente).status_code, 403)
        self.assertFalse(get_user_model().objects.filter(username="clara@exemplo.com").exists())

    def test_cadastro_com_token_csrf_funciona(self):
        cliente = Client(enforce_csrf_checks=True)
        token = cliente.get("/api/auth/csrf").json()["csrf_token"]

        resposta = cliente.post(
            "/api/auth/cadastro",
            {"username": "clara@exemplo.com", "password": SENHA},
            content_type=JSON,
            HTTP_X_CSRFTOKEN=token,
        )

        self.assertEqual(resposta.status_code, 201)


class UnicidadeNoBancoTests(BaseAutenticacao):
    def test_banco_recusa_nome_que_so_difere_na_caixa(self):
        for username in ("ANA.FICTICIA", "Ana.Ficticia"):
            with self.subTest(username=username), self.assertRaises(IntegrityError), transaction.atomic():
                get_user_model().objects.create_user(username, password=SENHA)
        self.assertEqual(get_user_model().objects.count(), 1)

    def test_violacao_do_indice_vira_409_mesmo_sem_a_verificacao_previa(self):
        """Simula a corrida: a consulta prévia não vê a outra conta, o banco vê."""
        consulta = get_user_model().objects.filter(pk__in=[])
        with mock.patch.object(get_user_model().objects, "filter", return_value=consulta):
            resposta = self.client.post(
                "/api/auth/cadastro",
                {"username": "ANA.Ficticia", "password": SENHA},
                content_type=JSON,
            )

        self.assertEqual(resposta.status_code, 409)
        self.assertEqual(resposta.json(), {"detail": "Este nome de usuário já está em uso."})
        self.assertEqual(get_user_model().objects.count(), 1)


@unittest.skipUnless(connection.vendor == "postgresql", "a corrida é verificada no PostgreSQL")
class CadastroConcorrenteTests(TransactionTestCase):
    """Dois cadastros ao mesmo tempo, com nomes que só diferem na caixa."""

    def test_so_uma_conta_e_criada(self):
        # As duas requisições passam pela consulta prévia antes de qualquer uma
        # gravar: a barreira as segura em validate_password, que vem depois dela.
        barreira = threading.Barrier(2, timeout=10)
        resultados = []

        def validar(*args, **kwargs):
            barreira.wait()

        def cadastrar(username):
            try:
                resposta = Client().post(
                    "/api/auth/cadastro",
                    {"username": username, "password": SENHA},
                    content_type=JSON,
                )
                resultados.append(resposta.status_code)
            finally:
                connection.close()

        with mock.patch("autenticacao.api.validate_password", side_effect=validar):
            threads = [threading.Thread(target=cadastrar, args=(nome,))
                       for nome in ("clara@exemplo.com", "Clara@Exemplo.com")]
            for thread in threads:
                thread.start()
            for thread in threads:
                thread.join(timeout=30)

        self.assertEqual(sorted(resultados), [201, 409])
        self.assertEqual(get_user_model().objects.filter(username__iexact="clara@exemplo.com").count(), 1)


class ProtecaoDasRotasTests(TestCase):
    """Lê o contrato publicado para cobrir também as rotas das próximas issues."""

    def operacoes(self):
        caminhos = self.client.get("/api/openapi.json").json()["paths"]
        for caminho, metodos in caminhos.items():
            for metodo, operacao in metodos.items():
                yield metodo.upper(), caminho, bool(operacao.get("security"))

    def test_toda_rota_exige_sessao_salvo_as_publicas_declaradas(self):
        publicas = {
            (metodo, caminho)
            for metodo, caminho, protegida in self.operacoes()
            if not protegida
        }

        self.assertEqual(publicas, ROTAS_PUBLICAS)

    def test_rotas_protegidas_recusam_requisicao_anonima(self):
        protegidas = [
            (metodo, re.sub(r"{[^}]+}", "1", caminho))
            for metodo, caminho, protegida in self.operacoes()
            if protegida
        ]

        self.assertTrue(protegidas)
        for metodo, caminho in protegidas:
            with self.subTest(metodo=metodo, caminho=caminho):
                self.assertEqual(self.client.generic(metodo, caminho).status_code, 401)


class CriarUsuariaTests(TestCase):
    def executar(self, *senhas):
        with mock.patch(
            "autenticacao.management.commands.criar_usuaria.getpass",
            side_effect=senhas,
        ):
            call_command("criar_usuaria", "bia.ficticia", stdout=StringIO())

    def test_cria_usuaria_comum_com_senha_protegida(self):
        self.executar(SENHA, SENHA)

        usuaria = get_user_model().objects.get(username="bia.ficticia")
        self.assertTrue(usuaria.check_password(SENHA))
        self.assertFalse(usuaria.is_staff or usuaria.is_superuser)

    def test_recusa_nome_que_so_difere_na_caixa(self):
        get_user_model().objects.create_user("Bia.Ficticia", password=SENHA)

        with self.assertRaisesMessage(CommandError, "Já existe uma usuária com este nome."):
            self.executar(SENHA, SENHA)
        self.assertEqual(get_user_model().objects.count(), 1)

    def test_recusa_senha_fraca_ou_divergente(self):
        for senhas in (("123", "123"), (SENHA, "outra-senha-ficticia")):
            with self.subTest(senhas=senhas), self.assertRaises(CommandError):
                self.executar(*senhas)

        self.assertFalse(get_user_model().objects.exists())
