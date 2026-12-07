import logging

# Os testes simulam muitas execuções e falhas: sem isto, cada uma vira uma linha no
# terminal. Os testes de log (test_logs_erros.py) ligam o nível INFO quando precisam.
for _nome in ("financas", "comprovantes", "autenticacao", "api", "django.request"):
    logging.getLogger(_nome).setLevel(logging.CRITICAL)
