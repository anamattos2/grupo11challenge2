"""Matriz de falhas da extração de comprovantes e avaliação por campo (S5-04 / #98).

Cada classe cobre uma linha da tabela de falhas em
``docs/arquitetura/avaliacao-comprovantes.md``. Todos os dados são fictícios.
"""
from io import StringIO
import json
from pathlib import Path
import tempfile
from unittest import mock, skipUnless

from django.apps import apps
from django.conf import settings
from django.core.management import CommandError, call_command
from django.test import Client, SimpleTestCase, override_settings

from comprovantes.avaliacao import CAMPOS, comparar_campo, imagem_do_caso, metricas, recibo_em_imagem
from comprovantes.extracao import OCRIndisponivel
from comprovantes.models import Comprovante

from .test_comprovantes import URL, BaseComprovantes
from .test_extracao_comprovantes import RECIBO, MotorFixo, _tesseract_com_portugues, leitura

CASOS = Path(settings.BASE_DIR).parent.parent / "evaluations" / "comprovantes" / "casos.json"
COM_TESSERACT = skipUnless(_tesseract_com_portugues(), "Tesseract com idioma 'por' não está instalado")


def contagem_de_registros():
    return {m._meta.label: m.objects.count() for m in apps.get_models()}


class BaseFalhas(BaseComprovantes):
    def enviar_recibo(self, linhas=RECIBO, cliente=None, **degradacao):
        resposta = self.enviar(cliente=cliente, conteudo=recibo_em_imagem(linhas, **degradacao), tipo="image/png")
        self.assertEqual(resposta.status_code, 201, resposta.content)
        return resposta.json()["id"]

    def extrair(self, comprovante_id, cliente=None, motor=None):
        if motor is None:
            return (cliente or self.cliente_ana).post(f"{URL}/{comprovante_id}/extracao")
        with mock.patch("comprovantes.extracao.motor_configurado", return_value=motor):
            return (cliente or self.cliente_ana).post(f"{URL}/{comprovante_id}/extracao")


class IlegivelTests(BaseFalhas):
    def test_leitura_ilegivel_orienta_nova_foto_sem_campos(self):
        comprovante = self.enviar_recibo()
        corpo = self.extrair(comprovante, motor=MotorFixo(leitura("x", confianca=20.0))).json()

        self.assertEqual(corpo["status"], "ilegivel")
        self.assertTrue(all(corpo["campos"][c]["estado"] == "ausente" for c in CAMPOS))
        self.assertIn("foto mais nítida", corpo["avisos"][0])

    @COM_TESSERACT
    def test_ruido_e_desfoque_forte_com_ocr_real_nao_inventam(self):
        for degradacao in ({"ruido": True}, {"borrar": 4.5}):
            with self.subTest(**degradacao):
                corpo = self.extrair(self.enviar_recibo(**degradacao)).json()
                self.assertIn(corpo["status"], ("ilegivel", "parcial"))
                self.assertFalse([c for c in CAMPOS if corpo["campos"][c]["estado"] == "presente"
                                  and corpo["campos"][c]["valor"] not in ("19.40", "2026-10-03")])


class MultiplosValoresTests(BaseFalhas):
    def test_dois_totais_viram_candidatos_e_nada_e_escolhido(self):
        motor = MotorFixo(leitura(*RECIBO[:7], "TOTAL R$ 19,40", "VALOR TOTAL R$ 21,00"))
        campo = self.extrair(self.enviar_recibo(), motor=motor).json()["campos"]["valor_total"]

        self.assertEqual(campo["estado"], "ambiguo")
        self.assertIsNone(campo["valor"])
        self.assertEqual(sorted(campo["candidatos"]), ["19.40", "21.00"])

    def test_subtotal_desconto_e_troco_nao_sao_o_total(self):
        motor = MotorFixo(leitura(*RECIBO[:7], "SUBTOTAL R$ 24,40", "DESCONTO R$ 5,00", "TOTAL R$ 19,40",
                                  "TROCO R$ 0,60"))
        campo = self.extrair(self.enviar_recibo(), motor=motor).json()["campos"]["valor_total"]

        self.assertEqual((campo["estado"], campo["valor"]), ("presente", "19.40"))


class DataAusenteTests(BaseFalhas):
    def test_sem_data_fica_ausente_e_pede_conferencia(self):
        sem_data = [linha for linha in RECIBO if not linha.startswith("03/10")]
        corpo = self.extrair(self.enviar_recibo(), motor=MotorFixo(leitura(*sem_data))).json()

        self.assertEqual(corpo["status"], "parcial")
        self.assertEqual(corpo["campos"]["data"]["estado"], "ausente")
        self.assertEqual(corpo["campos"]["valor_total"]["valor"], "19.40")
        self.assertTrue(corpo["avisos"])

    def test_so_data_de_impressao_nao_vira_data_da_compra(self):
        linhas = [("Impresso em 03/10/2026" if l.startswith("03/10") else l) for l in RECIBO]
        campo = self.extrair(self.enviar_recibo(), motor=MotorFixo(leitura(*linhas))).json()["campos"]["data"]

        self.assertNotEqual(campo["estado"], "presente")


class DuplicacaoTests(BaseFalhas):
    """Hoje a duplicação é detectável (mesmo sha256), mas não é bloqueada: a prévia (#97) deve avisar."""

    def test_mesma_imagem_duas_vezes_gera_dois_comprovantes_com_o_mesmo_hash(self):
        conteudo = recibo_em_imagem(RECIBO)
        primeiro = self.enviar(conteudo=conteudo, tipo="image/png")
        segundo = self.enviar(conteudo=conteudo, tipo="image/png")

        self.assertEqual((primeiro.status_code, segundo.status_code), (201, 201))
        self.assertNotEqual(primeiro.json()["id"], segundo.json()["id"])
        hashes = set(Comprovante.objects.filter(usuaria=self.ana).values_list("sha256", flat=True))
        self.assertEqual(len(hashes), 1)

    def test_duplicata_nao_cria_despesa(self):
        conteudo = recibo_em_imagem(RECIBO)
        antes = contagem_de_registros()
        ids = [self.enviar(conteudo=conteudo, tipo="image/png").json()["id"] for _ in range(2)]
        motor = MotorFixo(leitura(*RECIBO))
        for comprovante in ids:
            self.assertEqual(self.extrair(comprovante, motor=motor).status_code, 200)

        depois = contagem_de_registros()
        self.assertEqual(depois.pop("comprovantes.Comprovante") - antes.pop("comprovantes.Comprovante"), 2)
        self.assertEqual(depois, antes)  # nenhuma transação nem outro registro


class ArquivoInvalidoTests(BaseFalhas):
    def test_arquivos_invalidos_sao_recusados_sem_registro_nem_arquivo(self):
        png = recibo_em_imagem(RECIBO)
        casos = {
            "texto com extensão de imagem": (b"isto nao e uma imagem", 415, "formato_nao_suportado"),
            "PDF": (b"%PDF-1.4\n%fake\n", 415, "formato_nao_suportado"),
            "PNG truncado": (png[: len(png) // 3], 400, "imagem_invalida"),
            "arquivo vazio": (b"", 400, "arquivo_vazio"),
        }
        for nome, (conteudo, status, codigo) in casos.items():
            with self.subTest(nome=nome):
                resposta = self.enviar(conteudo=conteudo, tipo="image/png")
                self.assertEqual(resposta.status_code, status, resposta.content)
                self.assertEqual(resposta.json()["codigo"], codigo)
        self.assertFalse(Comprovante.objects.exists())
        self.assertEqual(self.arquivos_na_pasta(), [])

    @override_settings(COMPROVANTES_TAMANHO_MAXIMO_BYTES=1024)
    def test_arquivo_grande_demais_e_recusado_antes_de_ler(self):
        resposta = self.enviar(conteudo=recibo_em_imagem(RECIBO), tipo="image/png")

        self.assertEqual(resposta.status_code, 413)
        self.assertFalse(Comprovante.objects.exists())


class PermissaoTests(BaseFalhas):
    def test_outra_usuaria_nao_extrai_nem_le_a_imagem(self):
        comprovante = self.enviar_recibo()
        motor = mock.Mock()

        resposta = self.extrair(comprovante, cliente=self.cliente_bia, motor=motor)

        self.assertEqual(resposta.status_code, 404)
        motor.ler.assert_not_called()

    def test_sem_sessao_nao_envia_nem_extrai(self):
        comprovante = self.enviar_recibo()
        anonimo = Client()

        self.assertIn(anonimo.post(URL, {}).status_code, (401, 403))
        self.assertIn(anonimo.post(f"{URL}/{comprovante}/extracao").status_code, (401, 403))


class FalhaDoModeloTests(BaseFalhas):
    def test_ocr_indisponivel_responde_503_com_codigo_e_sem_campos(self):
        comprovante = self.enviar_recibo()
        antes = contagem_de_registros()
        for codigo in ("ocr_nao_instalado", "ocr_tempo_esgotado", "ocr_falhou", "ocr_desligado"):
            with self.subTest(codigo=codigo):
                motor = mock.Mock(nome="tesseract")
                motor.ler.side_effect = OCRIndisponivel(codigo)
                resposta = self.extrair(comprovante, motor=motor)
                self.assertEqual(resposta.status_code, 503)
                self.assertEqual(resposta.json()["codigo"], codigo)
                self.assertNotIn("campos", resposta.json())
        self.assertEqual(contagem_de_registros(), antes)

    @override_settings(COMPROVANTES_OCR_MOTOR="desligado")
    def test_motor_desligado_pela_configuracao(self):
        resposta = self.extrair(self.enviar_recibo())

        self.assertEqual((resposta.status_code, resposta.json()["codigo"]), (503, "ocr_desligado"))


# --------------------------------------------------------------------------
# Conjunto identificado e métricas por campo
# --------------------------------------------------------------------------


class ConjuntoDeCasosTests(SimpleTestCase):
    def test_conjunto_e_identificado_e_coerente(self):
        conjunto = json.loads(CASOS.read_text(encoding="utf-8"))
        ids = [caso["id"] for caso in conjunto["casos"]]

        self.assertRegex(conjunto["versao"], r"^\d+\.\d+\.\d+$")
        self.assertEqual(len(ids), len(set(ids)))
        self.assertGreaterEqual(len(ids), 30)
        for caso in conjunto["casos"]:
            with self.subTest(caso=caso["id"]):
                campos = caso["gabarito"]["campos"]
                self.assertEqual(set(campos), set(CAMPOS))
                for gabarito in campos.values():
                    self.assertIn(gabarito["esperado"], ("presente", "ausente", "ambiguo"))
                    self.assertEqual("valor" in gabarito, gabarito["esperado"] == "presente")
                todos_presentes = all(g["esperado"] == "presente" for g in campos.values())
                if caso["gabarito"]["status"] == "completa":
                    self.assertTrue(todos_presentes)
                self.assertTrue(imagem_do_caso(caso).startswith(b"\x89PNG"))

    def test_categorias_cobrem_a_matriz_de_falhas(self):
        categorias = {caso["categoria"] for caso in json.loads(CASOS.read_text(encoding="utf-8"))["casos"]}

        self.assertLessEqual({"nitido", "degradado", "multiplos_valores", "data_ausente", "ilegivel"}, categorias)


class ComparacaoTests(SimpleTestCase):
    def test_classes(self):
        presente = {"esperado": "presente", "valor": "19.40"}
        casos = [
            ("valor_total", {"estado": "presente", "valor": "19.40"}, presente, "certo"),
            ("valor_total", {"estado": "presente", "valor": "19.49"}, presente, "errado"),
            ("valor_total", {"estado": "ambiguo"}, presente, "nao_lido"),
            ("valor_total", {"estado": "presente", "valor": "19.40"}, {"esperado": "ambiguo"}, "errado"),
            ("valor_total", {"estado": "ambiguo"}, {"esperado": "ambiguo"}, "estado_certo"),
            ("data", {"estado": "ausente"}, {"esperado": "ausente"}, "estado_certo"),
            ("estabelecimento", {"estado": "presente", "valor": "PADARIA PAQ QUENTE LTDA"},
             {"esperado": "presente", "valor": "PADARIA PAO QUENTE LTDA"}, "aproximado"),
            ("estabelecimento", {"estado": "presente", "valor": "OUTRA LOJA"},
             {"esperado": "presente", "valor": "PADARIA PAO QUENTE LTDA"}, "errado"),
        ]
        for nome, lido, gabarito, esperado in casos:
            with self.subTest(lido=lido, gabarito=gabarito):
                self.assertEqual(comparar_campo(nome, lido, gabarito), esperado)

    def test_metricas(self):
        def resultado(classe, esperado="presente"):
            return {"status_certo": classe != "errado",
                    "campos": {c: {"classe": classe, "esperado": esperado} for c in CAMPOS}}

        m = metricas([resultado("certo"), resultado("certo"), resultado("nao_lido"), resultado("errado"),
                      resultado("estado_certo", "ambiguo")])
        valor = m["campos"]["valor_total"]

        self.assertEqual(valor["cobertura"], 0.5)  # 2 certos de 4 que existiam
        self.assertEqual(valor["precisao"], round(2 / 3, 4))  # 2 certos de 3 devolvidos
        self.assertEqual(valor["taxa_erro_grave"], round(1 / 3, 4))
        self.assertEqual(valor["abstencao_correta"], 1.0)
        self.assertEqual(m["status_correto"], 0.8)


@COM_TESSERACT
class AvaliacaoComOCRRealTests(SimpleTestCase):
    """Roda o comando num recorte do conjunto: nítidos, múltiplos valores e datas."""

    def test_recorte_sem_erro_grave(self):
        conjunto = json.loads(CASOS.read_text(encoding="utf-8"))
        conjunto["casos"] = [c for c in conjunto["casos"]
                             if c["categoria"] in ("nitido", "multiplos_valores", "data_ausente")]
        with tempfile.TemporaryDirectory() as pasta:
            casos, saida = Path(pasta) / "casos.json", Path(pasta) / "resultado.json"
            casos.write_text(json.dumps(conjunto), encoding="utf-8")
            call_command("avaliar_comprovantes", casos=casos, saida=saida, minimo_precisao=1.0, stdout=StringIO())
            relatorio = json.loads(saida.read_text(encoding="utf-8"))

        for nome, campo in relatorio["metricas"]["campos"].items():
            with self.subTest(campo=nome):
                self.assertEqual(campo["taxa_erro_grave"], 0.0)
        self.assertEqual(relatorio["metricas"]["casos"], len(conjunto["casos"]))

    def test_minimo_de_precisao_falha_o_comando(self):
        relatorio_ruim = {"casos": 1, "status_correto": 1.0, "campos": {
            c: {"precisao": 0.5, "cobertura": 1.0, "taxa_erro_grave": 0.5, "abstencao_correta": None, "classes": {}}
            for c in CAMPOS}}
        conjunto = json.loads(CASOS.read_text(encoding="utf-8"))
        conjunto["casos"] = conjunto["casos"][:1]
        with tempfile.TemporaryDirectory() as pasta:
            casos = Path(pasta) / "casos.json"
            casos.write_text(json.dumps(conjunto), encoding="utf-8")
            with mock.patch("comprovantes.management.commands.avaliar_comprovantes.metricas",
                            return_value=relatorio_ruim), self.assertRaises(CommandError):
                call_command("avaliar_comprovantes", casos=casos, minimo_precisao=0.9, stdout=StringIO())


@COM_TESSERACT
class DemonstracaoMultimodalTests(BaseComprovantes):
    def test_demo_passa_em_todos_os_cenarios_e_nao_grava_nada(self):
        from django.contrib.auth import get_user_model

        antes = contagem_de_registros()
        with tempfile.TemporaryDirectory() as pasta:
            saida = Path(pasta) / "demo.json"
            call_command("demonstrar_multimodal", saida=saida, stdout=StringIO())
            registros = json.loads(saida.read_text(encoding="utf-8"))

        self.assertEqual({r["modalidade"] for r in registros}, {"texto", "imagem"})
        self.assertEqual([r["cenario"] for r in registros if not r["ok"]], [])
        self.assertEqual(contagem_de_registros(), antes)
        self.assertFalse(get_user_model().objects.filter(username__startswith="demo-").exists())
