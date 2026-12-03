# Evidências locais — S4-07 / #81

Verificação em 03/12/2026, branch `feat-81-testes-multiagente`, criada sobre
`feat-80-orquestrador-rastros` (S4-06, PR #150). Dados inteiramente fictícios
(`usuaria-ficticia-a` e `-b`). Este registro não substitui revisão e merge do PR.

## O que foi entregue

- `tests/test_cenarios_multiagente.py`: 17 cenários ponta a ponta com os
  agentes reais (Research, Validation, Communication e, no caminho normal,
  Analysis) sobre as fixtures sintéticas. Nos cenários de erro a Analysis é
  forjada para provocar reprovação e inconsistência de forma determinística.
- Cada agente é envolvido por um espião que conta chamadas, para provar que
  etapas posteriores não rodam quando não há base para responder.

## Critérios de aceite

| Critério | Evidência |
|---|---|
| Teste demonstra os quatro agentes | `test_caminho_normal_demonstra_os_quatro_agentes_e_cita_as_fontes` (rastro `research → analysis → validation → communication`, uma chamada de cada, fontes `fin:` e `doc:`); `test_pergunta_so_documental_responde_sem_dado_financeiro` |
| Ausência de suporte e reprovação impedem resposta indevida | Sem resultado, sem permissão, usuária desconhecida e falha da fonte: abstenção ou falha com só a Research chamada (`(1, 0, 0, 0)`). Dado só da usuária: pedido de complemento. Valor inventado e valor de outro campo: reprovados, uma revisão, Communication nunca chamada (`(1, 2, 2, 0)`), valor ausente do texto. Reprovação corrigida na revisão responde só com o valor real |
| Rastros usam dados sintéticos e identificam falhas | `test_rastro_identifica_a_etapa_e_o_motivo_de_cada_desfecho` (última etapa e `motivo` por desfecho); `test_rastro_so_tem_ids_e_nao_vaza_texto_nem_valores`; ida e volta em JSON e `correlation_id` preservado |

Inconsistências entre etapas: evidência inexistente citada pela Analysis e
afirmação inexistente aprovada pela Validation viram falha de contrato antes
da etapa seguinte; número novo na Communication descarta a redação e a
resposta sai literal (`redacao_substituida`); exceção em qualquer agente não
vaza a mensagem.

## Execução

```text
python -m pip install --editable './packages/ai[agents]'
python -m unittest discover -s tests -p 'test_cenarios_multiagente.py'  → 17 testes OK
python -m unittest discover -s tests -p 'test_*agent*.py'               → 167 testes OK (2 pulados: Ollama real)
python -m unittest discover -s tests -p 'test_orquestrador.py'          → 28 testes OK
```

## Prova de que os testes pegam erro

Cada defesa foi desligada de propósito para ver os cenários falharem:

| Defesa removida | Testes que falham |
|---|---|
| `apos_validacao` ignora a reprovação e segue para a Communication | 4 |
| `apos_pesquisa` segue para a Analysis mesmo sem evidências | 5 |
| `inconsistencias_analise` nunca acusa referência quebrada | 1 |

## Limites

- A Analysis forjada prova o bloqueio na Validation, não a qualidade da
  Analysis real (avaliada em `evidencias-s4-03.md`).
- Perguntas fora do tema que compartilham palavras com o corpus fictício
  (por exemplo, "receita de bolo") recuperam um trecho educativo
  genérico, porque o retriever das fixtures pontua por sobreposição de
  palavras. Não é coberto aqui; vale tratar na integração com embeddings.
