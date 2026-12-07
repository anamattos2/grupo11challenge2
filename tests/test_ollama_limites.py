"""Limites do transporte e geração, sem baixar ou executar modelos."""
import asyncio
import os
import time
import unittest
from unittest.mock import patch

from finance_ai.agents.planejador import aguardar_ollama, modelo_ollama
from finance_ai.agents.prazos import LimiteChamadas, executar_com_prazo


class LimitesOllamaTests(unittest.TestCase):
    def setUp(self):
        mock = patch("finance_ai.agents.planejador._criar_modelo_limitado")
        self.construtor = mock.start()
        self.addCleanup(mock.stop)

    def test_padrao_tem_orcamento_finito_para_http_e_geracao(self):
        with patch.dict(os.environ, {}, clear=True):
            modelo_ollama()
        opcoes = self.construtor.call_args.kwargs
        self.assertEqual(opcoes["num_predict"], 384)
        self.assertEqual(opcoes["client_kwargs"]["timeout"], 40)
        self.assertEqual(self.construtor.call_args.args, (40,))
        self.assertEqual(opcoes["model"], "qwen2.5:3b")
        self.assertTrue(opcoes["disable_streaming"])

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

    def test_argumentos_validados_da_api_prevalecem(self):
        with patch.dict(os.environ, {"OLLAMA_NUM_PREDICT": "invalido"}):
            modelo_ollama(num_predict=128, request_timeout=10)
        self.assertEqual(self.construtor.call_args.kwargs["num_predict"], 128)

    def test_rejeita_valores_invalidos_com_nome_da_variavel(self):
        for tokens, prazo, variavel in [
            ("-1", "40", "OLLAMA_NUM_PREDICT"), ("384.0", "40", "OLLAMA_NUM_PREDICT"),
            ("2049", "40", "OLLAMA_NUM_PREDICT"), ("", "40", "OLLAMA_NUM_PREDICT"),
            ("384", "nan", "OLLAMA_REQUEST_TIMEOUT"), ("384", "inf", "OLLAMA_REQUEST_TIMEOUT"),
            ("384", "0", "OLLAMA_REQUEST_TIMEOUT"), ("384", "40s", "OLLAMA_REQUEST_TIMEOUT"),
        ]:
            with self.subTest(tokens=tokens, prazo=prazo), patch.dict(os.environ, {
                "OLLAMA_NUM_PREDICT": tokens, "OLLAMA_REQUEST_TIMEOUT": prazo,
            }), self.assertRaisesRegex(ValueError, variavel):
                modelo_ollama("modelo-local")
        self.construtor.assert_not_called()

    def test_streaming_continuo_e_cancelado_por_tempo_total(self):
        cancelada = []
        async def gerar():
            try:
                while True:
                    await asyncio.sleep(0.005)
            finally:
                cancelada.append(True)
        with self.assertRaises(TimeoutError):
            asyncio.run(aguardar_ollama(gerar, 0.04))
        self.assertEqual(cancelada, [True])

    def test_prazo_da_etapa_reduz_orcamento_e_libera_vaga(self):
        cancelada = []
        limite = LimiteChamadas(1)
        async def gerar():
            try:
                await asyncio.sleep(5)
            finally:
                cancelada.append(True)
        with self.assertRaises(TimeoutError):
            executar_com_prazo(lambda: asyncio.run(aguardar_ollama(gerar, 5)), 0.1, limite)
        fim = time.monotonic() + 1
        while limite.em_andamento and time.monotonic() < fim:
            time.sleep(0.01)
        self.assertEqual(limite.em_andamento, 0)
        self.assertEqual(cancelada, [True])


class MargemDaReservaPorRegrasTests(unittest.TestCase):
    """#103: um LLM lento não pode impedir a resposta por regras dentro da etapa."""

    def test_llm_que_usa_todo_o_orcamento_ainda_deixa_tempo_para_as_regras(self):
        from finance_ai.agents.prazos import LimiteChamadas, executar_com_prazo, tempo_restante_ollama

        def etapa_com_llm_lento():
            try:
                time.sleep(tempo_restante_ollama(40))  # o LLM gasta todo o orçamento
                raise TimeoutError("LLM cortado")
            except TimeoutError:
                return "plano por regras"

        self.assertEqual(executar_com_prazo(etapa_com_llm_lento, 0.5, LimiteChamadas(1)), "plano por regras")

    def test_margem_e_limitada(self):
        from finance_ai.agents.prazos import margem_reserva

        self.assertAlmostEqual(margem_reserva(1), 0.2)
        self.assertEqual(margem_reserva(90), 2.0)

    def test_etapas_aninhadas_usam_o_menor_prazo_do_llm(self):
        from finance_ai.agents.prazos import LimiteChamadas, executar_com_prazo, tempo_restante_ollama

        limite = LimiteChamadas(2)
        restante = executar_com_prazo(
            lambda: executar_com_prazo(lambda: tempo_restante_ollama(40), 10, limite), 1, limite)
        self.assertLessEqual(restante, 0.8)

