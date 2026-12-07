"""Demonstração das duas modalidades: texto (chat) e imagem (comprovante) — S5-04 / #98.

Uso::

    python manage.py demonstrar_multimodal                  # resumo na tela
    python manage.py demonstrar_multimodal --saida demo.json  # e o registro completo

Roda pela API de verdade (rotas, sessão, validação, OCR e agentes), dentro do
próprio processo, sem precisar do ``runserver``:

- cria duas usuárias fictícias e tudo o que elas enviam dentro de uma transação
  que é **desfeita no fim**: nada fica no banco;
- as imagens vão para uma pasta temporária, apagada no fim;
- o chat roda em ``CHAT_MODO=fixtures`` (dados e documentos fictícios, sem Chroma
  nem Ollama), para o resultado ser reproduzível.

Termina com código 1 se algum cenário não tiver o resultado esperado.
"""
import json
import logging
from pathlib import Path
import shutil
import tempfile

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction
from django.test import Client, override_settings

from comprovantes.avaliacao import recibo_em_imagem

RECIBO = [
    "PADARIA PAO QUENTE LTDA",
    "CNPJ 12.345.678/0001-90",
    "Rua das Flores, 100 - Centro",
    "CUPOM FISCAL ELETRONICO",
    "03/10/2026 14:32",
    "PAO FRANCES 12,50",
    "LEITE INTEGRAL 6,90",
    "TOTAL R$ 19,40",
    "Valor aprox. dos tributos R$ 2,10",
]
DOIS_TOTAIS = RECIBO[:7] + ["TOTAL R$ 19,40", "VALOR TOTAL R$ 21,00"]
SEM_DATA = [linha for linha in RECIBO if not linha.startswith("03/10")]


class _Desfazer(Exception):
    """Usada só para desfazer a transação da demonstração."""


def _host() -> str:
    hosts = [h for h in settings.ALLOWED_HOSTS if h not in ("*", "")]
    return hosts[0].lstrip(".") if hosts else "localhost"


def _campos(corpo: dict) -> dict:
    return {nome: {k: v for k, v in campo.items() if k in ("estado", "valor", "candidatos", "motivo") and v}
            for nome, campo in corpo.get("campos", {}).items()}


class Command(BaseCommand):
    help = "Demonstra o chat (texto) e a leitura de comprovantes (imagem), com cenários de falha."

    def add_arguments(self, parser):
        parser.add_argument("--saida", type=Path, help="Grava o registro completo neste JSON.")

    def handle(self, *args, saida: Path | None = None, **options):
        pasta = Path(tempfile.mkdtemp(prefix="demo-multimodal-"))
        # As linhas de log das rotas atrapalhariam a leitura do resumo.
        silenciados = {nome: logging.getLogger(nome).level for nome in ("chat", "comprovantes", "financas")}
        for nome in silenciados:
            logging.getLogger(nome).setLevel(logging.ERROR)
        try:
            with override_settings(CHAT_MODO="fixtures", COMPROVANTES_DIR=pasta):
                try:
                    with transaction.atomic():
                        registros = self._cenarios()
                        raise _Desfazer
                except _Desfazer:
                    pass
        finally:
            shutil.rmtree(pasta, ignore_errors=True)
            for nome, nivel in silenciados.items():
                logging.getLogger(nome).setLevel(nivel)

        falhas = [r for r in registros if not r["ok"]]
        for r in registros:
            marca = "OK " if r["ok"] else "ERRO"
            self.stdout.write(f"[{marca}] {r['modalidade']:<6} {r['cenario']:<34} {r['obtido']}")
        self.stdout.write(f"\n{len(registros) - len(falhas)} de {len(registros)} cenários com o resultado esperado."
                          " Nada foi gravado no banco.")
        if saida:
            saida.write_text(json.dumps(registros, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            self.stdout.write(f"Registro completo em {saida}")
        if falhas:
            raise SystemExit(1)

    # ------------------------------------------------------------------

    def _cenarios(self) -> list[dict]:
        usuarias = get_user_model().objects
        ana = usuarias.create_user("demo-ana-ficticia")
        bia = usuarias.create_user("demo-bia-ficticia")
        cliente_ana, cliente_bia, anonimo = (Client(HTTP_HOST=_host()) for _ in range(3))
        cliente_ana.force_login(ana)
        cliente_bia.force_login(bia)
        registros = []

        def registrar(modalidade, cenario, esperado, obtido, ok, detalhe):
            registros.append({"modalidade": modalidade, "cenario": cenario, "esperado": esperado,
                              "obtido": obtido, "ok": ok, "detalhe": detalhe})

        # Texto: chat com os quatro agentes ----------------------------------
        for cenario, pergunta, esperado in (
            ("pergunta sobre os próprios gastos", "Quanto gastei com despesas essenciais em outubro?", "respondida"),
            ("pergunta educativa", "Como montar uma reserva de emergência?", "respondida"),
            ("pergunta sem base", "Qual a capital da Mongólia?", "abstencao"),
        ):
            resposta = cliente_ana.post("/api/chat/perguntas", {"pergunta": pergunta},
                                        content_type="application/json")
            corpo = resposta.json()
            estado = corpo.get("estado", f"HTTP {resposta.status_code}")
            registrar("texto", cenario, esperado, estado, estado == esperado, {
                "pergunta": pergunta, "texto": corpo.get("texto"),
                "fontes": [f["rotulo"] for f in corpo.get("fontes", [])],
                "etapas": [f"{e['papel']}:{e['status']}" for e in corpo.get("etapas", [])],
            })

        # Imagem: upload + extração ------------------------------------------
        def enviar(conteudo, cliente=cliente_ana, nome="comprovante.png"):
            from django.core.files.uploadedfile import SimpleUploadedFile

            arquivo = SimpleUploadedFile(nome, conteudo, content_type="image/png")
            return cliente.post("/api/comprovantes", {"arquivo": arquivo})

        def extrair(comprovante_id, cliente=cliente_ana):
            return cliente.post(f"/api/comprovantes/{comprovante_id}/extracao")

        nitido = enviar(recibo_em_imagem(RECIBO)).json()["id"]
        for cenario, imagem, esperado, conferir in (
            ("recibo nítido", recibo_em_imagem(RECIBO), "completa",
             lambda c: (c["valor_total"].get("valor"), c["data"].get("valor")) == ("19.40", "2026-10-03")),
            ("recibo desfocado e girado", recibo_em_imagem(RECIBO, borrar=1.2, girar=1.5), "completa",
             lambda c: c["valor_total"].get("valor") == "19.40"),
            ("dois totais diferentes", recibo_em_imagem(DOIS_TOTAIS), "parcial",
             lambda c: c["valor_total"]["estado"] == "ambiguo" and "valor" not in c["valor_total"]),
            ("comprovante sem data", recibo_em_imagem(SEM_DATA), "parcial",
             lambda c: c["data"]["estado"] == "ausente"),
            ("imagem ilegível", recibo_em_imagem([], ruido=True), "ilegivel",
             lambda c: all(campo["estado"] == "ausente" for campo in c.values())),
        ):
            resposta = enviar(imagem)
            corpo = extrair(resposta.json()["id"]).json() if resposta.status_code == 201 else {}
            if corpo.get("codigo"):  # OCR indisponível nesta máquina
                registrar("imagem", cenario, esperado, f"503 {corpo['codigo']}", False, corpo)
                continue
            campos = _campos(corpo)
            status = corpo.get("status", f"HTTP {resposta.status_code}")
            registrar("imagem", cenario, esperado, status, status == esperado and conferir(campos),
                      {"campos": campos, "avisos": corpo.get("avisos", [])})

        # Imagem: falhas fora da leitura ------------------------------------
        repetido = enviar(recibo_em_imagem(RECIBO))
        registrar("imagem", "mesma imagem enviada de novo", "201 (aceita, sem bloqueio)",
                  str(repetido.status_code), repetido.status_code == 201,
                  {"observacao": "Duplicação não é bloqueada; o sha256 igual permite avisar na prévia (#97)."})

        invalido = enviar(b"isto nao e uma imagem", nome="extrato.png")
        registrar("imagem", "arquivo inválido", "415 formato_nao_suportado",
                  f"{invalido.status_code} {invalido.json().get('codigo')}",
                  (invalido.status_code, invalido.json().get("codigo")) == (415, "formato_nao_suportado"), {})

        alheio = extrair(nitido, cliente=cliente_bia)
        registrar("imagem", "outra usuária tenta extrair", "404", str(alheio.status_code),
                  alheio.status_code == 404, {})

        sem_sessao = anonimo.post(f"/api/comprovantes/{nitido}/extracao")
        registrar("imagem", "sem sessão", "401 ou 403", str(sem_sessao.status_code),
                  sem_sessao.status_code in (401, 403), {})

        with override_settings(COMPROVANTES_OCR_MOTOR="desligado"):
            fora = extrair(nitido)
        registrar("imagem", "motor de OCR fora do ar", "503 ocr_desligado",
                  f"{fora.status_code} {fora.json().get('codigo')}",
                  (fora.status_code, fora.json().get("codigo")) == (503, "ocr_desligado"), {})
        return registros
