# Relatório técnico — ContaComEla (S7-02 / #104)

Desafio 02 · Grupo 11 · Residência em Inteligência Artificial. Estado verificado
em 07/12/2026 contra a `main` (commit `d4e3332`). Os resultados de CI abaixo
referem-se ao commit `f3e2a18`, integrado nessa versão sem diferença de
arquivos. Todos os dados de teste e de avaliação são fictícios.

A rastreabilidade requisito a requisito (issue, PR e evidência de RF01–RF20 e
RNF01–RNF11) está na [matriz de evidências](matriz-evidencias.md). Este
relatório cobre o que a matriz não cobre: arquitetura, tecnologias, métodos,
experimentos com denominadores, limitações e lições aprendidas.

## 1. Resumo

O ContaComEla é uma PWA de gestão financeira para mulheres em início de
carreira, com foco na reserva de emergência. A usuária registra contas,
receitas, despesas e a reserva, envia fotos de comprovantes para leitura por
OCR e faz perguntas a um assistente. O assistente é um fluxo de quatro agentes
(Research, Analysis, Validation e Communication) que só entrega afirmações
conferidas contra evidências financeiras ou documentais, com fontes nas
respostas fundamentadas. O ambiente padrão usa dados fictícios; o integrado
consulta os registros autorizados da usuária e o índice de páginas aprovadas.
O catálogo identifica 20 PDFs, mas não implica que todos estejam autorizados
ou presentes no índice da demonstração.

## 2. Arquitetura

| Camada | Responsabilidade | Onde está |
|---|---|---|
| Interface (PWA) | Telas de conta, perfil, contas, movimentações, painel, reserva, comprovante e assistente; sessão do servidor com `VITE_API_MODO=api`; manifesto, service worker, instalação e bloqueio offline | `apps/web` |
| API | Autenticação por sessão e CSRF, finanças, reserva, comprovantes, chat, memória, logs e erros | `apps/api` |
| Pacote de IA | Pipeline RAG, contratos e agentes, orquestrador | `packages/ai/src/finance_ai` |
| Dados | PostgreSQL (dados e sessões), Chroma (vetores), pasta de comprovantes com expiração | `infra/compose.yaml`, `.runtime/` |

Fluxo de uma pergunta: a PWA chama `POST /api/chat/perguntas`; a API monta o
`ContextoAutorizado` a partir da sessão (usuária, permissões só de leitura,
data, memória e ID de correlação) e executa o grafo LangGraph. O Research busca
nas fontes configuradas, o Analysis monta afirmações citadas, o Validation
confere cada uma e o Communication redige só o que foi aprovado.

- **`CHAT_MODO=fixtures` (padrão da API):** usa evidências financeiras e
documentais fictícias, planejamento e redação por regras, sem Chroma nem
Ollama. É o modo padrão dos testes de backend no CI.
- **`CHAT_MODO=integrado`:** consulta o PostgreSQL da usuária autenticada e
recupera trechos do Chroma. Com `CHAT_OLLAMA_MODELO` vazio, usa regras; com
modelo preenchido, Ollama pode planejar, redigir afirmações e comunicar,
com validação e mecanismos de reserva. O Compose da demonstração usa este
modo, Qwen2.5:3b, 384 tokens de saída e limite de 40 s por chamada, reduzido
pelo prazo restante da etapa. O roteiro histórico registrou 32 trechos de
quatro fontes, não os 20 PDFs identificados.

**Offline (RF19):** o service worker guarda somente a página pública
`/offline.html`. A perda de conexão bloqueia a interface com modal e mantém
formulários em memória; não há fila nem reenvio automático de gravações.
Requisições já enviadas podem concluir no servidor. Logout local é permitido
apenas para sessão local; revogar a sessão do servidor exige conexão. Detalhes: [arquitetura inicial](../arquitetura/arquitetura-inicial.md),
[contratos dos agentes](../arquitetura/agentes/contratos-agentes.md),
[orquestrador](../arquitetura/agentes/orquestrador.md) e
[logs e erros](../arquitetura/logs-e-erros.md).

## 3. Tecnologias

| Área | Tecnologia | Uso |
|---|---|---|
| Interface | React 19, TypeScript 7, React Router 7, Vite 8, Vitest | PWA, rotas, testes da interface |
| API | Python 3.12–3.14, Django 5.2, Django Ninja 1.8 | Rotas, sessão, CSRF, OpenAPI em `contracts/openapi.json` |
| Banco | PostgreSQL 17 (Docker), psycopg 3 | Dados financeiros, sessões, comprovantes |
| Agentes | LangGraph 1.2, LangChain Core 1.8, Pydantic 2.12 | Grafo do fluxo, ferramentas, contratos validados |
| LLM | Ollama com Qwen2.5 (local) | Planejamento do Research por *tool calling* e redação opcional de Analysis e Communication; apenas no modo integrado com modelo configurado |
| RAG | PyMuPDF 1.26, Sentence Transformers com Multilingual E5 Small, ChromaDB 1.5 | Extração, embeddings de 384 dimensões, busca por cosseno |
| Imagem | Pillow 12, Tesseract (`por`) via pytesseract | Validação e leitura de comprovantes |
| Qualidade | unittest, testes Django, Vitest, GitHub Actions | CI para PRs direcionados à `main`: backend, Python/notebooks, web (Vitest e build em modo API) e configuração Compose |

## 4. Métodos

**RAG.** Catálogo com 20 PDFs identificados, três com origem pendente e uma
planilha auxiliar, com origem e SHA-256. O índice integrado usa somente páginas
aprovadas para ingestão; extração por página;
chunking de até 1.000 caracteres com 150 de sobreposição, sem atravessar
páginas; embeddings E5 Small com prefixos `passage:`/`query:`; busca de até 5
trechos com similaridade mínima de 0,85, cada um com documento e página
([pipeline RAG](../desenvolvimento/pipeline-rag.md)).

**Multiagente.** Cada agente tem contrato Pydantic de entrada e saída, com
campos extras recusados e objetos imutáveis. O Analysis não faz contas (os
números vêm do backend). O Validation aplica cinco regras por afirmação:
referências existentes, natureza compatível (`fin:` ou `doc:`), números que
conferem, suporte documental e escopo permitido. Há no máximo uma rodada de
cálculo e uma revisão após reprovação. Cada agente tem prazo (Research 20 s,
Analysis 45 s, Validation 15 s, Communication 45 s, total 120 s). No Compose
integrado, os prazos são 90 s por etapa e 240 s no total; o orçamento de cada
chamada ao Ollama não pode exceder o prazo restante. Falhas de Research,
Analysis ou Validation levam ao caminho seguro do fluxo, sem alteração de dados;
a reprovação de Validation pode gerar revisão ou abstenção. Falhas, timeout ou
redação inválida de Communication resultam no texto literal das afirmações
já aprovadas, conforme o orquestrador.

**Imagem.** Upload validado pelo conteúdo do arquivo (JPEG, PNG, WebP), com
metadados removidos e expiração; OCR com Tesseract em português; interpretação
por regras com estado por campo (`presente`, `ausente`, `ambiguo`); nenhuma
despesa é criada sem confirmação da usuária
([extração de comprovantes](../arquitetura/extracao-comprovantes.md)).

**Segurança.** Toda consulta filtra pela usuária da sessão; os agentes só
leem; identidade informada pela entrada é recusada antes de consultar o banco;
logs com ID de correlação e filtro de sanitização, sem pergunta, resposta,
senha ou imagem.

## 5. Experimentos e métricas

Todas as métricas abaixo trazem o denominador. As avaliações estão versionadas
em [`evaluations/`](../../evaluations/README.md) e podem ser reexecutadas
(seção 9).

### 5.1 LLM puro × RAG × RAG com explicação estruturada

Rodada oficial de 23/11/2026, 12 casos (8 respondíveis e 4 de dado faltante
ou fora de escopo), com revisão humana em 25/11/2026
([relatório comparativo](../../evaluations/rag/relatorio-comparativo.md)).

| Indicador | LLM puro | RAG | RAG estruturado |
|---|---:|---:|---:|
| Aprovação integral | 3/12 | 1/12 | 0/12 |
| Correção integral nos respondíveis | 2/8 | 1/8 | 0/8 |
| Respostas adequadas a dado faltante ou fora de escopo | 1/4 | 0/4 | 0/4 |
| Referências com localização verificada | — | 8/8 | 13/13 |
| Pares afirmação–citação sustentados | — | 2/8 | 13/13 |
| Página esperada no top 5 | — | 5/8 | 5/8 |
| Abstenções do executor | 0/12 | 4/12 | 3/12 |
| Falhas técnicas | 0/12 | 0/12 | 0/12 |

Leitura: o RAG estruturado ganhou em rastreabilidade (13/13), mas nenhuma das
variantes atingiu o gabarito na maioria dos casos. Esse resultado motivou o
desenho multiagente, em que a conferência é uma etapa separada da redação.

### 5.2 Research Agent (planejador por regras)

Casos v1.1 (16 casos, 14 pontuados na seleção de ferramentas), baseline de
18/11/2026 ([avaliação do Research](../../evaluations/research-agent/README.md)).

| Métrica | Resultado |
|---|---:|
| Seleção exata de ferramentas | 11/14 (0,786) |
| Período correto | 5/8 (0,625) |
| Precisão das ferramentas (inclui busca documental) | 11/13 (0,846) |
| Revocação das ferramentas (inclui busca documental) | 11/14 (0,786) |
| Status correto (somente casos com gabarito) | 3/3 (1,000) |
| Violações de isolamento | 0/16 |

Os três erros de seleção são perguntas com sinônimos ("saiu", "entrou",
"guardando dinheiro") que as regras não reconhecem. O planejador com LLM
foi projetado para tratar essas variações, mas não há rodada comparativa
versionada com o mesmo conjunto que comprove a melhoria. Só três casos têm
status esperado: `conceito_50_30_20`, `sem_permissao_financeira` e
`fora_do_escopo`.

### 5.3 Analysis Agent

Casos v1.0, 14 casos, redator por regras
([avaliação do Analysis](../../evaluations/analysis-agent/README.md)): status,
pedido de cálculo, lacunas e valores corretos em 14/14; afirmações rastreáveis
em todos os casos; 0 números sem origem. Um teste roda um redator que inventa
números e confirma que ele nunca passa.

### 5.4 Leitura de comprovantes

Conjunto v1.0 com 47 comprovantes fictícios em 7 categorias (nítido,
degradado, degradado no limite, múltiplos valores, data ausente, sem
estabelecimento, ilegível), Tesseract 5.3.4 (`por`)
([avaliação de comprovantes](../../evaluations/comprovantes/README.md)).

| Campo | Cobertura | Precisão | Erro grave |
|---|---:|---:|---:|
| Valor total | 38/42 | 38/38 | 0/38 |
| Data | 37/41 | 37/37 | 0/37 |
| Estabelecimento | 40/44 (1 aproximado) | 40/40 | 0/40 |

Status correto em 43/47. Os campos não lidos estão todos nos casos de
desfoque forte (3,5 e 4,5): voltam para a usuária preencher, nunca com valor
errado.

### 5.5 Testes automatizados

Resultados do [CI #123](https://github.com/anamattos2/grupo11challenge2/actions/runs/47895888717),
em 07/12/2026 no commit `f3e2a18` (PR #177). O commit de merge `d4e3332`
na `main` tem a mesma árvore de arquivos, confirmada pela comparação dos
commits. Não se trata de nova execução local diretamente na `main`.

| Suíte | Resultado |
|---|---:|
| API (`apps/api`, `manage.py test`, PostgreSQL 17) | 409/409 |
| Pacote de IA (`tests/`, unittest) | 309/315 (6 pulados) |
| Persistência vetorial (ambiente separado com extra `vector`) | 5/5 |
| Interface (`apps/web`, Vitest) | 97/97 (10 arquivos) |
| Build da interface em modo API | Aprovado |
| Validação da configuração Compose | Aprovado |

A suíte vetorial separada não deve ser somada à primeira como se fossem casos
únicos. O CI #123 é a referência principal (primeira tentativa); o #121 também
passou no mesmo commit e o #122 passou na segunda tentativa após falha no
download de onnxruntime no job python-and-notebooks. Os testes de configuração e de
transporte com servidor HTTP fictício não comprovam inferência com Ollama real.
Os testes Playwright e a demonstração integrada real não fazem parte deste CI.

## 6. Rastreabilidade

Cada requisito RF01–RF20 e RNF01–RNF11 tem sua issue, PR e evidência na
[matriz de evidências](matriz-evidencias.md). As evidências de cada entrega
estão em `docs/desenvolvimento/evidencias-*.md`.

## 7. Limitações

- **Qualidade das respostas educativas.** Na avaliação oficial, a aprovação
  integral ficou em 3/12 (LLM puro), 1/12 (RAG) e 0/12 (RAG estruturado), e a
  busca acertou a página em 5/8 casos. A rastreabilidade melhorou; a
  pertinência das respostas, ainda não.
- **O Validation mede palavras, não significado.** A cobertura é a fração de
  palavras de conteúdo presentes no trecho. Uma inversão sem negação explícita
  pode passar, e uma paráfrase fiel pode ser reprovada.
- **Planejador por regras.** Erra perguntas com sinônimos (3/14 casos). O
  planejador com LLM local busca tratar esses casos, mas não há avaliação
  comparativa versionada com o mesmo conjunto.
- **Dados autodeclarados.** Não há integração bancária: saldos e valores são
  os que a usuária informa.
- **OCR avaliado só com imagens sintéticas.** Fotos reais de papel térmico,
  com sombra e perspectiva, tendem a ter cobertura menor.
- **Escopo da CI.** Inclui Vitest, build, backend com PostgreSQL e testes
  vetoriais, mas não executa a PWA no navegador com Playwright nem a
  demonstração completa com Chroma e Ollama reais. O guia integrado registra
  execuções históricas, sem SHA exato da árvore originalmente testada, e a
  revalidação de 09/12/2026 no commit `2b4fe43`, com timeout curto e Ollama
  desligado e religado.
- **Prazos e desempenho.** Os valores padrão do grafo são propostas. O perfil
  integrado usa 90 s por etapa e 240 s no total. Os rastros históricos
  registraram somas de etapas de 68,6 s e 69,0 s; não são medidas de latência
  total percebida nem prova de desempenho no commit atual. O modelo 7B não
  carregou no ambiente de cerca de 8 GB de memória; o perfil 3B foi adotado.

## 8. Lições aprendidas

1. **Contratos antes dos agentes.** Definir as entradas e saídas em Pydantic
   (S4-01) antes de implementar permitiu desenvolver os quatro agentes em
   paralelo e trocar regras por LLM sem quebrar os vizinhos.
2. **Separar quem escreve de quem confere.** A avaliação do RAG mostrou que um
   modelo sozinho não garante respostas corretas. Tirar a conferência do
   redator e torná-la uma etapa com regras explícitas foi a decisão que mais
   aumentou a confiança no sistema.
3. **Métrica com denominador evita conclusão apressada.** Publicar 1/12 em vez
   de "o RAG melhorou a rastreabilidade" deixou claro o que ainda falta e
   orientou o trabalho seguinte.
4. **Reserva determinística para cada uso de LLM.** O planejador por regras e
   o texto literal aprovado mantêm o app funcionando quando o Ollama está fora
   do ar, e tornam a CI reproduzível.
5. **Vincular resultados à versão executada.** O guia da #102 distingue
   evidências históricas das validações que ainda precisam ser repetidas.
   Registrar SHA, modelo, configuração e denominadores junto ao resultado
   evita atribuir a uma nova versão testes feitos em código anterior.
6. **PRs pequenos e empilhados exigem sincronização.** PRs baseados em outros
   PRs (#150 → #151 → #157) precisaram de rebase quando a base foi integrada.
   Trazer a branch para a `main` logo após cada merge reduz conflitos.

## 9. Reprodução

Pré-requisitos: Python 3.12 a 3.14, Node.js 22+, Docker/Compose, PostgreSQL
17 e Tesseract com `por`. Consulte o [guia de instalação do backend](../desenvolvimento/instalacao-backend.md)
para preparar `.env` local com dados fictícios, instalar Tesseract e fontes
de teste. No Ubuntu, por exemplo: `sudo apt-get install tesseract-ocr tesseract-ocr-por fonts-dejavu-core`.
No macOS: `brew install tesseract tesseract-lang`. Confira `tesseract --list-langs`.

Execute da raiz do repositório, em Bash/zsh, com ambiente isolado e sem
sobrescrever uma configuração local existente:

```bash
# Preparação
python3 -m venv .venv-api
source .venv-api/bin/activate
python -m pip install -r apps/api/requirements.txt
python -m pip install --editable './packages/ai[documents,agents]'
python -m pip check
# Crie .env a partir de .env.example se ainda não existir e configure o banco.
docker compose --env-file .env -f infra/compose.yaml up -d --wait
python apps/api/manage.py migrate --noinput
export CHAT_MODO=fixtures

# Testes (subshells preservam a raiz do repositório)
(cd apps/api && python manage.py test)
python -m unittest discover -s tests
(cd apps/web && npm ci && npm test && npm run build)

# Avaliações com regras e dados fictícios
python scripts/avaliar_research.py
python scripts/avaliar_analysis.py
(cd apps/api && python manage.py avaliar_comprovantes)
(cd apps/api && python manage.py demonstrar_multimodal)
```

Para a persistência vetorial, instale `./packages/ai[vector]` em um ambiente
virtual separado e execute `python -m unittest discover -s tests -p 'test_vector_index.py' -v`.
Para o transporte Ollama, instale também `./packages/ai[agents,llm]`. Para
Playwright, execute `(cd apps/web && npx playwright install chromium && npm run test:e2e)`.
A demonstração real segue o [guia integrado](../desenvolvimento/aplicacao-integrada.md).

A avaliação LLM × RAG exige o índice Chroma (`scripts/preparar_indice_academico.py`)
e o Ollama com o modelo registrado; o procedimento está em
[variante RAG](../../evaluations/rag/variante-rag.md).

## 10. Referências

1. LEWIS, P. et al. *Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks*. NeurIPS, 2020. <https://arxiv.org/abs/2005.11401>.
2. WANG, L. et al. *Multilingual E5 Text Embeddings: A Technical Report*. arXiv:2402.05672, 2024.
3. LangChain. *LangGraph*. <https://langchain-ai.github.io/langgraph/>.
4. Chroma. *Chroma documentation*. <https://docs.trychroma.com/>.
5. Django Software Foundation. *Django 5.2 documentation*. <https://docs.djangoproject.com/en/5.2/>.
6. Tesseract OCR. *Tesseract Open Source OCR Engine*. <https://github.com/tesseract-ocr/tesseract>.
