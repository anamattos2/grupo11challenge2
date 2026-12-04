"""Mede a extração de comprovantes por campo num conjunto identificado (S5-04 / #98).

Uso::

    python manage.py avaliar_comprovantes                       # resumo na tela
    python manage.py avaliar_comprovantes --saida resultado.json  # e o JSON completo
    python manage.py avaliar_comprovantes --minimo-precisao 0.95  # falha (código 1) abaixo do mínimo

O conjunto padrão é ``evaluations/comprovantes/casos.json``: comprovantes
fictícios que viram imagem na hora (``comprovantes.avaliacao``). Cada caso passa
pelo mesmo caminho da rota de extração (OCR configurado + interpretação), sem
banco, sem upload e sem gravar nada além do ``--saida``. O texto lido não é
impresso: o resultado traz só estados, valores normalizados e a classe de cada
campo (certo, aproximado, estado certo, não lido, errado).
"""
import json
from pathlib import Path
import platform

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from comprovantes.avaliacao import CAMPOS, comparar_campo, imagem_do_caso, metricas
from comprovantes.extracao import OCRIndisponivel, motor_configurado
from comprovantes.extracao.interpretacao import interpretar

CASOS_PADRAO = Path(settings.BASE_DIR).parent.parent / "evaluations" / "comprovantes" / "casos.json"


def _versao_do_motor(motor) -> str:
    if motor.nome != "tesseract":
        return motor.nome
    try:
        import pytesseract

        return f"tesseract {pytesseract.get_tesseract_version()}"
    except Exception:  # noqa: BLE001 - só informativo
        return "tesseract (versão desconhecida)"


class Command(BaseCommand):
    help = "Calcula métricas por campo da extração de comprovantes num conjunto de casos fictícios."

    def add_arguments(self, parser):
        parser.add_argument("--casos", type=Path, default=CASOS_PADRAO, help="Arquivo de casos (JSON).")
        parser.add_argument("--saida", type=Path, help="Grava o resultado completo neste JSON.")
        parser.add_argument("--minimo-precisao", type=float,
                            help="Termina com erro se a precisão de valor ou data ficar abaixo deste valor.")

    def handle(self, *args, casos: Path, saida: Path | None = None, minimo_precisao=None, **options):
        conjunto = json.loads(casos.read_text(encoding="utf-8"))
        from datetime import date

        hoje = date.fromisoformat(conjunto["data_referencia"])
        motor = motor_configurado()
        resultados = []
        for caso in conjunto["casos"]:
            try:
                status, campos = interpretar(motor.ler(imagem_do_caso(caso)), hoje)
            except OCRIndisponivel as erro:
                raise CommandError(f"OCR indisponível ({erro.codigo}): instale o Tesseract com o idioma 'por'.")
            lidos = campos.model_dump(mode="json")
            gabarito = caso["gabarito"]
            resultados.append({
                "id": caso["id"],
                "categoria": caso["categoria"],
                "status": status,
                "status_certo": status == gabarito["status"],
                "campos": {
                    nome: {
                        "esperado": gabarito["campos"][nome]["esperado"],
                        "estado": lidos[nome]["estado"],
                        "valor": lidos[nome].get("valor"),
                        "classe": comparar_campo(nome, lidos[nome], gabarito["campos"][nome]),
                    }
                    for nome in CAMPOS
                },
            })

        resumo = metricas(resultados)
        por_categoria = {
            categoria: metricas([r for r in resultados if r["categoria"] == categoria])
            for categoria in sorted({r["categoria"] for r in resultados})
        }
        relatorio = {
            "conjunto": {"arquivo": casos.name, "versao": conjunto["versao"], "casos": len(resultados)},
            "ambiente": {"motor": _versao_do_motor(motor), "idioma": settings.COMPROVANTES_OCR_IDIOMA,
                         "python": platform.python_version(), "sistema": platform.system()},
            "metricas": resumo,
            "por_categoria": por_categoria,
            "resultados": resultados,
        }
        self._imprimir(relatorio)
        if saida:
            saida.write_text(json.dumps(relatorio, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            self.stdout.write(f"\nResultado completo em {saida}")

        if minimo_precisao is not None:
            baixas = [n for n in ("valor_total", "data")
                      if (resumo["campos"][n]["precisao"] or 0) < minimo_precisao]
            if baixas:
                raise CommandError(f"Precisão abaixo de {minimo_precisao}: {', '.join(baixas)}")

    def _imprimir(self, relatorio):
        m = relatorio["metricas"]
        self.stdout.write(f"Conjunto {relatorio['conjunto']['arquivo']} v{relatorio['conjunto']['versao']}: "
                          f"{m['casos']} casos, motor {relatorio['ambiente']['motor']}")
        self.stdout.write(f"Status correto: {_pct(m['status_correto'])}\n")
        self.stdout.write(f"{'Campo':<16}{'Cobertura':>11}{'Precisão':>10}{'Erro grave':>12}{'Abstenção ok':>14}")
        for nome, campo in m["campos"].items():
            self.stdout.write(f"{nome:<16}{_pct(campo['cobertura']):>11}{_pct(campo['precisao']):>10}"
                              f"{_pct(campo['taxa_erro_grave']):>12}{_pct(campo['abstencao_correta']):>14}")
        erros = [(r["id"], nome) for r in relatorio["resultados"]
                 for nome, campo in r["campos"].items() if campo["classe"] == "errado"]
        self.stdout.write("\nErros graves: " + (", ".join(f"{i} ({n})" for i, n in erros) if erros else "nenhum"))


def _pct(valor) -> str:
    return "—" if valor is None else f"{100 * valor:.1f}%"
