"""Inicia a demonstração integrada após o preparo explícito do índice e do banco."""
import json
import os
from pathlib import Path


def colecao_do_relatorio(caminho: Path) -> str:
    dados = json.loads(caminho.read_text(encoding='utf-8'))
    if not isinstance(dados, dict) or dados.get('status') != 'ok' or not isinstance(dados.get('collection'), str) or not dados['collection']:
        raise ValueError('Relatório sem coleção válida. Execute o serviço preparar-indice.')
    return dados['collection']


def main():
    if os.environ.get('CHAT_MODO') == 'integrado':
        caminho = Path(os.environ.get('CHAT_INDICE_RELATORIO', '/runtime/indice/relatorio.json'))
        try:
            os.environ['CHAT_CHROMA_COLECAO'] = colecao_do_relatorio(caminho)
        except (OSError, ValueError, TypeError) as erro:
            raise SystemExit('Índice não preparado. Execute o serviço preparar-indice antes da API.') from erro
    os.execvp('python', ['python', 'apps/api/manage.py', 'runserver', '0.0.0.0:8000', '--noreload'])


if __name__ == '__main__':
    main()
