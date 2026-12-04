# Agentes: o que está acontecendo aqui

Esta pasta guarda a camada de IA que responde às perguntas da usuária no chat.
Uma pergunta passa por quatro agentes, cada um com um papel só:

```
pergunta → Research → Analysis → Validation → Communication → resposta
           (busca)    (conclui)  (confere)    (redige)
```

- **Research** busca evidências: trechos do corpus educativo e números dos
  registros financeiros da própria usuária. Não interpreta nada.
- **Analysis** transforma evidências em afirmações curtas, cada uma ligada às
  evidências que a sustentam. Se faltar um número, pede um cálculo ao backend.
- **Validation** confere se cada afirmação está sustentada. Se não estiver, a
  resposta não sai.
- **Communication** escreve a resposta em português usando só o que foi aprovado.

Quando não há base para responder, o sistema diz isso. Ele não inventa uma
resposta.

## Onde está cada coisa

| Arquivo | O que faz | Issue |
|---|---|---|
| `contratos.py` | Formato exato de entrada e saída de cada agente (Pydantic) | S4-01 / #75 |
| `fluxo.py` | Regras de aprovação, abstenção e falha, em funções puras | S4-01 / #75 |
| `grafo.py` | O mesmo fluxo montado no LangGraph | S4-01 / #75 |
| `research.py`, `planejador.py`, `ferramentas.py` | Research Agent: planeja, chama ferramentas, devolve evidências | S4-02 / #76 |
| `backend.py` | Liga a Research às ferramentas financeiras reais do backend | S4-02 / #76 + BE-06 / #88 |
| `fixtures.py`, `fixtures/` | Dados fictícios para desenvolver e testar sem banco | S4-02 / #76 |
| `avaliacao.py` | Mede se o planejador escolhe as ferramentas certas | S4-02 / #76 |
| `analysis.py` | Analysis Agent: diagnostica o que a pergunta precisa, pede cálculo ou aponta lacuna, redige afirmações | S4-03 / #77 |
| `redacao.py` | Números só por referência: marcadores `{{id|chave}}` trocados pelos valores do backend | S4-03 / #77 |
| `avaliacao_analysis.py` | Mede status, lacunas, valores e números sem origem da Analysis | S4-03 / #77 |
| `validation.py`, `communication.py` | Validation e Communication Agents | S4-04 / #78 e S4-05 / #79 |
| `prazos.py` | Prazo por agente e total do fluxo (`PrazosFluxo`, `executar_com_prazo`) e limite de chamadas em andamento (`LimiteChamadas`); o rastro com IDs e o `registrar` ficam em `grafo.py` | S4-06 / #80 |

Os quatro agentes estão implementados. O orquestrador (`grafo.py`) aplica
prazos, registra o rastro e só chama ferramentas de leitura; ver
[orquestrador](../../../../../docs/arquitetura/agentes/orquestrador.md).

## Como a Analysis evita conta inventada

Quem redige (regras ou LLM) não escreve valores. Escreve um marcador, como
`{{fin:resumo_transacoes:cad0c2b2ac81|despesas}}`, e o código troca pelo valor
que o backend calculou (`R$ 1.850,40`). Qualquer algarismo fora de marcador
numa afirmação sobre dados pessoais é recusado. Se falta um número, a Analysis
pede ao backend; se o dado não existe, diz o que falta.

## Protótipo ou real?

Toda evidência diz de onde veio (`origem.sintetica`), e toda pesquisa diz se
usou alguma fixture (`modo = "prototipo_fixtures"` ou `"integrado"`). Hoje:

| Peça | Fixture | Real |
|---|---|---|
| Busca no corpus | `RetrieverFixture` (por palavras) | `RetrieverChroma`, pronto, espera o merge da #67 |
| Dados financeiros | `ConsultaFinanceiraFixture` | `FonteFinanceiraBackend`, pronto, testado contra a BE-06 (#88) |
| Planejamento | `PlanejadorPorRegras` | `PlanejadorLLM` com Ollama local (opcional) |

A fixture financeira segue as mesmas regras da BE-06. Um teste confere que,
para os mesmos dados, as duas produzem a mesma evidência.

## Segurança em uma frase

O modelo nunca escolhe de quem são os dados: a usuária vem da sessão, entra
pelo código, fica fora do que o modelo vê, e cada ferramenta confere de novo.

## Para rodar

```bash
python -m pip install --editable './packages/ai[documents,agents]'
python -m finance_ai.agents.research "Quanto gastei com despesas essenciais em outubro?"
python -m unittest discover -s tests
python scripts/avaliar_research.py
python -m finance_ai.agents.analysis "Gastei mais em outubro ou em setembro?"
python scripts/avaliar_analysis.py
```

Documentação completa:
[contratos e fluxo](../../../../../docs/arquitetura/agentes/contratos-agentes.md) ·
[Research Agent](../../../../../docs/arquitetura/agentes/research-agent.md) ·
[Analysis Agent](../../../../../docs/arquitetura/agentes/analysis-agent.md) ·
[orquestrador](../../../../../docs/arquitetura/agentes/orquestrador.md) ·
[demonstração multiagente](../../../../../docs/arquitetura/agentes/demo-multiagente.md) ·
[avaliação](../../../../../evaluations/research-agent/README.md).
