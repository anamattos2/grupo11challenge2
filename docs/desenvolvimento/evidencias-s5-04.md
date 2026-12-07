# Evidências locais — S5-04 / #98

Verificação em 04/12/2026, branch `feat-98-demo-multimodal`, criada sobre a
`main`. Dados inteiramente fictícios.

## O que foi entregue

- `python manage.py demonstrar_multimodal`: demonstração de texto (chat) e imagem
  (upload e extração) pela API, com cenários de falha, sem gravar nada.
- `python manage.py avaliar_comprovantes`: métricas por campo no conjunto
  identificado [`evaluations/comprovantes/casos.json`](../../evaluations/comprovantes/README.md) (v1.0.0, 47 casos).
- `apps/api/comprovantes/avaliacao.py`: geração das imagens fictícias, comparação
  com o gabarito e métricas.
- [Demonstração multimodal e avaliação de falhas](../arquitetura/avaliacao-comprovantes.md),
  com a matriz de falhas.

## Critérios de aceite

| Critério | Evidência |
|---|---|
| Demonstração das duas modalidades disponível | `demonstrar_multimodal`: 13 de 13 cenários (3 de texto, 10 de imagem), saída em [evidencias-s5-04.json](evidencias-s5-04.json); `DemonstracaoMultimodalTests` |
| Métricas por campo usam conjunto de teste identificado | `casos.json` v1.0.0 com ids, categorias e gabarito; [baseline](../../evaluations/comprovantes/baseline-tesseract.json): cobertura de 90,2% a 90,9%, precisão de 100% e erro grave de 0% nos três campos; `ConjuntoDeCasosTests`, `ComparacaoTests`, `AvaliacaoComOCRRealTests` |
| Tabela cobre ilegibilidade, múltiplos valores, data ausente, duplicação, arquivo inválido, permissão e falha do modelo | Seção 3 de [avaliação de comprovantes](../arquitetura/avaliacao-comprovantes.md); uma classe de teste por linha em `test_falhas_comprovantes.py` |

## Execução

PostgreSQL 16 descartável, Python 3.13, Tesseract 5.3.4 com `por`:

```text
python manage.py demonstrar_multimodal → 13 de 13 cenários, nada gravado
python manage.py avaliar_comprovantes → 47 casos, nenhum erro grave
python manage.py test → todos OK (21 novos em test_falhas_comprovantes.py)
```

## Achados

- O caso "datas conflitantes" da primeira versão do conjunto tinha uma data
  rotulada ("DATA DA COMPRA") e outra sem rótulo. A extração escolheu a rotulada,
  como manda a regra documentada. O caso foi corrigido no gabarito, e entrou um
  caso de conflito real (duas datas sem rótulo), que fica ambíguo.
- Desfoque a partir de 3,5 derruba a cobertura (os campos vêm para a usuária
  preencher), mas não gera erro: a precisão continua em 100%.
- Duplicação não é bloqueada. Como o `sha256` é igual, a prévia da #97 pode avisar
  antes de a usuária confirmar uma despesa repetida.
