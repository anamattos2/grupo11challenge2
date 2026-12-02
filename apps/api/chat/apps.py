from django.apps import AppConfig
from django.conf import settings


class ChatConfig(AppConfig):
    name = "chat"

    def ready(self):
        # No modo integrado, carrega o modelo de embeddings em segundo plano para que a
        # primeira pergunta não estoure o prazo da Research (os pesos levam alguns segundos).
        if settings.CHAT_MODO == "integrado":
            from .servico import aquecer_busca

            aquecer_busca()
