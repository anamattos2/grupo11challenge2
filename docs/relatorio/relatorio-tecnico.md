# Relatório técnico — ContaComEla (S7-02 / #104)

Desafio 02 · Grupo 11 · Residência em Inteligência Artificial. Estado verificado
em 07/12/2026 contra a `main` (commit `404aed8`). Todos os dados de teste e de
avaliação são fictícios.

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
conferidas contra os dados da usuária ou contra um corpus de 20 documentos
públicos de educação financeira, sempre com a fonte.

## 2. Arquitetura

| Camada | Responsabilidade | Onde está |
|---|---|---|
| Interface (PWA) | Telas de conta, perfil, contas, movimentações, painel, reserva, comprovante e assistente; sessão do servidor com `VITE_API_MODO=api` | `apps/web` |
| API | Autenticação por sessão e CSRF, finanças, reserva, comprovantes, chat, memória, logs e erros | `apps/api` |
| Pacote de IA | Pipeline RAG, contratos e agentes, orquestrador | `packages/ai/src/finance_ai` |
| Dados | PostgreSQL (dados e sessões), Chroma (vetores), pasta de comprovantes com expiração | `infra/compose.yaml`, `.runtime/` |

Fluxo de uma pergunta: a PWA chama `POST /api/chat/perguntas`; a API monta o
`ContextoAutorizado` a partir da sessão (usuária, permissões só de leitura,
data, memória e ID de correlação) e executa o grafo LangGraph. O Research busca
no Chroma e nas ferramentas de leitura da API, o Analysis monta afirmações
citadas, o Validation confere cada uma e o Communication redige só o que foi
aprovado. Detalhes: [arquitetura inicial](../arquitetura/arquitetura-inicial.md),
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
| LLM | Ollama com Qwen2.5 (local) | Planejamento do Research por *tool calling* e redação opcional do Communication |
| RAG | PyMuPDF 1.26, Sentence Transformers com Multilingual E5 Small, ChromaDB 1.5 | Extração, embeddings de 384 dimensões, busca por cosseno |
| Imagem | Pillow 12, Tesseract (`por`) via pytesseract | Validação e leitura de comprovantes |
| Qualidade | unittest, testes Django, Vitest, GitHub Actions | Testes automatizados e CI a cada PR |

## 4. Métodos

**RAG.** Catálogo de 20 PDFs com origem e SHA-256; extração por página;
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
Analysis 45 s, Validation 15 s, Communication 45 s, total 120 s), e qualquer
erro termina em abstenção, pedido de complemento ou falha, com mensagem fixa.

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
(seção 8).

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
| Precisão das operações | 0,846 |
| Revocação das operações | 0,786 |
| Status correto | 16/16 |
| Violações de isolamento | 0/16 |

Os três erros de seleção são perguntas com sinônimos ("saiu", "entrou",
"guardando dinheiro") que as regras não reconhecem; o planejador com LLM existe
para cobrir esse caso.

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

Executados em 07/12/2026 na `main` (`404aed8`):

| Suíte | Resultado |
|---|---:|
| API (`apps/api`, `manage.py test`) | 405/405 |
| Pacote de IA (`tests/`, unittest) | 291/297 (6 pulados por exigirem modelo ou serviço externo) |
| Interface (`apps/web`, Vitest) | 80/80 |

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
  planejador com LLM local cobre isso, mas não foi avaliado com o mesmo
  conjunto na CI.
- **Dados autodeclarados.** Não há integração bancária: saldos e valores são
  os que a usuária informa.
- **OCR avaliado só com imagens sintéticas.** Fotos reais de papel térmico,
  com sombra e perspectiva, tendem a ter cobertura menor.
- **CI sem modo integrado.** A integração contínua não roda o chat com Chroma
  e Ollama reais; esses caminhos foram verificados localmente.
- **Prazos dos agentes são propostas.** Os valores (20, 45, 15, 45 e 120 s)
  não foram medidos com o Ollama em hardware de referência.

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
5. **Atribuir a issue antes de começar.** Em S6, duas issues (#100 e #101)
   tiveram implementações paralelas porque o trabalho começou antes da
   atribuição. Atribuir e comentar na issue antes do primeiro commit evita
   retrabalho.
6. **PRs pequenos e empilhados exigem sincronização.** PRs baseados em outros
   PRs (#150 → #151 → #157) precisaram de rebase quando a base foi integrada.
   Trazer a branch para a `main` logo após cada merge reduz conflitos.

## 9. Reprodução

```bash
# Testes
cd apps/api && python manage.py test
cd ../.. && python -m unittest discover -s tests
cd apps/web && npm test

# Avaliações
python scripts/avaliar_research.py
python scripts/avaliar_analysis.py
cd apps/api && python manage.py avaliar_comprovantes
cd apps/api && python manage.py demonstrar_multimodal
```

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
