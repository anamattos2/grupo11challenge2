"""Rotas de sessão da API. A autenticação é interna e não envolve bancos."""
from typing import Any

from django.contrib.auth import authenticate, get_user_model, login, logout
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.middleware.csrf import get_token
from ninja import Field, Router, Schema
from ninja.errors import HttpError
from ninja.security import SessionAuth
from ninja.utils import check_csrf
from pydantic import ConfigDict

# Exige sessão válida e, em métodos de escrita, token CSRF.
sessao = SessionAuth()

router = Router(tags=["autenticação"])


class CredenciaisIn(Schema):
    username: str = Field(min_length=1, max_length=150)
    password: str = Field(min_length=1, max_length=4096)


class CadastroIn(Schema):
    # Recusa campos como is_staff em vez de ignorá-los em silêncio.
    model_config = ConfigDict(extra="forbid")

    username: str = Field(min_length=1, max_length=150, examples=["clara@exemplo.com"])
    password: str = Field(min_length=1, max_length=4096)


class UsuariaOut(Schema):
    id: int
    username: str


class CsrfOut(Schema):
    csrf_token: str


class ErroOut(Schema):
    detail: str


class ErroValidacaoOut(Schema):
    detail: list[dict[str, Any]]


USERNAME_EM_USO = {"detail": "Este nome de usuário já está em uso."}
# Índice da migração 0001 (sem diferenciar caixa) e a restrição do texto exato do Django.
RESTRICOES_USERNAME = ("auth_user_username_lower_unico", "auth_user_username_key")


def viola_username_unico(erro: IntegrityError) -> bool:
    """Se o erro veio de uma das restrições de nome de usuária único."""
    diagnostico = getattr(erro.__cause__, "diag", None)
    restricao = getattr(diagnostico, "constraint_name", None)
    if restricao is not None:
        return restricao in RESTRICOES_USERNAME
    # Sem diagnóstico (SQLite), a mensagem cita o índice ou a coluna.
    texto = str(erro)
    return any(nome in texto for nome in RESTRICOES_USERNAME) or "auth_user.username" in texto


def _erro_campo(campo: str, tipo: str, mensagens: list[str]) -> dict[str, Any]:
    """Mesmo formato dos erros 422 do Django Ninja, sem repetir o valor enviado."""
    return {"type": tipo, "loc": ["body", "dados", campo], "msg": " ".join(mensagens)}


@router.get("/csrf", response=CsrfOut, auth=None)
def obter_csrf(request):
    """Entrega o token CSRF exigido no login e nas demais escritas."""
    return {"csrf_token": get_token(request)}


@router.post("/login", response={200: UsuariaOut, 401: ErroOut}, auth=None)
def entrar(request, credenciais: CredenciaisIn):
    """Abre a sessão. A resposta não revela se o usuário existe."""
    # Rota pública: sem autenticador, o CSRF precisa ser conferido aqui.
    if check_csrf(request):
        raise HttpError(403, "CSRF check Failed")

    usuaria = authenticate(
        request,
        username=credenciais.username,
        password=credenciais.password,
    )
    if usuaria is None:
        return 401, {"detail": "Usuário ou senha inválidos."}

    login(request, usuaria)
    return 200, usuaria


@router.post(
    "/cadastro",
    response={201: UsuariaOut, 409: ErroOut, 422: ErroValidacaoOut},
    auth=None,
)
def cadastrar(request, dados: CadastroIn):
    """Cria uma usuária comum e já abre a sessão dela.

    A senha passa pelos validadores do Django (``AUTH_PASSWORD_VALIDATORS``).
    O nome de usuário é único sem diferenciar maiúsculas e minúsculas.
    """
    # Rota pública: sem autenticador, o CSRF precisa ser conferido aqui.
    if check_csrf(request):
        raise HttpError(403, "CSRF check Failed")

    Usuaria = get_user_model()
    usuaria = Usuaria(username=Usuaria.normalize_username(dados.username.strip()))
    erros = []
    try:
        usuaria.full_clean(exclude=["password"], validate_unique=False)
    except ValidationError as erro:
        for campo, mensagens in erro.message_dict.items():
            erros.append(_erro_campo(campo, f"{campo}_invalido", mensagens))
    # Atalho para a resposta comum; quem garante a unicidade é o índice do banco.
    if not erros and Usuaria.objects.filter(username__iexact=usuaria.username).exists():
        return 409, USERNAME_EM_USO
    try:
        validate_password(dados.password, usuaria)
    except ValidationError as erro:
        erros.append(_erro_campo("password", "senha_invalida", erro.messages))
    if erros:
        return 422, {"detail": erros}

    usuaria.set_password(dados.password)
    try:
        with transaction.atomic():
            usuaria.save()
    except IntegrityError as erro:
        # Cadastro simultâneo com o mesmo nome (em qualquer caixa): o banco recusa.
        if viola_username_unico(erro):
            return 409, USERNAME_EM_USO
        raise
    login(request, usuaria)
    return 201, usuaria


@router.post("/logout", response={204: None})
def sair(request):
    """Encerra a sessão atual e apaga seus dados no servidor."""
    logout(request)
    return 204, None


@router.get("/me", response=UsuariaOut)
def usuaria_atual(request):
    """Retorna a usuária identificada pela sessão."""
    return request.auth
