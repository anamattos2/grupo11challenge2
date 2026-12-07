"""Prepara somente as páginas já aprovadas do catálogo, sem ampliar permissões."""
import json
from pathlib import Path

from finance_ai.vector_index import rebuild_index


def preparar():
    destino = Path('/runtime/indice')
    destino.mkdir(parents=True, exist_ok=True)
    resultado = rebuild_index(
        Path('/corpus/knowledge/catalogo.json'), Path('/corpus'), destino / 'chroma',
    )
    if resultado.get('status') != 'ok' or not resultado.get('collection'):
        raise RuntimeError('Nenhuma coleção válida foi construída; confira as fontes aprovadas.')
    temporario = destino / 'relatorio.json.tmp'
    temporario.write_text(json.dumps(resultado, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    temporario.replace(destino / 'relatorio.json')
    print(json.dumps({'status': resultado['status'], 'collection': resultado['collection'],
                      'chunks': resultado['chunks']}, ensure_ascii=False))


if __name__ == '__main__':
    preparar()
