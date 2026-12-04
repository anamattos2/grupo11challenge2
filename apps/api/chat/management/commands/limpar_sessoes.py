"""Apaga sessões vencidas e a memória do chat expirada (S6-02 / #100).

Uso: ``python manage.py limpar_sessoes [--simular]``. Deve rodar periodicamente
(cron ou agendador da implantação), por exemplo a cada 15 minutos.

1. Sessões com ``expire_date`` no passado são apagadas de ``django_session``
   (o mesmo que o ``clearsessions`` do Django). Com elas some a memória do chat.
2. Nas sessões ainda válidas, a memória do chat sem perguntas há mais que
   ``CHAT_MEMORIA_INATIVIDADE`` é removida, sem mudar o prazo da sessão.

Assim, o texto das respostas (que pode ter valores financeiros) não fica no
banco depois de expirar, mesmo que a usuária não volte ao chat.
"""
from django.contrib.sessions.backends.db import SessionStore
from django.contrib.sessions.models import Session
from django.core.management.base import BaseCommand
from django.utils import timezone

from chat.memoria import CHAVE_SESSAO, vencida


class Command(BaseCommand):
    help = "Apaga sessões vencidas e a memória do chat expirada por inatividade."

    def add_arguments(self, parser):
        parser.add_argument("--simular", action="store_true", help="Só conta, sem apagar nada.")

    def handle(self, *args, simular=False, **options):
        agora = timezone.now()
        vencidas = Session.objects.filter(expire_date__lte=agora)
        total_vencidas = vencidas.count()
        if not simular:
            vencidas.delete()

        codificador = SessionStore()
        memorias = 0
        for sessao in Session.objects.filter(expire_date__gt=agora).iterator():
            try:
                dados = sessao.get_decoded()
            except Exception:  # noqa: BLE001 - sessão ilegível: o Django a trata como vazia
                continue
            if CHAVE_SESSAO not in dados or not vencida(dados[CHAVE_SESSAO], agora):
                continue
            memorias += 1
            if not simular:
                del dados[CHAVE_SESSAO]
                # Grava só os dados: SessionStore.save() renovaria o prazo da sessão.
                sessao.session_data = codificador.encode(dados)
                sessao.save(update_fields=["session_data"])

        acao = "Seriam apagadas" if simular else "Apagadas"
        self.stdout.write(f"{acao}: {total_vencidas} sessão(ões) vencida(s), "
                          f"{memorias} memória(s) do chat expirada(s).")
