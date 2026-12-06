# Demonstração e arquitetura multiagente

Entrega S4-08 da [issue #82](https://github.com/anamattos2/grupo11challenge2/issues/82).
A demonstração executa o orquestrador com os quatro agentes e fontes fictícias
locais. A configuração usa regras para planejamento e redação e dispensa
banco de dados, Chroma, Ollama e credenciais.

## Responsabilidades e interação

```mermaid
flowchart TD
    I["Pergunta e contexto autorizado"] --> R["Research busca documentos e consulta dados autorizados"]
    R -->|"Evidências identificadas"| A["Analysis formula afirmações ligadas a evidências"]
    R -->|"Sem suporte ou fonte indisponível"| E["Abstenção ou falha"]
    A -->|"Pedido de cálculo dentro do limite de rodadas"| R
    A -->|"Dado que a usuária precisa fornecer"| D["Pedido de complemento"]
    A -->|"Afirmações e referências"| V["Validation confere suporte e consistência"]
    V -->|"Reprovação com revisão disponível"| A
    V -->|"Reprovação após o limite de revisões"| E
    V -->|"Afirmações aprovadas"| C["Communication redige a resposta"]
    C -->|"Redação conferida ou texto literal aprovado"| F["Resposta final com fontes, ligações e rastro"]
```

O [grafo LangGraph](../../../packages/ai/src/finance_ai/agents/grafo.py) aplica
as [regras de transição](../../../packages/ai/src/finance_ai/agents/fluxo.py) e os
[prazos do orquestrador](orquestrador.md). O
[diagrama completo do grafo](../../../contracts/agentes/fluxo.mmd) inclui as
transições implementadas.

| Agente | Código | Entrada e saída |
|---|---|---|
| Research | [research.py](../../../packages/ai/src/finance_ai/agents/research.py) | `EntradaPesquisa` → `SaidaPesquisa` |
| Analysis | [analysis.py](../../../packages/ai/src/finance_ai/agents/analysis.py) | `EntradaAnalise` → `SaidaAnalise` |
| Validation | [validation.py](../../../packages/ai/src/finance_ai/agents/validation.py) | `EntradaValidacao` → `SaidaValidacao` |
| Communication | [communication.py](../../../packages/ai/src/finance_ai/agents/communication.py) | `EntradaComunicacao` → `SaidaComunicacao` |

As entradas, saídas e a `RespostaFinal` têm [schemas JSON e exemplos versionados](../../../contracts/agentes/README.md).
Na resposta, `ligacoes` associa afirmações a evidências e `etapas` registra
papel, status, duração, referências consumidas e produzidas, além de código de
falha ou decisão quando aplicável.

## Executar a demonstração

Na raiz do repositório, com Python e um ambiente virtual ativo:

```bash
python -m pip install --editable './packages/ai[agents]'
python scripts/demonstrar_multiagente.py
python -m unittest discover -s tests -p 'test_cenarios_multiagente.py'
```

| Cenário | Resultado esperado |
|---|---|
| Pergunta mista sobre despesas e reserva | `respondida`, quatro etapas e fontes `fin:` e `doc:` ligadas às afirmações |
| Pergunta sem suporte nas fixtures | `abstencao` após Research, sem fontes |
| Fonte financeira indisponível | `falha` após Research, com motivo `falha_pesquisa` |

A [saída registrada da demo](../../desenvolvimento/evidencias-s4-08.json)
contém os três resultados e seus rastros. Compare estados, etapas e referências
com a sua execução. As durações variam. A [matriz da S4-07](../../desenvolvimento/evidencias-s4-07.md)
documenta também reprovação, revisão e inconsistências entre agentes.
