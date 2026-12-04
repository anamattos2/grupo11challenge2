"""Definição da API HTTP do backend financeiro."""
import logging

from django.db import DatabaseError, InterfaceError, OperationalError, connection
from ninja import NinjaAPI, Schema

from autenticacao.api import router as autenticacao_router
from autenticacao.api import sessao
from chat.api import router as chat_router
from comprovantes.api import router as comprovantes_router
from financas.api import contas_router, perfil_router
from financas.api_consultas import consultas_router
from financas.api_reserva import reserva_router
from financas.api_transacoes import categorias_router, transacoes_router

from .observabilidade import correlation_id_atual

logger = logging.getLogger("api")

# Toda rota exige sessão, salvo as marcadas explicitamente com auth=None.
api = NinjaAPI(title="Grupo 11 - API financeira", version="0.1.0", auth=sessao)
api.add_router("/auth", autenticacao_router)
api.add_router("/perfil", perfil_router)
api.add_router("/contas", contas_router)
api.add_router("/categorias", categorias_router)
api.add_router("/transacoes", transacoes_router)
api.add_router("/reserva", reserva_router)
api.add_router("/consultas", consultas_router)
api.add_router("/comprovantes", comprovantes_router)
api.add_router("/chat", chat_router)


def _erro_seguro(request, status: int, codigo: str, detail: str):
    correlation_id = getattr(request, "correlation_id", None) or correlation_id_atual()
    return api.create_response(
        request, {"codigo": codigo, "detail": detail, "correlation_id": correlation_id}, status=status)


def banco_indisponivel(request, erro: DatabaseError):
    """Banco fora do ar ou conexão perdida: 503 sem SQL nem mensagem do driver (S6-03 / #101)."""
    logger.error("banco indisponivel metodo=%s rota=%s erro=%s",
                 request.method, request.path, type(erro).__name__, exc_info=erro)
    return _erro_seguro(request, 503, "banco_indisponivel",
                        "O serviço está temporariamente indisponível. Tente de novo em instantes.")


api.add_exception_handler(OperationalError, banco_indisponivel)
api.add_exception_handler(InterfaceError, banco_indisponivel)


@api.exception_handler(Exception)
def erro_inesperado(request, erro: Exception):
    """Qualquer exceção não tratada vira 500 com o ID de correlação, sem detalhes internos.

    Os erros previstos (401, 403, 404, 422, 429...) continuam com os handlers do
    Django Ninja; este só pega o que escapou deles.
    """
    logger.error("erro inesperado metodo=%s rota=%s erro=%s",
                 request.method, request.path, type(erro).__name__, exc_info=erro)
    return _erro_seguro(request, 500, "erro_interno",
                        "Não foi possível concluir a operação. Se o problema continuar, "
                        "informe o código de rastreio ao suporte.")


class HealthOut(Schema):
    status: str
    database: str


@api.get(
    "/health",
    response={200: HealthOut, 503: HealthOut},
    tags=["operação"],
    auth=None,
)
def health(request):
    """Informa se a API está no ar e consegue consultar o PostgreSQL."""
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
    except DatabaseError:
        return 503, {"status": "indisponivel", "database": "erro"}
    return 200, {"status": "ok", "database": "ok"}
