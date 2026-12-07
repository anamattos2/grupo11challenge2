"""Limites do transporte e da geração local, sem baixar ou executar modelos."""
import os
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

from finance_ai.agents.planejador import modelo_ollama


class LimitesOllamaTests(unittest.TestCase):
    def setUp(self):
        self.construtor = Mock()
        self.modulo = patch.dict(sys.modules, {
            "langchain_ollama": SimpleNamespace(ChatOllama=self.construtor),
        })
        self.modulo.start()
        self.addCleanup(self.modulo.stop)

    def test_padrao_tem_orcamento_finito_para_http_e_geracao(self):
        with patch.dict(os.environ, {}, clear=True):
            modelo_ollama("modelo-local")
        opcoes = self.construtor.call_args.kwargs
        self.assertEqual(opcoes["num_predict"], 384)
        self.assertEqual(opcoes["client_kwargs"]["timeout"], 40)
        self.assertEqual(opcoes["model"], "modelo-local")

    def test_permite_configuracao_local_sem_mudar_o_codigo(self):
        with patch.dict(os.environ, {
            "OLLAMA_NUM_PREDICT": "256", "OLLAMA_REQUEST_TIMEOUT": "20",
            "OLLAMA_BASE_URL": "http://ollama:11434",
        }):
            modelo_ollama("modelo-local")
        opcoes = self.construtor.call_args.kwargs
        self.assertEqual(opcoes["num_predict"], 256)
        self.assertEqual(opcoes["client_kwargs"]["timeout"], 20)
        self.assertEqual(opcoes["base_url"], "http://ollama:11434")

    def test_rejeita_geracao_ilimitada_e_prazos_nao_finitos(self):
        for tokens, prazo in [("-1", "40"), ("0", "40"), ("2049", "40"),
                             ("384", "nan"), ("384", "inf"), ("384", "0")]:
            with self.subTest(tokens=tokens, prazo=prazo), patch.dict(os.environ, {
                "OLLAMA_NUM_PREDICT": tokens, "OLLAMA_REQUEST_TIMEOUT": prazo,
            }), self.assertRaises(ValueError):
                modelo_ollama("modelo-local")
        self.construtor.assert_not_called()
