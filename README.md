# grupo11challenge2

PWA de gestão financeira para mulheres em início de carreira, com foco na
construção de uma reserva de emergência. Projeto da Residência em Inteligência
Artificial — Desafio 02, Grupo 11.

## Executar a aplicação integrada

O [guia de execução integrada](docs/desenvolvimento/aplicacao-integrada.md)
reúne web, Django, PostgreSQL, Chroma, Ollama, quatro agentes, memória e OCR
para demonstração local com dados fictícios. Inclui preparo do índice e dos
modelos, migrações e carga optativa. Não exige acesso a sistemas bancários.

Entrega da [#102](https://github.com/anamattos2/grupo11challenge2/issues/102),
com logs/erros (#101) e PWA/offline (#94). O guia registra a reprodução em
volumes novos, regressão automatizada, consultas com LLM real e limites de
latência. A conclusão da issue depende da revisão e integração dos PRs.

## Planejamento técnico

- [Escopo e requisitos do MVP](docs/definicao/escopo-requisitos.md)
- [Stakeholders e personas de referência](docs/definicao/stakeholders-personas.md)
- [Cenário, público, problema e Essential Question](docs/definicao/cenario-problema.md)
- [Como contribuir: branches, commits, revisão e definição de pronto](CONTRIBUTING.md)
- [Política de versionamento e preservação de pesquisa](docs/desenvolvimento/versionamento.md)
- [Arquitetura inicial e responsabilidades](docs/arquitetura/arquitetura-inicial.md)
- [Ambiente de desenvolvimento e organização do monorepositório](docs/desenvolvimento/ambiente.md)
- [Instalação do backend: Docker, PostgreSQL e Django](docs/desenvolvimento/instalacao-backend.md)
- [Ambiente integrado para desenvolvimento local (API e web no host)](docs/desenvolvimento/ambiente-integrado.md); para a demonstração, use o [guia de execução integrada](docs/desenvolvimento/aplicacao-integrada.md)
- [Experimentos RAG preservados](experiments/rag/README.md)
- [Issue #55 — BASE-01](https://github.com/anamattos2/grupo11challenge2/issues/55)

A arquitetura descreve o sistema a construir. Os notebooks e scripts existentes
são experimentos de referência e não representam funcionalidades do produto
concluídas. A implementação e a organização do monorepositório serão realizadas
incrementalmente em issues e pull requests próprios.

## Executar somente a base do pacote de IA

Com Python 3.12 a 3.14, na raiz do repositório:

```bash
python3 -m venv .venv
.venv/bin/python -m pip install --editable ./packages/ai
.venv/bin/python -m pip check
.venv/bin/python -m finance_ai
python3 scripts/verificar_legado.py
```

Esta verificação instala apenas a base do pacote de IA, sem modelos ou
serviços externos. A interface e seus modos estão em
[apps/web](apps/web/README.md); as rotas financeiras implementadas estão em
[apps/api](apps/api/README.md). Instruções para Windows, configuração e limites estão no
[guia do ambiente](docs/desenvolvimento/ambiente.md).
