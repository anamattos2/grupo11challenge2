# Avaliação da extração de comprovantes (S5-04 / #98)

Conjunto identificado e versionado para medir, por campo, a leitura de
comprovantes da [extração](../../docs/arquitetura/extracao-comprovantes.md).
Todos os comprovantes são **fictícios**: o texto está em `casos.json` e a imagem
é desenhada na hora por `comprovantes.avaliacao.recibo_em_imagem`.

## Arquivos

| Arquivo | Conteúdo |
|---|---|
| `casos.json` | Conjunto v1.0.0: 47 casos com id, categoria, linhas do comprovante, degradação da imagem e gabarito |
| `baseline-tesseract.json` | Resultado de referência com Tesseract 5.3.4 (`por`), Linux, Python 3.13 |

## Categorias

| Categoria | Casos | O que testa |
|---|---|---|
| `nitido` | 6 | Seis lojas fictícias, imagem limpa |
| `degradado` | 12 | Desfoque 1,2 e 2,5; rotação ±3°; contraste 0,35; desfoque com giro |
| `degradado_limite` | 16 | Desfoque 3,5 e 4,5; rotação 6° e −8°; contraste 0,2 e 0,12; combinações |
| `multiplos_valores` | 5 | Dois totais diferentes, valores sem rótulo de total, subtotal/desconto/troco, total repetido |
| `data_ausente` | 5 | Sem data, só data de impressão, datas conflitantes, data rotulada com prioridade |
| `estabelecimento_ausente` | 1 | Sem nome no cabeçalho |
| `ilegivel` | 2 | Ruído e imagem em branco |

## Gabarito

Cada campo (`valor_total`, `data`, `estabelecimento`) tem um gabarito:

- `{"esperado": "presente", "valor": "19.40"}`: o campo existe e deve ser lido com esse valor;
- `{"esperado": "ausente"}`: o campo não existe no comprovante;
- `{"esperado": "ambiguo"}`: há mais de uma leitura possível, e o certo é **não escolher**.

O gabarito descreve o comprovante, não o que o OCR consegue: nos casos de
`degradado_limite` o valor continua `presente`, mesmo que a imagem não permita lê-lo.

## Métricas

Cada campo lido recebe uma classe: `certo`, `aproximado` (só estabelecimento,
nome com similaridade ≥ 0,85), `estado_certo` (ausente ou ambíguo, como manda o
gabarito), `nao_lido` (existia, mas veio ausente ou ambíguo; a usuária completa)
ou `errado` (valor trocado ou escolhido quando não devia: o erro grave).

| Métrica | Definição |
|---|---|
| Cobertura | Certos (+ aproximados) ÷ campos que existiam |
| Precisão | Certos (+ aproximados) ÷ campos devolvidos como presentes |
| Erro grave | Errados ÷ campos devolvidos como presentes |
| Abstenção correta | Estado certo ÷ campos que não deviam ser escolhidos |

## Executar

Na pasta `apps/api`, com o Tesseract e o idioma `por` instalados:

```bash
python manage.py avaliar_comprovantes
python manage.py avaliar_comprovantes --saida ../../.runtime/avaliacao-comprovantes.json
python manage.py avaliar_comprovantes --minimo-precisao 1.0   # código 1 se valor ou data errarem
```

O comando não usa banco nem upload e não imprime o texto lido. Os números podem
variar um pouco com a versão do Tesseract e a fonte disponível no sistema
(DejaVu Sans Mono no Linux, Menlo no macOS, Consolas no Windows): registre o
ambiente ao comparar com o baseline.
