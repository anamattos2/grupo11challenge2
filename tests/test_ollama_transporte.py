"""Teste da biblioteca instalada com servidor HTTP local fictício; sem pesos."""
import asyncio
import json
import os
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest.mock import patch

from finance_ai.agents.planejador import modelo_ollama
from finance_ai.agents.prazos import LimiteChamadas, executar_com_prazo

try:
    import langchain_ollama
except ImportError:
    langchain_ollama = None


class Servidor(ThreadingHTTPServer):
    daemon_threads = True


class RespostaOllama(BaseHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def do_POST(self):
        entrada = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.server.entradas.append(entrada)
        self.send_response(200)
        self.send_header("Content-Type", "application/x-ndjson")
        self.end_headers()
        try:
            if self.server.lento:
                # Cada fragmento chega antes do timeout HTTP de leitura,
                # mas a resposta completa ultrapassa o prazo de relógio.
                for _ in range(100):
                    self.wfile.write((json.dumps({
                        "model": entrada["model"], "message": {"role": "assistant", "content": "x"},
                        "done": False,
                    }) + "\n").encode())
                    self.wfile.flush()
                    time.sleep(0.03)
            else:
                self.wfile.write((json.dumps({
                    "model": entrada["model"], "message": {"role": "assistant", "content": "ok"},
                    "done": True, "done_reason": "stop",
                }) + "\n").encode())
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError):
            self.server.desconectou.set()


@unittest.skipUnless(langchain_ollama is not None, "instale o extra llm")
class TransporteOllamaTests(unittest.TestCase):
    def setUp(self):
        self.servidor = Servidor(("127.0.0.1", 0), RespostaOllama)
        self.servidor.entradas = []
        self.servidor.lento = False
        self.servidor.desconectou = threading.Event()
        self.thread = threading.Thread(target=self.servidor.serve_forever, daemon=True)
        self.thread.start()
        self.addCleanup(self.servidor.server_close)
        self.addCleanup(self.thread.join, 2)
        self.addCleanup(self.servidor.shutdown)
        ambiente = patch.dict(os.environ, {"OLLAMA_BASE_URL": f"http://127.0.0.1:{self.servidor.server_port}"})
        ambiente.start()
        self.addCleanup(ambiente.stop)

    def test_invoke_real_e_repeticao_em_event_loops_distintos(self):
        modelo = modelo_ollama("modelo-ficticio", num_predict=128, request_timeout=2)
        for _ in range(2):
            self.assertEqual(modelo.invoke("teste").content, "ok")
        self.assertEqual(len(self.servidor.entradas), 2)
        self.assertEqual(self.servidor.entradas[0]["options"]["num_predict"], 128)

    def test_streaming_lento_cancela_transporte_e_libera_vaga(self):
        self.servidor.lento = True
        modelo = modelo_ollama("modelo-ficticio", request_timeout=2)
        limite = LimiteChamadas(1)
        with self.assertRaises(TimeoutError):
            executar_com_prazo(lambda: modelo.invoke("teste"), 0.3, limite)
        fim = time.monotonic() + 2
        while limite.em_andamento and time.monotonic() < fim:
            time.sleep(0.01)
        self.assertEqual(limite.em_andamento, 0)
        self.assertTrue(self.servidor.desconectou.wait(2))
        self.servidor.lento = False
        self.assertEqual(modelo.invoke("teste seguinte").content, "ok")

    def test_bind_tools_preserva_ferramentas(self):
        modelo = modelo_ollama("modelo-ficticio", request_timeout=2)
        ferramenta = {"type": "function", "function": {"name": "buscar",
                      "description": "Busca fictícia", "parameters": {"type": "object", "properties": {}}}}
        self.assertEqual(modelo.bind_tools([ferramenta]).invoke("teste").content, "ok")
        self.assertEqual(self.servidor.entradas[0]["tools"][0]["function"]["name"], "buscar")
