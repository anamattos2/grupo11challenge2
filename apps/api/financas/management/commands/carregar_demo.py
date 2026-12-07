"""Carga optativa, transacional e sem sobrescrita, com dados exclusivamente fictícios."""
from datetime import date
from decimal import Decimal
import os

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from financas.consultas import somar_meses
from financas.models import (
    Categoria, ContaManual, MovimentacaoReserva, PerfilFinanceiro, ReservaEmergencia, Transacao,
)


class Command(BaseCommand):
    help = 'Cria demo102 uma única vez. Exige DEMO_PASSWORD; não altera usuárias existentes.'

    @transaction.atomic
    def handle(self, *args, **options):
        usuarias = get_user_model().objects
        if usuarias.filter(username__iexact='demo102').exists():
            self.stdout.write('demo102 já existe; nenhum dado ou senha foi alterado.')
            return
        senha = os.environ.get('DEMO_PASSWORD', '')
        if not senha:
            raise CommandError('Defina DEMO_PASSWORD para criar a usuária fictícia.')
        usuaria = get_user_model()(username='demo102')
        try:
            validate_password(senha, usuaria)
        except ValidationError:
            raise CommandError('DEMO_PASSWORD deve atender aos validadores de senha do aplicativo.') from None
        usuaria.set_password(senha)
        usuaria.save()
        PerfilFinanceiro.objects.create(usuaria=usuaria, nome_exibicao='Clara — demonstração fictícia',
                                       previsibilidade_renda='fixa')
        ContaManual.objects.create(usuaria=usuaria, nome='Carteira fictícia', tipo='carteira',
                                   saldo_declarado=Decimal('3000.00'))
        categorias = {
            nome: Categoria.objects.create(usuaria=usuaria, nome=nome, tipo='despesa', essencial=True)
            for nome in ('Moradia fictícia', 'Alimentação fictícia', 'Transporte fictício')
        }
        renda = Categoria.objects.create(usuaria=usuaria, nome='Renda fictícia', tipo='receita')
        hoje = timezone.localdate()
        atual = date(hoje.year, hoje.month, 1)
        # Três meses completos, inclusive em janeiro: média essencial de R$ 2.000,00.
        for recuo in (1, 2, 3):
            mes = somar_meses(atual, -recuo)
            for nome, valor in zip(categorias, ('1000.00', '500.00', '500.00')):
                Transacao.objects.create(usuaria=usuaria, categoria=categorias[nome], tipo='despesa',
                                         valor=Decimal(valor), data=mes, descricao=nome)
        Transacao.objects.create(usuaria=usuaria, categoria=renda, tipo='receita',
                                 valor=Decimal('3000.00'), data=atual, descricao='Renda fictícia do mês')
        Transacao.objects.create(usuaria=usuaria, categoria=categorias['Alimentação fictícia'], tipo='despesa',
                                 valor=Decimal('500.00'), data=atual, descricao='Compra fictícia do mês')
        ReservaEmergencia.objects.create(usuaria=usuaria, saldo_inicial=Decimal('500.00'), meses_cobertura=6)
        for tipo, valor in (('aporte', '200.00'), ('retirada', '100.00')):
            MovimentacaoReserva.objects.create(usuaria=usuaria, tipo=tipo, valor=Decimal(valor), data=atual,
                                               descricao='Movimento fictício da demonstração')
        self.stdout.write(self.style.SUCCESS('demo102 criada com dados fictícios. Senha não exibida.'))
