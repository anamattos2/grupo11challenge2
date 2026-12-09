# Matriz de evidências — rascunho (S7-02 / #104)

Estado verificado em 07/12/2026 contra a `main` (commit `d4e3332`) e os PRs
abertos no GitHub. Atualizar a data e o commit a cada revisão. Rascunho para o relatório técnico: cada linha aponta a
issue, o PR mergeado ou aberto e o artefato que prova o requisito. Requisitos
de [escopo-requisitos.md](../definicao/escopo-requisitos.md). Dados
inteiramente fictícios.

Legenda: **Main** = mergeado; **PR #n** = aberto, ainda não está na `main`;
**Falta** = sem entrega nem PR; **Parcial** = há implementação ou evidência, mas falta aceite.

## Requisitos funcionais

| ID | Estado | Issue / PR | Evidência |
|---|---|---|---|
| RF01 Autenticar e encerrar sessão | Main | #84 / #123; #90 / #161, #163 | `apps/api/tests/test_autenticacao.py`, `apps/api/tests/test_isolamento.py`; `docs/desenvolvimento/evidencias-be-02.md`; `apps/web/src/api/conta.test.ts` |
| RF02 Perfil e contas manuais | Main | #85 / #126; #90 / #163 | `apps/api/tests/test_financas.py`; `docs/desenvolvimento/evidencias-be-03.md` |
| RF03 Receitas e despesas categorizadas | Main | #86 / #127; #91 / #164 | `apps/api/tests/test_transacoes.py`; `docs/desenvolvimento/evidencias-be-04.md`; tela: `apps/web/src/api/transacoes.test.ts` |
| RF04 Consulta por período e categoria | Main | #86 / #127; #88 / #129; #91 / #164 | `apps/api/tests/test_transacoes.py`, `apps/api/tests/test_ferramentas.py`; tela: `apps/web/src/api/transacoes.test.ts` |
| RF05 Meta da reserva | Main | #87 / #128 | `apps/api/tests/test_reserva.py`; `docs/desenvolvimento/evidencias-be-05.md` |
| RF06 Saldo, aportes e retiradas | Main | #87 / #128 | `apps/api/tests/test_reserva.py` |
| RF07 Dashboard e progresso | Main | #87 / #128; #92 / #172 (substituiu o #165) | `apps/api/tests/test_reserva.py` (saldo R$ 600,00 e meta R$ 6.000,00 geram 10%; meta zero sem divisão por zero); tela: `apps/web/src/api/reserva.test.ts` e validação no navegador registrada no #172 |
| RF08 Corpus educativo curado | Main | #63 / #116, #120; #64 / #117; #65 / #118; #66 / #136 | `tests/test_catalogo.py`, `tests/test_extraction.py`, `tests/test_chunking.py`, `tests/test_vector_index.py`; `docs/desenvolvimento/indice-vetorial.md` |
| RF09 Recuperação com proveniência | Main | #67 / #121 | `tests/test_retrieval.py`; `docs/desenvolvimento/recuperacao-documental.md` |
| RF10 Explicação estruturada | Main | #72 / #143 | `tests/test_llm_rag_explained.py`; `evaluations/rag/explicacao-estruturada.md` |
| RF11 Research Agent | Main | #76 / #139 | `tests/test_research_agent.py`, `tests/test_research_backend.py`; `docs/desenvolvimento/evidencias-s4-02.md` |
| RF12 Analysis Agent | Main | #77 / #141 | `tests/test_analysis_agent.py`, `tests/test_analysis_exaustivo.py`; `docs/desenvolvimento/evidencias-s4-03.md` |
| RF13 Validation Agent | Main | #78 / #140 | `tests/test_cenarios_multiagente.py` (valor inventado e valor trocado são reprovados) |
| RF14 Communication e orquestração | Main | #79 / #140; #80 / #150; #81 / #152; #82 / #155 | `tests/test_orquestrador.py`, `tests/test_cenarios_multiagente.py`; `docs/arquitetura/agentes/demo-multiagente.md`; `docs/desenvolvimento/evidencias-s4-06.md`, `docs/desenvolvimento/evidencias-s4-07.md` |
| RF15 Chat com fontes e limites | Main | #99 / #151; #93 / #156 | `apps/api/tests/test_chat.py`; `apps/web/src/api/chat.test.ts`; `docs/desenvolvimento/evidencias-s6-01.md` |
| RF16 Extração de comprovante | Main | #95 / #145; #96 / #148 | `apps/api/tests/test_comprovantes.py`, `apps/api/tests/test_extracao_comprovantes.py`; `docs/desenvolvimento/evidencias-s5-01.md`, `docs/desenvolvimento/evidencias-s5-02.md` |
| RF17 Revisar e confirmar despesa | Main | #97 / #162 | `apps/api/tests/test_confirmacao_comprovantes.py`; `docs/arquitetura/comprovantes.md` (seção "Confirmação da prévia (S5-03 / #97)") |
| RF18 Memória conversacional | Main | #100 / #157 | `apps/api/tests/test_memoria_chat.py` |
| RF19 PWA instalável e offline | Main | #94 / #159 | `apps/web/src/api/offline.test.ts`, `apps/web/src/app/SemConexao.test.tsx`, `apps/web/src/app/pwa.test.js`, `apps/web/e2e/offline.spec.ts`; `apps/web/README.md` (offline); cache público, modal e logout local apenas em sessão local; revogação no servidor exige conexão |
| RF20 Demonstração e documentação final | Parcial | #102 / #176, #177; #103, #104 / #167, #174; #105, #106 | Guia integrado e rastros históricos em `docs/desenvolvimento/aplicacao-integrada.md` e `docs/desenvolvimento/evidencias-integracao-102.json`; matriz integrada pelo #167; relatório técnico no #174; revalidação real registrada em 09/12/2026 (#181); aceite consolidado pendente de revisão |

## Requisitos não funcionais

| ID | Estado | Evidência |
|---|---|---|
| RNF01 Isolamento | Main | `apps/api/tests/test_isolamento.py`, `apps/api/tests/test_ferramentas.py`; `docs/desenvolvimento/evidencias-be-06.md` |
| RNF02 Controle das ferramentas de IA | Main | `tests/test_orquestrador.py` (só leitura, SQL e identidade nos parâmetros recusados); PR #153 |
| RNF03 Minimização e separação | Main | Fluxo de ingestão e escopo da Research; confirmar item a item na regressão (#103) |
| RNF04 Credenciais protegidas | Main | `.env.example` com valores fictícios, `.env` ignorado pelo Git. Falta HTTPS na implantação (só vale se houver implantação) |
| RNF05 Upload e retenção | Main | `apps/api/tests/test_comprovantes.py`; `docs/desenvolvimento/evidencias-s5-01.md`; comando `limpar_comprovantes` |
| RNF06 Observabilidade sem dado sensível | Main | #101 / #158: `apps/api/tests/test_logs_erros.py`; `docs/arquitetura/logs-e-erros.md` (ID de correlação por requisição e logs sanitizados); log do chat em uma linha JSON, sem pergunta nem resposta |
| RNF07 Falhas seguras | Main | Agentes: `tests/test_cenarios_multiagente.py`, `tests/test_orquestrador.py`. API: `apps/api/tests/test_logs_erros.py` (#158). OCR: `apps/api/tests/test_falhas_comprovantes.py` (#166). Reenvio da confirmação: `apps/api/tests/test_confirmacao_comprovantes.py` (#162) |
| RNF08 Reprodutibilidade | Parcial | `docs/desenvolvimento/instalacao-backend.md`, `scripts/preparar_indice_academico.py`. Guia integrado (S6-04) na main pelos PRs #176 e #177; revalidação com Ollama real e volumes novos registrada em 09/12/2026 (#181) |
| RNF09 Responsivo e acessível | Parcial | Design system em `apps/web`. Sem verificação registrada de teclado e foco nos fluxos críticos |
| RNF10 Qualidade sem métrica inventada | Main | `evaluations/rag/relatorio-comparativo.md` (aprovação integral: LLM puro 3/12, RAG 1/12, RAG com explicação estruturada 0/12; os resultados mostram que a qualidade ficou aquém do gabarito, e o relatório deve dizer isso); `evaluations/*/baseline-*.json`; Research: status 3/3 casos com gabarito (não 16/16); seleção 11/14 e período 5/8, conforme `evaluations/research-agent/casos.json` e `baseline-regras.json` |
| RNF11 Limites operacionais | Main | Prazos: `docs/arquitetura/agentes/orquestrador.md`, `CHAT_PRAZO_*` em `apps/api/README.md` e `apps/api/config/settings.py`. Upload: `COMPROVANTES_*` no `.env.example` |

## Pendências que bloqueiam a entrega consolidada

1. Revisar a revalidação com Ollama real de 09/12/2026 (#102, #181) e
   confirmar os critérios de aceite.
2. Rodar a regressão final (#103) com tudo na `main`.
3. Revisar o relatório técnico (#174) e consolidar as evidências dos slides e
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
- A CI atual executa `apps/web` (Vitest e build em modo API), além de backend,
  Python/notebooks e configuração integrada. O [CI #123](https://github.com/anamattos2/grupo11challenge2/actions/runs/47895888717)
  registrou 97/97 testes web, 409/409 backend, 309/315 IA (6 pulados) e 5/5
  persistência vetorial em ambiente separado, no commit `f3e2a18`, com árvore
  idêntica à `main` `d4e3332`. Não cobre Playwright nem inferência real do Ollama.
