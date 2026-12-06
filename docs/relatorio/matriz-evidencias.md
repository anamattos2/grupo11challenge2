# Matriz de evidências — rascunho (S7-02 / #104)

Estado verificado em 04/12/2026 contra a `main` (commit `142167e`) e os PRs
abertos no GitHub. Rascunho para o relatório técnico: cada linha aponta a
issue, o PR mergeado ou aberto e o artefato que prova o requisito. Requisitos
de [escopo-requisitos.md](../definicao/escopo-requisitos.md). Dados
inteiramente fictícios.

Legenda: **Main** = mergeado; **PR #n** = aberto, ainda não está na `main`;
**Falta** = sem entrega nem PR.

## Requisitos funcionais

| ID | Estado | Issue / PR | Evidência |
|---|---|---|---|
| RF01 Autenticar e encerrar sessão | Main | #84 / #123; #90 / #161, #163 | `apps/api/tests/test_autenticacao.py`, `test_isolamento.py`; `evidencias-be-02.md`; `apps/web/src/api/conta.test.ts` |
| RF02 Perfil e contas manuais | Main | #85 / #126; #90 / #163 | `test_financas.py`; `evidencias-be-03.md` |
| RF03 Receitas e despesas categorizadas | API: Main. Tela: PR #164 | #86 / #127; #91 | `test_transacoes.py`; `evidencias-be-04.md`. A tela (FE-03) ainda não está na `main` |
| RF04 Consulta por período e categoria | API: Main. Tela: PR #164 | #86 / #127, #88 / #129 | `test_transacoes.py`, `test_ferramentas.py` |
| RF05 Meta da reserva | Main | #87 / #128 | `test_reserva.py`; `evidencias-be-05.md` |
| RF06 Saldo, aportes e retiradas | Main | #87 / #128 | `test_reserva.py` |
| RF07 Dashboard e progresso | API: Main. Tela: PR #165 | #92 | PR #165 empilhado sobre #164; sem checks de CI vistos |
| RF08 Corpus educativo curado | Main | #63 / #116, #120; #64 / #117; #65 / #118; #66 / #136 | `test_catalogo.py`, `test_extraction.py`, `test_chunking.py`, `test_vector_index.py`; `indice-vetorial.md` |
| RF09 Recuperação com proveniência | Main | #67 / #121 | `test_retrieval.py`; `recuperacao-documental.md` |
| RF10 Explicação estruturada | Main | #72 / #143 | `test_llm_rag_explained.py`; `evaluations/rag/explicacao-estruturada.md` |
| RF11 Research Agent | Main | #76 / #139 | `test_research_agent.py`, `test_research_backend.py`; `evidencias-s4-02.md` |
| RF12 Analysis Agent | Main | #77 / #141 | `test_analysis_agent.py`, `test_analysis_exaustivo.py`; `evidencias-s4-03.md` |
| RF13 Validation Agent | Main | #78 / #140 | `test_cenarios_multiagente.py` (valor inventado e valor trocado são reprovados) |
| RF14 Communication e orquestração | Main | #79 / #140; #80 / #150; #81 / #152; #82 / #155 | `test_orquestrador.py`, `test_cenarios_multiagente.py`; `demo-multiagente.md`; `evidencias-s4-06.md`, `evidencias-s4-07.md` |
| RF15 Chat com fontes e limites | Main | #99 / #151; #93 / #156 | `apps/api/tests/test_chat.py`; `chat.test.ts`; `evidencias-s6-01.md` |
| RF16 Extração de comprovante | Main | #95 / #145; #96 / #148 | `test_comprovantes.py`, `test_extracao_comprovantes.py`; `evidencias-s5-01.md`, `evidencias-s5-02.md` |
| RF17 Revisar e confirmar despesa | PR #162 (rascunho) | #97 | Não está na `main`. Falta revisão e sair de rascunho |
| RF18 Memória conversacional | Main | #100 / #157 | `test_memoria_chat.py` |
| RF19 PWA instalável e offline | PR #159 (conflito resolvido em 06/12; CI verde) | #94 | Não está na `main` |
| RF20 Demonstração e documentação final | Falta | #102, #103, #104, #105, #106 | README de ambiente integrado, relatório, slides e checklist ainda não existem |

## Requisitos não funcionais

| ID | Estado | Evidência |
|---|---|---|
| RNF01 Isolamento | Main | `apps/api/tests/test_isolamento.py`, `test_ferramentas.py`; `evidencias-be-06.md` |
| RNF02 Controle das ferramentas de IA | Main | `test_orquestrador.py` (só leitura, SQL e identidade nos parâmetros recusados); PR #153 |
| RNF03 Minimização e separação | Main | Fluxo de ingestão e escopo da Research; confirmar item a item na regressão (#103) |
| RNF04 Credenciais protegidas | Main | `.env.example` com valores fictícios, `.env` ignorado pelo Git. Falta HTTPS na implantação (só vale se houver implantação) |
| RNF05 Upload e retenção | Main | `test_comprovantes.py`; `evidencias-s5-01.md`; comando `limpar_comprovantes` |
| RNF06 Observabilidade sem dado sensível | PR #158 (conflito resolvido em 06/12) | Na `main`, só o log do chat (uma linha JSON, sem pergunta nem resposta). Correlação por requisição e filtro de sanitização estão no PR |
| RNF07 Falhas seguras | Parcial | Agentes: `test_cenarios_multiagente.py`, `test_orquestrador.py`. API: PR #158. OCR e confirmação concorrente: PR #162 e #166 |
| RNF08 Reprodutibilidade | Parcial | `docs/desenvolvimento/instalacao-backend.md`, `scripts/preparar_indice_academico.py`. Falta o guia integrado (S6-04) |
| RNF09 Responsivo e acessível | Parcial | Design system em `apps/web`. Sem verificação registrada de teclado e foco nos fluxos críticos |
| RNF10 Qualidade sem métrica inventada | Main | `evaluations/rag/relatorio-comparativo.md` (aprovação integral: LLM puro 3/12, RAG 1/12, RAG com explicação estruturada 0/12; os resultados mostram que a qualidade ficou aquém do gabarito, e o relatório deve dizer isso); `evaluations/*/baseline-*.json` |
| RNF11 Limites operacionais | Main | `docs/arquitetura/agentes/orquestrador.md` (prazos); `COMPROVANTES_*` e `CHAT_PRAZO_*` no `.env.example` |

## Pendências que bloqueiam a entrega consolidada

1. Mergear os PRs com revisão pendente: #158 e #166. O #162 está em rascunho e
   precisa sair dele antes de ser mergeado. O #158 teve o
   conflito com a `main` resolvido em 06/12 (merge em `apps/api/chat/servico.py`)
   e o CI está verde.
2. Mergear o #159 (conflito resolvido em 06/12; CI verde; já saiu de
   rascunho). Depois mergear #164 e #165 na ordem; esses dois ainda não
   têm checks de CI rodados.
3. Rodar a regressão final (#103) com tudo na `main`.
4. Guia de ambiente integrado (S6-04 / #102): rascunho no PR #170, ainda sem
   revisão; falta rodar o roteiro do zero na regressão.
5. Preencher esta matriz com os PRs finais e fechar o relatório, os slides e o
   checklist (#104 a #106).

## Limitações já conhecidas

- Retriever das fixtures pontua por sobreposição de palavras: pergunta fora do
  tema que repete palavras do corpus recebe um trecho genérico
  (`evidencias-s4-07.md`).
- A Validation mede sobreposição de palavras, não significado
  (`validation.py`, "Limite conhecido").
- Saldos e valores são autodeclarados; não há integração bancária.
- Backend, OCR (Tesseract), Chroma e Ollama exigem ambiente local; a CI não
  cobre o modo `integrado` do chat com LLM real.
