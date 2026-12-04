# Evidências locais: S6-01 / #99 (endpoint de chat)

Verificação em 02/12/2026, branch `feat-99-endpoint-chat`, empilhada sobre
`feat-80-orquestrador-rastros` (#150). Dados inteiramente fictícios. Este
registro não substitui revisão e merge do PR.

## O que foi entregue

- `POST /api/chat/perguntas` (`apps/api/chat/`): sessão e CSRF, corpo só com
  `pergunta`, contexto dos agentes montado no servidor. Contrato em
  [`contracts/chat.md`](../../contracts/chat.md) e em `contracts/openapi.json`.
- Modos `fixtures` (CI e desenvolvimento da tela) e `integrado` (BE-06 real,
  Chroma e, opcionalmente, Ollama), por `CHAT_MODO`.
- Uma linha de log JSON por pergunta, sem pergunta nem resposta.
- Conexões do banco abertas pelas threads dos agentes são fechadas ao fim de cada ferramenta.
- Correção na Analysis (`sem_movimento`) e cache do modelo de embeddings (descobertos na execução real, abaixo).
- `scripts/fluxo_integrado.py`: roda os quatro agentes com o Chroma real e mede cada etapa.

## Execução real (HTTP, login, duas usuárias, PostgreSQL e Chroma reais)

Servidor `runserver` com `CHAT_MODO=integrado`, índice Chroma construído com
`python -m finance_ai.vector_index` (5 fontes aprovadas, 32 trechos) e duas
usuárias com uma despesa essencial cada, em outubro de 2026.

| Pergunta | Usuária | Resposta | `modo` |
|---|---|---|---|
| Quanto gastei com despesas essenciais em outubro? | ana-demo | "Em outubro de 2026 você registrou R$ 1.234,56 em despesas essenciais. [1]" | `integrado` |
| Quanto gastei com despesas essenciais em outubro? | bia-demo | "Em outubro de 2026 você registrou R$ 7.777,77 em despesas essenciais. [1]" | `integrado` |
| Como organizar as receitas e despesas no orçamento familiar? | ana-demo | Trecho da cartilha da Caixa (2009) com fontes `[1]` e `[2]` (páginas citadas) | `integrado` |

- Cada resposta traz `X-Correlation-ID`, igual ao `correlation_id` do corpo e ao do log.
- Cada usuária só vê o próprio valor.
- Conexões abertas no PostgreSQL (`pg_stat_activity`) antes e depois de 20 perguntas: **0 e 0**.
- O log tinha uma linha por pergunta (44 no total), com `correlation_id`, `usuaria_id`, `estado`, `motivo`, `modo` e `papel/status/codigo/duracao_ms` por etapa.

Tempos medidos (CPU, sem LLM): Research 60–70 ms, Analysis 5–7 ms, Validation 2–5 ms,
Communication 1–2 ms por pergunta.

## O que a execução real revelou (e foi corrigido)

1. **Resposta errada com dados reais.** A Analysis tratava `registros` vazio como
   "sem dados", mas as ferramentas reais devolvem só totais, sem IDs de
   transação. Com R$ 1.234,56 registrados, a resposta dizia "Não há despesas
   essenciais registradas em outubro". Corrigido em `analysis.sem_movimento` (só é
   vazio se também não houver valor) e coberto por
   `test_totais_sem_ids_de_registros_nao_viram_periodo_vazio` (falha sem a correção).
2. **Modelo de embeddings recarregado a cada pergunta.** Custava de 9 a 25 s por
   consulta ao Chroma, acima do prazo de 20 s da Research. `_load_encoder` agora
   guarda o modelo por processo: a 1ª consulta leva ~23 s e as seguintes ~0,1 s.
   O chat aquece o modelo em segundo plano ao iniciar no modo `integrado`.

## Ajustes da revisão do PR #151 (commit bf960ad)

1. **Totais acima de 12 dígitos.** A API financeira (BE-06) devolve totais com
   até 18 dígitos inteiros, mas `EvidenciaFinanceira.valores` aceitava só 12, e
   a evidência seria descartada antes da Analysis. `ValorDecimal` em
   `contratos.py` agora aceita até 18 dígitos inteiros; schemas regenerados.
   Teste: `test_total_acima_de_12_digitos_chega_a_resposta` (chat integrado com
   banco, total de 2.000.000.001.234,54).
2. **Fixtures sem Ollama.** `construir_agentes` só chama `_modelo_llm` no modo
   `integrado`; em `fixtures`, `CHAT_OLLAMA_MODELO` é ignorado. Testes:
   `test_fixtures_ignora_o_modelo_do_ollama` e `test_fixtures_monta_os_agentes_sem_llm`
   (`CHAT_MODO=fixtures` com o modelo preenchido).

Os três testes novos falham sem as correções. Em macOS com PostgreSQL local:
suíte do backend com 302 testes, 4 pulados, sem falhas; `python -m unittest
discover -s tests` com 6 pulados, sem falhas; `exportar_schemas_agentes.py --check` OK.

## Limitações (ditas sem rodeios)

- **Ollama não está instalado nesta máquina.** O LLM (planejamento e redação) está
  ligado por `CHAT_OLLAMA_MODELO`, mas **não foi exercitado de ponta a ponta**. A
  execução acima usa o planejador e os redatores por regras. A máquina da demonstração
  precisa ter o Ollama com um modelo que aceite ferramentas.
- O corpus local tem 5 fontes aprovadas (32 trechos). "O que é uma reserva de
  emergência?" não encontra trecho e o sistema abstém (`sem_evidencias`). As demais
  fontes do protótipo acadêmico dependem dos PDFs locais.
- A resposta documental é o trecho da fonte, sem síntese: a qualidade da redação
  depende do LLM.
- A requisição espera o fluxo terminar (até 120 s por padrão); a tela precisa de estado de carregamento.

## Testes

`apps/api/tests/test_chat.py`: 18 testes, com PostgreSQL local. Cobrem 401 sem sessão sem montar agentes,
CSRF, corpo com `usuaria_id`/`permissoes`/`correlation_id` (422), pergunta vazia ou longa,
resposta e cabeçalho, log sem pergunta nem texto, 503 sem camada de IA ou sem Chroma
no modo integrado, fechamento de conexões, isolamento entre usuárias com banco real,
total acima de 12 dígitos e modo fixtures sem Ollama.
Suíte do backend: 299 testes, 1 falha (`test_arquivo_gravado_com_permissao_restrita`, permissão
de arquivo no Windows, sem relação com esta issue) e 4 pulados (sem Tesseract).

## Fora desta issue

Tela do chat (FE-05 / #93), memória conversacional (#100), prévia de despesa (#97),
implantação reproduzível (#102).
