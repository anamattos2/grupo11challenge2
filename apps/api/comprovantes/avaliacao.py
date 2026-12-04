"""Avaliação da extração de comprovantes com imagens fictícias (S5-04 / #98).

Usado pelos comandos ``avaliar_comprovantes`` (métricas por campo) e
``demonstrar_multimodal`` (demonstração texto + imagem). Nada aqui é usado pelas
rotas: são ferramentas de avaliação.

- ``recibo_em_imagem`` desenha um comprovante fictício (texto em fonte mono) e
  aplica degradações: desfoque, rotação e baixo contraste.
- ``comparar_campo`` confronta o que a extração devolveu com o gabarito.
- ``metricas`` resume as comparações por campo.

Gabarito de um campo: ``{"esperado": "presente", "valor": "19.40"}``,
``{"esperado": "ausente"}`` ou ``{"esperado": "ambiguo"}``. ``ambiguo`` quer dizer
que o comprovante tem mais de uma leitura possível (dois totais, por exemplo) e a
resposta certa é não escolher.
"""
from __future__ import annotations

from collections import Counter
from difflib import SequenceMatcher
from io import BytesIO
from pathlib import Path
from typing import Any, Iterable

from PIL import Image, ImageDraw, ImageFilter, ImageFont

CAMPOS = ("valor_total", "data", "estabelecimento")
FONTES = (
    "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",  # Linux (CI)
    "/System/Library/Fonts/Menlo.ttc",  # macOS
    "C:/Windows/Fonts/consola.ttf",  # Windows
)
#: Nome do estabelecimento é cópia literal do OCR e editável na prévia: uma letra
#: trocada conta como "aproximado", não como erro (ver extracao-comprovantes.md).
SIMILARIDADE_NOME = 0.85


def _fonte(tamanho: int = 28):
    for caminho in FONTES:
        if Path(caminho).exists():
            try:
                return ImageFont.truetype(caminho, tamanho)
            except OSError:
                continue
    return ImageFont.load_default(tamanho)


def recibo_em_imagem(linhas: Iterable[str], *, borrar: float = 0.0, girar: float = 0.0,
                     contraste: float = 1.0, ruido: bool = False) -> bytes:
    """PNG de um comprovante fictício. ``ruido=True`` gera só ruído (ilegível)."""
    linhas = list(linhas)
    if ruido:
        figura = Image.effect_noise((600, 800), 120).convert("L")
    else:
        fonte = _fonte()
        figura = Image.new("L", (760, 70 + 44 * max(len(linhas), 1)), 255)
        desenho = ImageDraw.Draw(figura)
        for i, linha in enumerate(linhas):
            desenho.text((30, 30 + 44 * i), linha, font=fonte, fill=int(255 * (1 - contraste)))
    if girar:
        figura = figura.rotate(girar, expand=True, fillcolor=255)
    if borrar:
        figura = figura.filter(ImageFilter.GaussianBlur(borrar))
    saida = BytesIO()
    figura.convert("RGB").save(saida, format="PNG")
    return saida.getvalue()


def imagem_do_caso(caso: dict[str, Any]) -> bytes:
    return recibo_em_imagem(caso.get("linhas", []), **caso.get("degradacao", {}))


def comparar_campo(nome: str, lido: dict[str, Any], gabarito: dict[str, Any]) -> str:
    """Classifica a leitura de um campo.

    - ``certo``: presente com o valor do gabarito;
    - ``aproximado``: estabelecimento presente com nome parecido (≥ 0,85);
    - ``estado_certo``: ausente/ambíguo como o gabarito manda (não escolheu nada);
    - ``nao_lido``: o campo existia, mas veio ausente ou ambíguo (a usuária preenche);
    - ``errado``: presente com valor diferente do gabarito, ou presente quando o
      gabarito manda não escolher. É o erro grave: um valor inventado ou trocado.
    """
    esperado, estado = gabarito["esperado"], lido.get("estado")
    if estado == "presente":
        if esperado != "presente":
            return "errado"
        if lido.get("valor") == gabarito["valor"]:
            return "certo"
        if nome == "estabelecimento" and SequenceMatcher(
                None, lido.get("valor") or "", gabarito["valor"]).ratio() >= SIMILARIDADE_NOME:
            return "aproximado"
        return "errado"
    if esperado == "presente":
        return "nao_lido"
    return "estado_certo" if estado == esperado else "nao_lido"


def _razao(parte: int, todo: int) -> float | None:
    return round(parte / todo, 4) if todo else None


def metricas(resultados: list[dict[str, Any]]) -> dict[str, Any]:
    """Métricas por campo a partir de ``[{"campos": {nome: classe}, "status_certo": bool}, ...]``.

    - ``cobertura``: dos campos que existiam, quantos vieram presentes e certos (ou aproximados);
    - ``precisao``: dos campos devolvidos como presentes, quantos estavam certos (ou aproximados);
    - ``taxa_erro_grave``: dos campos devolvidos como presentes, quantos estavam errados;
    - ``abstencao_correta``: dos campos que não deviam ser escolhidos, quantos não foram.
    """
    por_campo = {}
    for nome in CAMPOS:
        classes = Counter(r["campos"][nome]["classe"] for r in resultados)
        esperados_presentes = sum(1 for r in resultados if r["campos"][nome]["esperado"] == "presente")
        nao_escolher = len(resultados) - esperados_presentes
        devolvidos = classes["certo"] + classes["aproximado"] + classes["errado"]
        acertos = classes["certo"] + classes["aproximado"]
        por_campo[nome] = {
            "casos": len(resultados),
            "classes": dict(sorted(classes.items())),
            "cobertura": _razao(acertos, esperados_presentes),
            "precisao": _razao(acertos, devolvidos),
            "taxa_erro_grave": _razao(classes["errado"], devolvidos),
            "abstencao_correta": _razao(classes["estado_certo"], nao_escolher),
        }
    return {
        "casos": len(resultados),
        "status_correto": _razao(sum(1 for r in resultados if r["status_certo"]), len(resultados)),
        "campos": por_campo,
    }
