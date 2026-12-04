# Evidências locais: S4-06 / #80

Verificação em 02/12/2026, branch `feat-80-orquestrador-rastros`, a partir da
`main` em `dbb7685` (merge do #129). Dados inteiramente fictícios. Este registro não substitui
revisão e merge do PR.

## O que foi entregue

- Prazo por agente e total do fluxo: `packages/ai/src/finance_ai/agents/prazos.py`
  e `grafo.py` (`construir_grafo(..., prazos=PrazosFluxo(...))`).
- Rastro com IDs consumidos e produzidos por etapa: `EtapaRastro` em
  `contratos.py` (campos novos com valor padrão; contratos antigos continuam válidos).
- `executar_fluxo(..., registrar=...)`: entrega a resposta final com o rastro ao chamador.
- Exemplos novos: `RespostaFinal.respondida.json` (com rastro de IDs) e o inválido
  `RespostaFinal.rastro_com_texto.json`.
- Testes em `tests/test_orquestrador.py` e documento
  [`orquestrador.md`](../arquitetura/agentes/orquestrador.md).

### Ajustes da revisão do PR #150 (commit 609f541)

- **Limite de chamadas:** `LimiteChamadas` em `prazos.py` limita as chamadas com
  prazo em andamento no processo (padrão 8). A chamada expirada mantém a vaga
  até terminar; sem vaga, a etapa falha na hora com `codigo = limite_chamadas`,
  sem criar thread. Testes: `LimiteChamadasTest` e os testes de limite em
  `FluxoComPrazosTest`.
- **Rastro da redação substituída:** a etapa da Communication deixa de ser `ok`
  (`substituida`) quando a redação é descartada, e a etapa do orquestrador
  `redacao_substituida` registra os IDs das afirmações usadas no texto entregue.
  Testes em `RastroTest`.

## Critérios de aceite

| Critério | Evidência |
|---|---|
| Quatro etapas identificáveis com entradas e saídas rastreáveis | `RastroTest`: cada etapa lista os IDs que consumiu e produziu, inclusive a rodada de cálculo e a redação substituída pelo texto literal; só IDs, sem texto nem valores |
| Timeouts e reprovação com caminhos definidos | `FluxoComPrazosTest`: travamento real de Research, Analysis, Validation e Communication, prazo total esgotado antes de cada etapa, limite de chamadas presas atingido, matriz de 4 etapas × (timeout, contrato, exceção) e reprovação |
| Sem alterar dados sem ferramenta autorizada | `SomenteLeituraTest`: operações de escrita e identidade ou SQL nos parâmetros são recusadas, a Research não é chamada, e o backend só recebe as quatro ferramentas de leitura com a usuária da sessão. Confirmação aplicável: não há escrita no orquestrador (ver S5-03 / #97) |

## Comandos executados

```bash
python -m pip install --editable './packages/ai[documents,agents]'
python scripts/exportar_schemas_agentes.py --check
python -m unittest discover -s tests
python scripts/verificar_legado.py
```

`tests/test_orquestrador.py`: 38 testes passando. O conjunto completo roda 271
testes (6 pulados) em macOS após os ajustes da revisão (`--check` dos schemas e `pip check` sem pendências). Em Windows, o
`tests.test_chunking` tem 1 erro (`process.stdout` volta `None` em
`test_cli_writes_chunk_report`) que **também ocorre na `main`**, sem as
mudanças deste PR; a CI roda em Linux.

## Decisões para revisar

- Os prazos padrão (20/45/15/45 s por agente, 120 s no total) e o limite de 8
  chamadas em andamento são uma proposta.
- "Persistência" foi entendida como rastro serializável na resposta mais o
  `registrar` opcional, sem modelo nem migração. Uma tabela de rastros entraria com a #99.
- O orquestrador abandona a thread de um agente que estoura o prazo, em vez de
  matá-la (limitação do Python); só há agentes de leitura. A thread abandonada
  ocupa uma vaga de `LimiteChamadas` até terminar.

## Fora do escopo

Ligação à view de chat, Chroma e Ollama reais (#99), logs sanitizados (#101),
matriz de cenários (#81) e as sugestões do #129 (#149).
