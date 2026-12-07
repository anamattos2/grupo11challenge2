# Demonstração multimodal e avaliação de falhas

Entrega S5-04 da [issue #98](https://github.com/anamattos2/grupo11challenge2/issues/98).
Depende da [extração de comprovantes](extracao-comprovantes.md) (S5-02 / #96) e da
[demonstração multiagente](agentes/demo-multiagente.md) (S4-08 / #82). Todos os
dados são fictícios.

## 1. Demonstração das duas modalidades

`python manage.py demonstrar_multimodal` (em `apps/api`) passa pela API de verdade
(sessão, rotas, validação de imagem, OCR e os quatro agentes), dentro do próprio
processo. Duas usuárias fictícias e tudo o que elas enviam ficam numa transação
desfeita no fim, e as imagens numa pasta temporária: **nada é gravado**. O chat
roda em `CHAT_MODO=fixtures`, sem Chroma nem Ollama.

```bash
cd apps/api
python manage.py demonstrar_multimodal --saida ../../.runtime/demo-multimodal.json
```

| Modalidade | Cenário | Resultado esperado |
|---|---|---|
| Texto | Pergunta sobre os próprios gastos | `respondida`, com fonte `fin:` |
| Texto | Pergunta educativa (reserva de emergência) | `respondida`, com fontes `doc:` |
| Texto | Pergunta sem base | `abstencao` |
| Imagem | Recibo nítido | `completa`: 19.40, 2026-10-03, PADARIA PAO QUENTE LTDA |
| Imagem | Recibo desfocado e girado | `completa`, valor 19.40 |
| Imagem | Dois totais diferentes | `parcial`, valor total ambíguo, sem valor escolhido |
| Imagem | Comprovante sem data | `parcial`, data ausente |
| Imagem | Imagem ilegível | `ilegivel`, nenhum campo |
| Imagem | Mesma imagem enviada de novo | 201 (aceita, sem bloqueio) |
| Imagem | Arquivo inválido | 415 `formato_nao_suportado` |
| Imagem | Outra usuária tenta extrair | 404 |
| Imagem | Sem sessão | 401 |
| Imagem | Motor de OCR fora do ar | 503 `ocr_desligado` |

O comando termina com código 1 se algum cenário não der o resultado esperado. A
[saída registrada](../desenvolvimento/evidencias-s5-04.json) tem as respostas,
fontes e etapas de cada cenário.

## 2. Métricas por campo

Conjunto identificado: [`evaluations/comprovantes/casos.json`](../../evaluations/comprovantes/README.md)
v1.0.0, 47 comprovantes fictícios em sete categorias. Resultado com Tesseract
5.3.4 (`por`) no Linux ([baseline](../../evaluations/comprovantes/baseline-tesseract.json)):

| Campo | Cobertura | Precisão | Erro grave | Abstenção correta |
|---|---|---|---|---|
| Valor total | 90,5% | 100% | 0% | 100% |
| Data | 90,2% | 100% | 0% | 100% |
| Estabelecimento | 90,9% | 100% (1 aproximado) | 0% | 100% |

Status (`completa`, `parcial`, `ilegivel`) correto em 91,5% dos casos.

| Categoria | Casos | Cobertura dos três campos | Status correto |
|---|---|---|---|
| Nítido | 6 | 100% | 100% |
| Degradado (desfoque até 2,5, rotação ±3°, contraste 0,35) | 12 | 100% | 100% |
| Degradado no limite (desfoque 3,5 e 4,5, rotação 6° e −8°, contraste até 0,12) | 16 | 75% | 75% |
| Múltiplos valores | 5 | 100% | 100% |
| Data ausente ou conflitante | 5 | 100% | 100% |
| Estabelecimento ausente | 1 | 100% | 100% |
| Ilegível | 2 | — | 100% |

Leitura dos números:

- **Nenhum erro grave**: em nenhum caso a extração devolveu um valor, uma data
  ou um nome errado, nem escolheu entre dois totais.
- O que falha é a **cobertura** com desfoque forte (3,5 e 4,5): os quatro casos
  vêm `parcial` ou `ilegivel`, com os campos para a usuária preencher. Rotação até
  8° e contraste até 0,12 continuam sendo lidos.
- Um nome veio com uma letra trocada (`aproximado`), o limite já conhecido do
  OCR: o nome é editável na prévia.
- As imagens são sintéticas (fonte mono, fundo branco). Fotos reais de papel
  térmico, com sombra e perspectiva, tendem a ter cobertura menor. Medir isso
  exige fotos fictícias reais, que não fazem parte deste conjunto.

## 3. Matriz de falhas

Cada linha tem teste em [`apps/api/tests/test_falhas_comprovantes.py`](../../apps/api/tests/test_falhas_comprovantes.py).

| Falha | Comportamento | Resposta | Risco restante | Teste |
|---|---|---|---|---|
| Ilegibilidade | Pouco texto ou confiança muito baixa: nenhum campo, aviso para tirar outra foto. Com desfoque forte, campos não lidos ficam ausentes/ambíguos, nunca inventados | 200 `ilegivel` ou `parcial` | Foto ruim exige nova foto ou preenchimento manual | `IlegivelTests` |
| Múltiplos valores | Dois totais diferentes: `ambiguo` com os candidatos, sem valor escolhido. Subtotal, desconto, troco e tributos não contam como total; total repetido continua presente | 200 `parcial` | A usuária escolhe o total na prévia | `MultiplosValoresTests` |
| Data ausente | Sem data: `ausente`. Só data de impressão ou datas conflitantes: `ambiguo`. Data rotulada como compra tem prioridade sobre data sem rótulo | 200 `parcial` com aviso | A usuária informa a data na prévia | `DataAusenteTests` |
| Duplicação | A mesma imagem enviada duas vezes é aceita e gera dois comprovantes com o **mesmo `sha256`**. Nenhuma despesa é criada no upload nem na extração | 201 | Despesa duplicada se a usuária confirmar as duas prévias. **Recomendação para a #97:** avisar na prévia quando já existir comprovante vigente da usuária com o mesmo `sha256` | `DuplicacaoTests` |
| Arquivo inválido | Texto ou PDF com extensão de imagem: 415. PNG truncado ou arquivo vazio: 400. Acima do limite: 413, antes de ler o conteúdo. Nada é gravado | 400, 413, 415 | — | `ArquivoInvalidoTests` |
| Permissão | Outra usuária: 404, e a imagem nem chega ao OCR. Sem sessão: 401 | 401, 404 | — | `PermissaoTests` |
| Falha do modelo | OCR não instalado, desligado, tempo esgotado ou erro: 503 com código e sem campos; nada é gravado | 503 `ocr_*` | A usuária preenche manualmente ou tenta depois | `FalhaDoModeloTests` |

O chat (modalidade texto) tem a própria matriz de falhas (abstenção, fonte
indisponível, validação reprovada) em [S4-07](../desenvolvimento/evidencias-s4-07.md).
