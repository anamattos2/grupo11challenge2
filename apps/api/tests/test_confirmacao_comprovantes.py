"""Critérios da prévia editável e confirmação de comprovantes (RF17 / #97)."""
from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch

from django.test import Client
from django.utils import timezone

from comprovantes.extracao import Campo, CamposExtraidos, ExtracaoOut
from comprovantes.models import Comprovante
from financas.models import Categoria, TipoLancamento, Transacao

from .test_comprovantes import BaseComprovantes, URL


class ConfirmacaoTests(BaseComprovantes):
    def setUp(self):
        super().setUp()
        self.categoria = Categoria.objects.create(
            usuaria=self.ana, nome="Alimentação", tipo=TipoLancamento.DESPESA,
        )
        self.dados = {
            "valor": "42.50",
            "data": (timezone.localdate() - timedelta(days=1)).isoformat(),
            "descricao": "Padaria revisada",
            "categoria_id": self.categoria.pk,
        }

    def confirmar(self, id_comprovante, cliente=None, **ajustes):
        return (cliente or self.cliente_ana).post(
            f"{URL}/{id_comprovante}/confirmacao",
            {**self.dados, **ajustes},
            content_type="application/json",
        )

    def test_so_confirma_apos_revisao_e_persiste_os_tres_campos_editados(self):
        recebido = self.enviar().json()
        id_comprovante = recebido["id"]
        leitura = ExtracaoOut(
            comprovante_id=id_comprovante, status="completa", motor="teste",
            campos=CamposExtraidos(
                valor_total=Campo(estado="presente", valor="12.34", trecho="TOTAL 12,34"),
                data=Campo(estado="presente", valor="2026-01-03", trecho="03/01/2026"),
                estabelecimento=Campo(estado="presente", valor="Loja lida", trecho="Loja lida"),
            ),
        )
        with patch("comprovantes.api.extrair", return_value=leitura):
            resposta = self.cliente_ana.post(f"{URL}/{id_comprovante}/extracao")
        self.assertEqual(resposta.status_code, 200)
        self.assertEqual(Transacao.objects.count(), 0)

        confirmada = self.confirmar(id_comprovante)
        self.assertEqual(confirmada.status_code, 201, confirmada.content)
        despesa = Transacao.objects.get()
        self.assertEqual(despesa.usuaria, self.ana)
        self.assertEqual(despesa.valor, Decimal("42.50"))
        self.assertEqual(despesa.data.isoformat(), self.dados["data"])
        self.assertEqual(despesa.descricao, self.dados["descricao"])
        self.assertEqual(despesa.tipo, TipoLancamento.DESPESA)

    def test_reenvio_retorna_a_mesma_despesa_depois_de_excluir_a_imagem(self):
        id_comprovante = self.enviar().json()["id"]
        primeira = self.confirmar(id_comprovante)
        self.assertEqual(primeira.status_code, 201, primeira.content)
        Comprovante.objects.get(pk=id_comprovante).delete()
        repetida = self.confirmar(id_comprovante, valor="99.99")
        self.assertEqual(repetida.status_code, 200, repetida.content)
        self.assertEqual(repetida.json(), primeira.json())
        self.assertEqual(Transacao.objects.count(), 1)

    def test_reenvio_nao_recria_despesa_excluida(self):
        id_comprovante = self.enviar().json()["id"]
        self.assertEqual(self.confirmar(id_comprovante).status_code, 201)
        Transacao.objects.get().delete()
        repetida = self.confirmar(id_comprovante)
        self.assertEqual(repetida.status_code, 409)
        self.assertEqual(repetida.json()["codigo"], "despesa_excluida")
        self.assertFalse(Transacao.objects.exists())

    def test_sinaliza_imagem_ja_confirmada_e_exige_decisao_explicita(self):
        inicial = self.enviar().json()
        self.assertFalse(inicial["duplicacao_provavel"])
        self.assertEqual(self.confirmar(inicial["id"]).status_code, 201)
        repetido = self.enviar().json()
        self.assertTrue(repetido["duplicacao_provavel"])
        conflito = self.confirmar(repetido["id"])
        self.assertEqual((conflito.status_code, conflito.json()["codigo"]), (409, "duplicacao_provavel"))
        self.assertEqual(Transacao.objects.count(), 1)
        self.assertEqual(self.confirmar(repetido["id"], aceitar_duplicacao=True).status_code, 201)
        self.assertEqual(self.confirmar(repetido["id"], aceitar_duplicacao=True).status_code, 200)
        self.assertEqual(Transacao.objects.count(), 2)
        self.assertFalse(self.enviar(cliente=self.cliente_bia).json()["duplicacao_provavel"])

    def test_confirma_apenas_com_sessao_csrf_categoria_e_comprovante_proprios(self):
        id_comprovante = self.enviar().json()["id"]
        self.assertEqual(self.confirmar(id_comprovante, cliente=Client()).status_code, 401)
        sem_csrf = Client(enforce_csrf_checks=True)
        sem_csrf.force_login(self.ana)
        self.assertEqual(self.confirmar(id_comprovante, cliente=sem_csrf).status_code, 403)
        self.assertEqual(self.confirmar(id_comprovante, cliente=self.cliente_bia).status_code, 404)
        categoria_bia = Categoria.objects.create(
            usuaria=self.bia, nome="Alimentação", tipo=TipoLancamento.DESPESA,
        )
        self.assertEqual(self.confirmar(id_comprovante, categoria_id=categoria_bia.id).status_code, 422)
        self.assertEqual(self.confirmar(id_comprovante, descricao="  ").status_code, 422)
        self.assertFalse(Transacao.objects.exists())

    def test_expirado_sem_confirmacao_nao_cria_despesa(self):
        id_comprovante = self.enviar().json()["id"]
        Comprovante.objects.filter(pk=id_comprovante).update(expira_em=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.confirmar(id_comprovante).status_code, 404)
        self.assertFalse(Transacao.objects.exists())
