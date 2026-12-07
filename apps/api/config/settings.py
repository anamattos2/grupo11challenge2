"""Configuração do backend. Segredos e conexões vêm somente do ambiente."""
import os
import math
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent

# Variáveis já definidas no ambiente têm prioridade sobre o arquivo local.
load_dotenv(BASE_DIR.parent.parent / ".env")


def env(nome: str) -> str:
    """Retorna uma variável obrigatória ou interrompe a inicialização."""
    valor = os.environ.get(nome)
    if not valor:
        raise ImproperlyConfigured(f"Variável de ambiente obrigatória ausente: {nome}")
    return valor


def env_lista(nome: str) -> list[str]:
    """Lê uma variável opcional com valores separados por vírgula."""
    return [item.strip() for item in os.environ.get(nome, "").split(",") if item.strip()]


SECRET_KEY = env("DJANGO_SECRET_KEY")
DEBUG = os.environ.get("DJANGO_DEBUG", "false").lower() == "true"
ALLOWED_HOSTS = env_lista("DJANGO_ALLOWED_HOSTS")
CSRF_TRUSTED_ORIGINS = env_lista("DJANGO_CSRF_TRUSTED_ORIGINS")

# Fora do modo de depuração, os cookies só trafegam por HTTPS.
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SECURE = not DEBUG
SESSION_COOKIE_AGE = 8 * 60 * 60

INSTALLED_APPS = [
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "autenticacao",
    "financas",
    "comprovantes",
    "chat.apps.ChatConfig",
]

MIDDLEWARE = [
    # Primeiro: o ID de correlação vale para toda a requisição, inclusive erros (S6-03 / #101).
    "config.observabilidade.CorrelacaoMiddleware",
    "django.middleware.security.SecurityMiddleware",
    # SessionMiddleware com resposta JSON segura se salvar a sessão falhar (S6-03 / #101).
    "config.observabilidade.SessaoSeguraMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
]

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

ROOT_URLCONF = "config.urls"

# Necessário para a página de documentação interativa do Django Ninja.
TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "APP_DIRS": True,
    }
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": env("POSTGRES_DB"),
        "USER": env("POSTGRES_USER"),
        "PASSWORD": env("POSTGRES_PASSWORD"),
        "HOST": os.environ.get("POSTGRES_HOST", "localhost"),
        "PORT": os.environ.get("POSTGRES_PORT", "5432"),
    }
}

LANGUAGE_CODE = "pt-br"
TIME_ZONE = "America/Sao_Paulo"
USE_I18N = True
USE_TZ = True

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Comprovantes por imagem (S5-01 / #95). Pasta privada, fora de qualquer rota estática.
COMPROVANTES_DIR = Path(os.environ.get("COMPROVANTES_DIR", ".runtime/comprovantes"))
if not COMPROVANTES_DIR.is_absolute():  # caminho relativo é sempre a partir da raiz do repositório
    COMPROVANTES_DIR = BASE_DIR.parent.parent / COMPROVANTES_DIR
COMPROVANTES_TAMANHO_MAXIMO_BYTES = int(os.environ.get("COMPROVANTES_TAMANHO_MAXIMO_MB", "5")) * 1024 * 1024
COMPROVANTES_MAXIMO_PIXELS = 40_000_000  # ~40 megapixels: acima disso é provável "bomba de descompressão"
COMPROVANTES_RETENCAO_HORAS = int(os.environ.get("COMPROVANTES_RETENCAO_HORAS", "72"))
COMPROVANTES_ENVIOS_POR_HORA = int(os.environ.get("COMPROVANTES_ENVIOS_POR_HORA", "30"))

# Extração de campos dos comprovantes (S5-02 / #96). "tesseract" roda local; "desligado" responde 503.
COMPROVANTES_OCR_MOTOR = os.environ.get("COMPROVANTES_OCR_MOTOR", "tesseract")
COMPROVANTES_OCR_IDIOMA = os.environ.get("COMPROVANTES_OCR_IDIOMA", "por")
COMPROVANTES_OCR_TEMPO_LIMITE_S = float(os.environ.get("COMPROVANTES_OCR_TEMPO_LIMITE_S", "20"))


# Chat com os agentes (S6-01 / #99). "fixtures" usa dados fictícios, sem Chroma nem Ollama;
# "integrado" lê os dados reais da usuária (BE-06) e busca no índice Chroma.
CHAT_MODO = os.environ.get("CHAT_MODO", "fixtures")
if CHAT_MODO not in ("fixtures", "integrado"):
    raise ImproperlyConfigured("CHAT_MODO deve ser 'fixtures' ou 'integrado'.")
CHAT_CHROMA_DB = os.environ.get("CHAT_CHROMA_DB", "")
CHAT_CHROMA_COLECAO = os.environ.get("CHAT_CHROMA_COLECAO", "")
CHAT_CATALOGO = Path(os.environ.get("CHAT_CATALOGO", BASE_DIR.parent.parent / "knowledge" / "catalogo.json"))
CHAT_OLLAMA_MODELO = os.environ.get("CHAT_OLLAMA_MODELO", "")  # vazio: sem LLM, só regras
try:
    OLLAMA_NUM_PREDICT = int(os.environ.get("OLLAMA_NUM_PREDICT", "384"))
    if not 1 <= OLLAMA_NUM_PREDICT <= 2048:
        raise ValueError
except ValueError:
    raise ImproperlyConfigured("OLLAMA_NUM_PREDICT deve ser inteiro entre 1 e 2048.") from None
try:
    OLLAMA_REQUEST_TIMEOUT = float(os.environ.get("OLLAMA_REQUEST_TIMEOUT", "40"))
    if not math.isfinite(OLLAMA_REQUEST_TIMEOUT) or not 0 < OLLAMA_REQUEST_TIMEOUT <= 300:
        raise ValueError
except ValueError:
    raise ImproperlyConfigured("OLLAMA_REQUEST_TIMEOUT deve ser maior que 0 e até 300 segundos.") from None
CHAT_PRAZO_TOTAL = float(os.environ["CHAT_PRAZO_TOTAL"]) if os.environ.get("CHAT_PRAZO_TOTAL") else None
CHAT_PRAZO_AGENTE = float(os.environ["CHAT_PRAZO_AGENTE"]) if os.environ.get("CHAT_PRAZO_AGENTE") else None
# Memória conversacional (S6-02 / #100), guardada na sessão. Itens e caracteres
# têm teto 5 e 500, os limites de ContextoAutorizado.memoria; inatividade em minutos.
CHAT_MEMORIA_ITENS = int(os.environ.get("CHAT_MEMORIA_ITENS", "5"))
CHAT_MEMORIA_CARACTERES = int(os.environ.get("CHAT_MEMORIA_CARACTERES", "500"))
CHAT_MEMORIA_INATIVIDADE = float(os.environ.get("CHAT_MEMORIA_INATIVIDADE", "30"))

# Logs (S6-03 / #101): toda linha leva o ID de correlação da requisição e passa pelo
# filtro de sanitização (senhas, tokens, CPF, cartões, imagens e bytes viram marcadores).
# O logger "chat" grava uma linha JSON por pergunta, sem pergunta nem resposta.
LOG_LEVEL = os.environ.get("LOG_LEVEL", "INFO").upper()
_LOGGER_DO_PROJETO = {"handlers": ["console"], "level": LOG_LEVEL, "propagate": False}
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "filters": {
        "correlacao": {"()": "config.observabilidade.FiltroCorrelacao"},
        "sanitizar": {"()": "config.observabilidade.FiltroSanitizador"},
    },
    "formatters": {
        "simples": {"format": "%(asctime)s %(levelname)s %(name)s [%(correlation_id)s] %(message)s"},
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "simples",
            "filters": ["correlacao", "sanitizar"],
        },
    },
    "loggers": {
        nome: dict(_LOGGER_DO_PROJETO)
        # finance_ai: avisos de troca do LLM pelas regras (#103), com o mesmo ID e filtro.
        for nome in ("api", "chat", "comprovantes", "financas", "autenticacao", "finance_ai")
    } | {
        # Os erros que o próprio Django registra (ex.: django.request) também passam pela
        # sanitização. Só ERROR: os avisos de 4xx continuam fora do log, como antes.
        "django": {"handlers": ["console"], "level": "ERROR", "propagate": False},
    },
}
