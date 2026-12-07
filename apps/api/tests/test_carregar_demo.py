from datetime import date
from decimal import Decimal
from io import StringIO
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase

from financas.consultas import resumir_reserva
from financas.models import Transacao


class CarregarDemoTests(TestCase):
    @patch.dict('os.environ', {'DEMO_PASSWORD': 'Senha-ficticia-forte-102!'})
    @patch('django.utils.timezone.localdate', return_value=date(2027, 1, 3))
    def test_carga_cruza_o_ano_e_repeticao_preserva_edicoes_e_senha(self, _hoje):
        saida = StringIO()
        call_command('carregar_demo', stdout=saida)
        usuaria = get_user_model().objects.get(username='demo102')
        resumo = resumir_reserva(usuaria)
        self.assertEqual(resumo['estado'], 'calculado')
        self.assertEqual(resumo['despesas_essenciais_mensais'], Decimal('2000.00'))
        self.assertEqual(resumo['meta'], Decimal('12000.00'))
        self.assertEqual(resumo['saldo_declarado'], Decimal('600.00'))
        self.assertEqual(resumo['periodo']['meses_com_registro'], 3)
        self.assertEqual(Transacao.objects.count(), 11)
        transacao = Transacao.objects.first()
        Transacao.objects.filter(pk=transacao.pk).update(descricao='Editada manualmente')
        senha = usuaria.password
        with patch.dict('os.environ', {'DEMO_PASSWORD': 'Outra-senha-ficticia-102!'}):
            call_command('carregar_demo', stdout=saida)
        transacao.refresh_from_db()
        usuaria.refresh_from_db()
        self.assertEqual(transacao.descricao, 'Editada manualmente')
        self.assertEqual(usuaria.password, senha)
        self.assertEqual(Transacao.objects.count(), 11)
        self.assertNotIn('Senha-ficticia-forte', saida.getvalue())

    @patch.dict('os.environ', {'DEMO_PASSWORD': ''})
    def test_sem_senha_nao_cria_usuaria(self):
        with self.assertRaises(CommandError):
            call_command('carregar_demo')
        self.assertFalse(get_user_model().objects.exists())

    @patch.dict('os.environ', {'DEMO_PASSWORD': 'Senha-ficticia-forte-102!'})
    @patch('financas.models.Transacao.objects.create', side_effect=RuntimeError('falha simulada'))
    def test_falha_intermediaria_reverte_toda_carga(self, _criar):
        with self.assertRaises(RuntimeError):
            call_command('carregar_demo')
        self.assertFalse(get_user_model().objects.exists())
