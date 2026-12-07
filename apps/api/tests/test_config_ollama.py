"""Configuração inválida deve impedir a inicialização do Django."""
import os
from pathlib import Path
import subprocess
import sys

from django.test import SimpleTestCase


class ConfigOllamaTests(SimpleTestCase):
    def test_configuracao_invalida_falha_antes_do_healthcheck(self):
        for nome, valor in [
            ("OLLAMA_NUM_PREDICT", "384.0"), ("OLLAMA_NUM_PREDICT", ""),
            ("OLLAMA_REQUEST_TIMEOUT", "40s"), ("OLLAMA_REQUEST_TIMEOUT", "nan"),
        ]:
            with self.subTest(nome=nome, valor=valor):
                ambiente = dict(os.environ, OLLAMA_NUM_PREDICT="384", OLLAMA_REQUEST_TIMEOUT="40")
                ambiente[nome] = valor
                resultado = subprocess.run(
                    [sys.executable, "manage.py", "check"], env=ambiente,
                    cwd=Path(__file__).resolve().parents[1], capture_output=True,
                    text=True, timeout=30,
                )
                self.assertNotEqual(resultado.returncode, 0)
                self.assertIn("ImproperlyConfigured", resultado.stderr)
                self.assertIn(nome, resultado.stderr)
