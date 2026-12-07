# Evidências S7-01: regressão final e bloqueadores

Referência: [S7-01 / #103](https://github.com/anamattos2/grupo11challenge2/issues/103).
Executado em 07/12/2026, a partir da `main` em `43e3b4c` (já com #159, #174, #176,
#177 e #178). Todos os dados são fictícios: a usuária `demo102` da carga
`carregar_demo`, usuárias criadas nos testes e o comprovante sintético da padaria.

## Ambiente

| Item | Versão |
|---|---|
| Máquina | macOS, Docker 29.9.3 com cerca de 8 GB |
| Python / Node | 3.14.7 / 24.21.0 |
| Aplicação integrada | `infra/compose.integrado.yaml`, imagens construídas no commit acima |
| Ollama / modelo | `ollama/ollama:0.13.0` / `qwen2.5:3b` (357c53fb659c) |
| Limites do LLM | `OLLAMA_NUM_PREDICT=384`, `OLLAMA_REQUEST_TIMEOUT=40`, `CHAT_PRAZO_AGENTE=90`, `CHAT_PRAZO_TOTAL=240` |
| Índice | 5 fontes aprovadas, 32 trechos, coleção `educativo-340ea66d…` |
| OCR | Tesseract dentro da imagem da API (não instalado no host) |

## 1. Regressão automatizada

| Suíte | Antes (`43e3b4c`) | Depois (este PR) |
|---|---|---|
| Backend (PostgreSQL 17 novo) | 409 aprovados, 8 pulados | 416 aprovados, 8 pulados |
| IA (`unittest discover -s tests`) | 315, 6 pulados | 318, 6 pulados |
| Web (Vitest) | 97/97 | 97/97 (sem mudança no web) |
| Build web em modo API | Aprovado | Aprovado |
| Playwright (offline) | 2/2 | 2/2 |
| `manage.py check` e `makemigrations --check` | Sem problemas | Sem problemas |

Os 8 testes pulados no backend dependem do Tesseract, que não está instalado
nesta máquina; a CI instala o Tesseract e os executa. O OCR real foi conferido
na aplicação integrada (seção 3).

## 2. Critério: testes cobrem isolamento, cálculos, fontes, validação e confirmação

| Tema | Onde está coberto |
|---|---|
| Isolamento entre usuárias | `apps/api/tests/test_isolamento.py`, e nas rotas reais: `test_financas.py` (contas), `test_transacoes.py`, `test_reserva.py`, `test_comprovantes.py`, `test_confirmacao_comprovantes.py`, `test_memoria_chat.py`, `test_ferramentas.py` |
| Cálculos | `test_reserva.py`, `test_transacoes.py`, `test_ferramentas.py`; `tests/test_analysis_*.py` |
| Fontes | `tests/test_research_agent.py`, `test_retrieval.py`, `test_validation_communication.py` |
| Validação | `tests/test_validation_communication.py`, `test_grafo_*.py`, `test_contratos_agentes.py` |
| Confirmação | `test_confirmacao_comprovantes.py` (só após revisão, idempotência, duplicação, expiração, CSRF e dona) |
| **Sem conexão bancária (novo)** | `apps/api/tests/test_sem_integracao_bancaria.py` |

O teste novo atende à orientação da issue de confirmar que nenhuma
funcionalidade depende de conectar contas bancárias e que os dados ficam no
sistema do projeto:

- percorre cadastro, perfil, conta, categoria, despesa, reserva, aporte e chat
  pela API com **toda conexão de rede externa bloqueada** e confere que os dados
  foram gravados no PostgreSQL do projeto;
- confere que nenhum modelo guarda token, credencial, consentimento ou vínculo
  com instituição financeira, e que o saldo da conta é declarado;
- confere que as dependências não incluem SDKs de agregação bancária;
- dois testes provam que o bloqueio de rede pega chamadas reais (por nome e por IP).

## 3. Execução real na aplicação integrada

Pela mesma origem do navegador (`http://localhost:8080`, nginx → API), com a
usuária `demo102`.

| Cenário | Resultado |
|---|---|
| `/api/health` | 200, banco `ok` |
| Reserva da `demo102` | Saldo R$ 600,00, meta R$ 12.000,00, 6 meses: conferem com a carga |
| "Quanto gastei com despesas essenciais no mês passado?" | Respondida com fonte, R$ 2.000,00, 39 s |
| Seguimento "E qual é a minha meta da reserva?" | Respondida pela memória, R$ 12.000,00 e R$ 600,00 (5%), 56 s |
| "O que é gestão financeira?" (2 vezes) | Respondida com 2 fontes (F001 p. 20, F018 p. 4), 26 s e 36 s |
| "O que é planejamento financeiro pessoal?" | Respondida com fonte (F018 p. 5), 19 s |
| "Qual a cotação do bitcoin?" / "Qual a capital da Austrália?" | Abstenção `sem_evidencias` |
| "Como montar uma reserva de emergência?" | Abstenção `sem_evidencias`: o índice padrão não tem página sobre o tema |
| Comprovante sintético (OCR real) | Valor R$ 19,40, data 03/10/2026 e estabelecimento lidos |
| Confirmação do comprovante | 201; reenvio 200 com a mesma despesa |
| Mesma imagem outra vez | `duplicacao_provavel=true`; confirmar sem aceite → 409 |

### Falhas externas

| Falha provocada | Resposta | Log |
|---|---|---|
| Ollama parado | Respondida pelas regras, com fonte, em 0,4 s | `WARNING finance_ai.agents [req-…] llm_reserva etapa=planejador/analysis/communication … erro=ConnectError` (**novo**) |
| PostgreSQL parado, sem sessão | `/api/health` 503 `indisponivel` | `ERROR django.request` |
| PostgreSQL parado, sessão aberta | `/api/reserva`, `/api/auth/me` e chat: 503 `banco_indisponivel`, mensagem fixa e `correlation_id` | `ERROR api [req-…] banco indisponivel … erro=OperationalError` |
| Prazo de 5 s por etapa (LLM lento) | Antes: `falha tempo_esgotado` em 3/3. Depois da correção: 2/3 respondidas pelas regras com fontes em 12,6 s; a 1ª, logo após reiniciar a API, ainda esgota ao carregar os embeddings | Aviso `llm_reserva … erro=TimeoutError` com o ID da requisição |
| Prazo restaurado (90 s) | Mesma pergunta respondida com 2 fontes, 28,7 s | — |

Nenhuma resposta trouxe traceback, endereço interno ou segredo; os avisos novos
trazem só etapa, motivo e o tipo do erro.

## 4. Bloqueadores corrigidos neste PR

1. **Troca do LLM pelas regras não aparecia no log.** Com o Ollama fora do ar a
   resposta saía normal, mas o log era idêntico ao de uma resposta com LLM, e quem
   opera a demonstração não tinha como saber da falha (critério "logs úteis").
   Planejador, Analysis e Communication agora registram `llm_reserva` (WARNING
   para falhas, INFO quando o modelo não pede ferramentas ou não redige), e o
   logger `finance_ai` passa pelos mesmos filtros de correlação e sanitização da
   API. Testes: `test_llm_fora_do_ar_deixa_aviso_com_o_id_da_requisicao` (falha
   sem a configuração) e asserções de log em `test_analysis_agent.py` e
   `test_validation_communication.py`.
2. **LLM lento impedia a resposta por regras.** O corte do LLM coincidia com o
   fim da etapa, então a reserva por regras rodava depois do prazo e era
   descartada (ponto A da revisão do #177). O LLM agora desiste
   `min(2 s, 20% do prazo)` antes do fim da etapa. Testes em
   `tests/test_ollama_limites.py` (falham sem a correção).

## 5. Bloqueador fora deste PR

- **Roteiro da apresentação (#175).** A demonstração ao vivo abre com
  "Como montar uma reserva de emergência?" esperando resposta com fontes; no
  modo integrado ela é abstenção, porque as páginas aprovadas tratam de
  orçamento e planejamento. O ensaio do roteiro foi feito em `fixtures`.
  Substituir por "O que é gestão financeira?" (validada acima, 2 fontes).

## 6. Limitações registradas

- **Pergunta mista vira pedido de complemento.** "Como organizar as receitas e
  despesas no orçamento familiar?" (3/3 tentativas): o Research só consulta os
  totais da usuária e não busca documentos; o Analysis pede complemento com o
  texto "Não encontrei, nas fontes educativas…", que não é uma pergunta. Usada no
  roteiro do guia de desenvolvimento local do
  [PR #170](https://github.com/anamattos2/grupo11challenge2/pull/170).
- **Cobertura do índice.** As 5 páginas aprovadas cobrem orçamento e
  planejamento; perguntas sobre reserva de emergência, juros ou crédito são
  abstenção no modo integrado.
- **Latência.** Com `qwen2.5:3b` em CPU, respostas com LLM levaram de 19 s a 56 s.
  A primeira pergunta após reiniciar a API também carrega os embeddings.
- **Linhas do Django sem ID.** `django.request` e `django.server` saem com `[-]`;
  a linha do projeto (`api`) da mesma falha traz o `correlation_id`.
- **Execução em uma máquina.** Os cenários reais rodaram só neste ambiente; a CI
  não cobre o modo integrado com Ollama real.

## Reprodução

Automatizada, na raiz, com um PostgreSQL de testes e as variáveis do job
`backend` da CI:

```bash
python3 -m venv .venv-reg
.venv-reg/bin/python -m pip install -r apps/api/requirements.txt
.venv-reg/bin/python -m pip install --editable './packages/ai[documents,agents,llm]'
(cd apps/api && ../../.venv-reg/bin/python manage.py test)
.venv-reg/bin/python -m unittest discover -s tests
(cd apps/web && npm ci && npm test && VITE_API_MODO=api VITE_COMPROVANTES_MODO=api npm run build && npm run test:e2e)
```

Aplicação integrada: seções 1 a 3 do [guia de execução integrada](aplicacao-integrada.md).
Falhas: `dc stop ollama`, `dc stop postgres` e
`CHAT_PRAZO_AGENTE=5 CHAT_PRAZO_TOTAL=20 dc up -d --wait api`, voltando com
`dc start …` e `dc up -d --wait api`.
