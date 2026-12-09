"""Nenhuma funcionalidade depende de conectar contas bancárias (#103).

Percorre a jornada da usuária pela API com toda conexão de rede externa
bloqueada e confere que os dados ficam no banco do próprio projeto. O
PostgreSQL de testes é acessado pela libpq (código C), que não passa pelos
sockets do Python; por isso o bloqueio não afeta o banco do projeto, mas
pega qualquer chamada HTTP feita pelo Python (bancos, Open Finance, Ollama).
"""
import json
import os
import re
import socket
from contextlib import contextmanager
from pathlib import Path
from unittest import mock

from django.apps import apps
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings

from financas.models import Categoria, ContaManual, MovimentacaoReserva, PerfilFinanceiro, Transacao

JSON = "application/json"
SENHA = "senha-ficticia-para-testes-11"
RAIZ = Path(__file__).resolve().parents[3]

# Campos que indicariam vínculo com uma instituição financeira real.
CAMPO_BANCARIO = re.compile(
    r"token|credencial|consentimento|consent|agencia|numero_conta|instituicao|"
    r"open_?finance|banco_id|item_id|access",
    re.IGNORECASE,
)
# SDKs conhecidos de agregação bancária e Open Finance.
SDK_BANCARIO = re.compile(r"pluggy|belvo|plaid|open-?finance|openbanking|truelayer|yapily", re.IGNORECASE)


# Variáveis que fazem urllib, httpx e requests passarem por um proxy.
VARIAVEIS_PROXY = ("http_proxy", "https_proxy", "all_proxy", "no_proxy")


def ambiente_sem_proxy():
    """Cópia do ambiente sem proxy, em minúsculas e maiúsculas.

    Com proxy configurado, a conexão iria ao proxy e não ao destino: um proxy
    remoto faria o bloqueio registrar o host errado, e um proxy local (127.0.0.1)
    nem seria bloqueado, abrindo uma saída para a rede externa.
    """
    return {nome: valor for nome, valor in os.environ.items() if nome.lower() not in VARIAVEIS_PROXY}


@contextmanager
def rede_externa_bloqueada():
    """Recusa conexões e resoluções de nome que não sejam locais, sem passar por proxy."""
    tentativas = []
    locais = {"localhost", "127.0.0.1", "::1"}
    conectar = socket.socket.connect
    resolver = socket.getaddrinfo

    def host_de(endereco):
        return endereco[0] if isinstance(endereco, tuple) else endereco

    def conectar_local(sock, endereco):
        if sock.family in (socket.AF_INET, socket.AF_INET6) and host_de(endereco) not in locais:
            tentativas.append(host_de(endereco))
            raise OSError("rede externa bloqueada no teste")
        return conectar(sock, endereco)

    def resolver_local(host, *args, **kwargs):
        if host not in locais and host is not None:
            tentativas.append(host)
            raise socket.gaierror("rede externa bloqueada no teste")
        return resolver(host, *args, **kwargs)

    with mock.patch.dict(os.environ, ambiente_sem_proxy(), clear=True), \
         mock.patch.object(socket.socket, "connect", conectar_local), \
         mock.patch.object(socket, "getaddrinfo", resolver_local):
        yield tentativas


class BloqueioDeRedeTests(TestCase):
    """Garante que o bloqueio pega chamadas reais; sem isso a jornada passaria à toa."""

    def test_bloqueia_e_registra_chamada_http_externa(self):
        import urllib.request

        with rede_externa_bloqueada() as tentativas:
            # Opener novo: o padrão do urlopen fica em cache com os proxies da 1ª chamada.
            with self.assertRaises(OSError):
                urllib.request.build_opener().open("https://api.banco-ficticio.example/contas", timeout=1)
        self.assertEqual(tentativas, ["api.banco-ficticio.example"])

    def test_proxy_do_ambiente_nao_desvia_nem_abre_saida(self):
        import urllib.request

        for proxy in ("http://proxy.corp.example:3128", "http://127.0.0.1:3128"):
            variaveis = {nome: proxy for nome in ("HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy")}
            with self.subTest(proxy=proxy), mock.patch.dict(os.environ, variaveis):
                with rede_externa_bloqueada() as tentativas:
                    with self.assertRaises(OSError):
                        urllib.request.build_opener().open("https://api.banco-ficticio.example/contas", timeout=1)
                self.assertEqual(tentativas, ["api.banco-ficticio.example"])
                self.assertEqual(os.environ["HTTPS_PROXY"], proxy, "o ambiente volta ao normal depois")

    def test_bloqueia_conexao_direta_por_ip(self):
        with rede_externa_bloqueada() as tentativas:
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
                with self.assertRaises(OSError):
                    sock.connect(("203.0.113.10", 443))
        self.assertEqual(tentativas, ["203.0.113.10"])


@override_settings(CHAT_MODO="fixtures", CHAT_OLLAMA_MODELO="")
class JornadaSemRedeExternaTests(TestCase):
    def enviar(self, metodo, url, dados=None):
        return getattr(self.client, metodo)(url, dados or {}, content_type=JSON)

    def test_jornada_completa_funciona_sem_rede_e_grava_no_banco_do_projeto(self):
        with rede_externa_bloqueada() as tentativas:
            cadastro = self.enviar(
                "post", "/api/auth/cadastro", {"username": "clara@exemplo.com", "password": SENHA}
            )
            perfil = self.enviar(
                "put", "/api/perfil", {"nome_exibicao": "Clara Exemplo", "previsibilidade_renda": "fixa"}
            )
            conta = self.enviar(
                "post", "/api/contas", {"nome": "Conta corrente", "tipo": "corrente", "saldo_declarado": "2350.00"}
            )
            categoria = self.enviar(
                "post", "/api/categorias", {"nome": "Moradia", "tipo": "despesa", "essencial": True}
            )
            despesa = self.enviar("post", "/api/transacoes", {
                "tipo": "despesa", "valor": "1200.00", "data": "2026-10-05",
                "categoria_id": categoria.json()["id"], "conta_id": conta.json()["id"],
            })
            reserva = self.enviar("put", "/api/reserva", {"saldo_inicial": "500", "meses_cobertura": 6})
            aporte = self.enviar("post", "/api/reserva/movimentacoes", {
                "tipo": "aporte", "valor": "100.00", "data": "2026-10-10",
            })
            resumo = self.client.get("/api/reserva")
            pergunta = self.enviar(
                "post", "/api/chat/perguntas", {"pergunta": "Como montar uma reserva de emergência?"}
            )

        respostas = {
            "cadastro": cadastro, "perfil": perfil, "conta": conta, "categoria": categoria,
            "despesa": despesa, "reserva": reserva, "aporte": aporte, "resumo": resumo,
            "chat": pergunta,
        }
        for etapa, resposta in respostas.items():
            with self.subTest(etapa=etapa):
                self.assertLess(resposta.status_code, 300, resposta.content[:300])
        self.assertEqual(tentativas, [], "a jornada tentou acessar a rede externa")

        clara = get_user_model().objects.get(username="clara@exemplo.com")
        self.assertTrue(PerfilFinanceiro.objects.filter(usuaria=clara).exists())
        conta_salva = ContaManual.objects.get(usuaria=clara)
        self.assertEqual(str(conta_salva.saldo_declarado), "2350.00")
        self.assertTrue(Categoria.objects.filter(usuaria=clara, nome="Moradia").exists())
        self.assertEqual(Transacao.objects.get(usuaria=clara).conta_id, conta_salva.id)
        self.assertTrue(MovimentacaoReserva.objects.filter(usuaria=clara).exists())
        self.assertEqual(resumo.json()["saldo_declarado"], "600.00")


class SemVinculoBancarioTests(TestCase):
    def test_modelos_do_projeto_nao_guardam_credenciais_ou_vinculos_bancarios(self):
        apps_do_projeto = {"autenticacao", "financas", "comprovantes", "chat"}
        suspeitos = [
            f"{modelo._meta.label}.{campo.name}"
            for modelo in apps.get_models()
            if modelo._meta.app_label in apps_do_projeto
            for campo in modelo._meta.get_fields()
            if CAMPO_BANCARIO.search(campo.name)
        ]
        self.assertEqual(suspeitos, [])

    def test_saldo_da_conta_e_declarado_pela_usuaria(self):
        campos = {campo.name for campo in ContaManual._meta.get_fields()}
        self.assertIn("saldo_declarado", campos)
        self.assertNotIn("saldo", campos - {"saldo_declarado"})

    def test_dependencias_nao_incluem_sdks_de_integracao_bancaria(self):
        arquivos = [
            RAIZ / "apps/api/requirements.txt",
            RAIZ / "packages/ai/pyproject.toml",
            RAIZ / "apps/web/package.json",
        ]
        for arquivo in arquivos:
            with self.subTest(arquivo=arquivo.name):
                texto = arquivo.read_text(encoding="utf-8")
                if arquivo.suffix == ".json":
                    pacote = json.loads(texto)
                    texto = " ".join({**pacote.get("dependencies", {}), **pacote.get("devDependencies", {})})
                self.assertIsNone(SDK_BANCARIO.search(texto))
