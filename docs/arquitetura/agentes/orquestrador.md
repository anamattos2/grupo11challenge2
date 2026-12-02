# Orquestrador: prazos, rastro e só leitura (S4-06 / #80)

O orquestrador é o grafo de `grafo.py`: ele coordena Research, Analysis,
Validation e Communication sem fazer o papel de nenhum. Esta página descreve o
que a S4-06 acrescentou à política da S4-01 (`fluxo.py`), que continua valendo.

## Prazos

`PrazosFluxo` (em `prazos.py`) define o tempo de cada agente e o total, em
segundos, e entra em `construir_grafo(agentes, prazos=...)`.

| Prazo | Padrão | Quando estoura |
|---|---|---|
| `research` | 20 s | `falha`, motivo `tempo_esgotado` |
| `analysis` | 45 s | `falha`, motivo `tempo_esgotado` |
| `validation` | 15 s | `falha`, motivo `tempo_esgotado` |
| `communication` | 45 s | a resposta sai com o texto literal das afirmações aprovadas |
| `total` | 120 s | a próxima etapa não é chamada: `falha` / `tempo_esgotado` (ou texto literal, se for a Communication) |

Os valores padrão são uma **proposta** e precisam de decisão do grupo, de
preferência depois de medir o Ollama local. `None` desliga um limite.

- O prazo total começa na primeira etapa e vale para revisões e rodadas de
  cálculo. Cada agente recebe `min(prazo do agente, tempo restante)`.
- Sem tempo restante, o agente nem é chamado: a etapa do rastro fica com
  `status = erro` e `codigo = tempo_total_esgotado`. Estourar o prazo do próprio
  agente deixa `codigo = tempo_esgotado`.
- O agente roda numa thread auxiliar (`executar_com_prazo`). Python não
  interrompe uma thread: ao vencer o prazo o orquestrador deixa de esperar e
  descarta o resultado tardio, mas a thread termina sozinha. Por isso os agentes
  só podem ter efeitos que não importam se ficarem pela metade, e hoje todos
  são de leitura.
- Ao ligar o backend real (#99), cada thread abre a própria conexão com o banco
  e chamadas à ORM do Django numa thread abandonada podem continuar depois da
  resposta. Fechar conexões ao fim da requisição fica com a #99.

## Rastro

Cada `EtapaRastro` da resposta (`RespostaFinal.etapas`) diz quem rodou, como
terminou e quais IDs entraram e saíram:

| Etapa | `consumidos` | `produzidos` | `decisao` |
|---|---|---|---|
| Research | IDs dos pedidos de cálculo atendidos (`c1`...), se houver | IDs das evidências (`doc:...`, `fin:...`) | |
| Analysis | IDs das evidências da pesquisa | IDs das afirmações (`a1`...) e dos pedidos de cálculo | |
| Validation | IDs das afirmações | IDs das afirmações aprovadas | `aprovada`, `aprovada_com_alertas` ou `reprovada` |
| Communication | IDs das afirmações aprovadas | IDs das afirmações que o texto cobre | |

O rastro só guarda IDs. Nenhum texto, valor financeiro ou hash de conteúdo
entra nele, porque ele vai para a resposta e para os logs (ver a revisão do #129
sobre hashes sem segredo). A etapa que falhou tem `produzidos` vazio.

**Persistência.** Não há modelo nem migração nesta issue. O rastro é parte da
`RespostaFinal`, que é serializável (`model_dump_json`), e
`executar_fluxo(grafo, contexto, pergunta, registrar=funcao)` entrega a resposta
final ao chamador, que a guarda onde quiser (log, arquivo, tabela). Uma falha
de `registrar` não muda a resposta. *Decisão para o grupo:* se "persistência"
da issue exigir uma tabela, ela entra junto com a view de chat (#99).

## Caminhos de falha

| Etapa | Timeout | Contrato inválido | Exceção | Reprovação |
|---|---|---|---|---|
| Research | `falha` / `tempo_esgotado` | `falha` / `contrato_invalido` | `falha` / `falha_pesquisa` | não se aplica |
| Analysis | `falha` / `tempo_esgotado` | `falha` / `contrato_invalido` | `falha` / `falha_analise` | não se aplica |
| Validation | `falha` / `tempo_esgotado` | `falha` / `contrato_invalido` | `falha` / `falha_validacao` | volta à Analysis com o feedback; na 2ª reprovação, `abstencao` / `validacao_reprovada` |
| Communication | texto literal aprovado | texto literal aprovado | texto literal aprovado | não se aplica |

Toda `falha` usa a mensagem fixa "Nenhum dado seu foi alterado". A mensagem de
uma exceção de agente nunca chega à usuária nem ao rastro.

## Só leitura

O orquestrador não tem caminho de escrita:

- `PedidoCalculo.operacao` é `OperacaoFinanceira`, uma lista fechada de três
  consultas (`resumo_transacoes`, `listar_contas`, `situacao_reserva`), e
  `ChamadaFerramenta.ferramenta` só aceita `documentos.buscar` e
  `financeiro.consultar`. Uma saída da Analysis com outra operação falha o
  contrato e a Research não é chamada.
- `ParametrosFinanceiros` não tem campo de usuária nem de SQL (`extra="forbid"`).
  A usuária vem da sessão, por `resolver_usuaria`, e nunca da saída de um agente.
- O adaptador `FonteFinanceiraBackend` só chama as quatro ferramentas de leitura
  da BE-06 (`totais_por_categoria`, `resumo_periodo`, `saldos_contas`,
  `consultar_reserva`).

"Confirmação aplicável" só passa a existir quando houver escrita iniciada por
um agente, o que é o caso da prévia de despesa por comprovante (S5-03 / #97).
Até lá o orquestrador não altera dados e não precisa pedir confirmação.

Testes: `tests/test_orquestrador.py`.

## Fora desta issue

- Ligar o fluxo à view de chat, ao Chroma e ao Ollama reais: S6-01 / #99.
- Logs sanitizados e ID de correlação nas camadas do backend: S6-03 / #101.
- Matriz de cenários do fluxo multiagente: S4-07 / #81.
