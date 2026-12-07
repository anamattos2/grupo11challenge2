# Ambiente integrado para desenvolvimento local

Referência: [S6-04 / #102](https://github.com/anamattos2/grupo11challenge2/issues/102).
Este guia sobe o aplicativo inteiro em uma máquina local para desenvolver e
depurar: banco PostgreSQL em Docker, e API Django, índice vetorial (Chroma), os
quatro agentes com memória do chat e a interface web rodando direto no host.
Todos os dados são fictícios ou cadastrados à mão no aplicativo. Nada exige
acesso a banco, Open Finance ou serviço pago.

> **Para a demonstração, use o [guia de execução integrada](aplicacao-integrada.md)**,
> que sobe tudo com Docker Compose (web, API, banco, Chroma, Ollama e OCR) e
> carrega a usuária fictícia `demo102`. Este guia é para quem vai alterar o
> código e precisa do `runserver` e do `npm run dev` com recarga automática.

> **Estado deste rascunho.** Os comandos vêm dos guias já mergeados na `main`
> ([backend](instalacao-backend.md), [índice](indice-vetorial.md),
> [API](../../apps/api/README.md), [web](../../apps/web/README.md)) e não foram
> executados de ponta a ponta em uma máquina limpa. A regressão final (#103)
> deve rodar este roteiro do zero e corrigir o que falhar.

Execute os comandos na raiz do repositório, salvo indicação diferente. Os
exemplos usam macOS/Linux; no Windows PowerShell, use os equivalentes da
[seção 7 do guia do backend](instalacao-backend.md#7-comandos-no-windows-powershell)
(`.venv-api\Scripts\python.exe` no lugar de `.venv-api/bin/python`).

## 1. O que sobe e em que porta

| Peça | O que é | Endereço |
|---|---|---|
| PostgreSQL 17 | Dados da usuária (contas, receitas, despesas, reserva, sessões, memória do chat) | `127.0.0.1:5432` (Docker) |
| API Django / Ninja | Regras financeiras, sessão, chat, comprovantes | `http://127.0.0.1:8000` |
| Índice Chroma | Trechos das fontes educativas (RAG) | pasta `.runtime/chroma` |
| Agentes | Research, Analysis, Validation e Communication, dentro da API | sem porta própria |
| Ollama (opcional) | LLM local para planejar e redigir | `http://localhost:11434` |
| Tesseract (opcional) | OCR local dos comprovantes | sem porta própria |
| Web (Vite) | Interface PWA | `http://localhost:5173` |

## 2. Ferramentas necessárias

| Ferramenta | Versão | Obrigatória | Como conferir |
|---|---|---|---|
| Git | Atual | Sim | `git --version` |
| Python | 3.12 a 3.14 | Sim | `python3 --version` |
| Docker com Compose V2 | Atual | Sim (ou PostgreSQL 17 instalado) | `docker compose version` |
| Node.js | 22 ou superior | Sim | `node --version` |
| Tesseract com idioma `por` | Atual | Só para ler comprovantes | `tesseract --list-langs` |
| Ollama com modelo que aceite ferramentas | Atual | Não: sem ele, os agentes usam regras | `ollama list` |

Instalação do Docker e do Tesseract: [guia do backend](instalacao-backend.md).

## 3. Banco e API

```bash
cp .env.example .env
```

**Antes de subir o banco pela primeira vez**, troque `POSTGRES_PASSWORD` no
`.env` (o valor de exemplo é só um marcador). O PostgreSQL só aplica a senha
quando cria o volume: se o banco já subiu com a senha antiga, trocar depois faz o
`migrate` falhar com `password authentication failed`, e é preciso recriar o
volume com `docker compose --env-file .env -f infra/compose.yaml down -v`
(isso apaga os dados locais).

```bash
docker compose --env-file .env -f infra/compose.yaml up -d --wait

python3 -m venv .venv-api
.venv-api/bin/python -m pip install -r apps/api/requirements.txt
.venv-api/bin/python -m pip install --editable './packages/ai[agents]'
.venv-api/bin/python -m pip check

.venv-api/bin/python apps/api/manage.py check
.venv-api/bin/python apps/api/manage.py migrate
```

Sem `[agents]`, a API sobe, mas o chat responde `503`.

Confira o banco e a API:

```bash
docker compose --env-file .env -f infra/compose.yaml ps        # healthy
.venv-api/bin/python apps/api/manage.py migrate --check        # sem saída
```

## 4. Índice vetorial (RAG)

O catálogo `knowledge/catalogo.json` tem 24 fontes; 5 estão aprovadas para
ingestão e entram no índice padrão (32 trechos, segundo
[evidencias-s6-01](evidencias-s6-01.md)). As demais pertencem ao protótipo
acadêmico local e dependem dos PDFs em `fontes/`.

```bash
.venv-api/bin/python -m pip install --editable './packages/ai[vector]'
.venv-api/bin/python -m finance_ai.vector_index --db .runtime/chroma
```

A saída é um JSON com o nome da coleção (`collection`). Anote esse nome: o chat
integrado precisa dele. A primeira execução baixa o modelo de embeddings
(Multilingual E5 Small) e precisa de internet. Reexecutar com os mesmos dados
reaproveita a coleção.

Para o acervo acadêmico completo (20 PDFs, uso local e não comercial):

```bash
python3 scripts/preparar_indice_academico.py
```

Isso cria `.runtime/chroma-academico-local` e o relatório
`.runtime/indice-academico-local.json`, com o nome da coleção em `collection`.
Detalhes em [índice vetorial](indice-vetorial.md).

## 5. Chat integrado

No `.env`, troque `CHAT_MODO=fixtures` (já ativo no exemplo) por
`CHAT_MODO=integrado`, sem duplicar a linha. Depois descomente
`CHAT_CHROMA_DB` e `CHAT_CHROMA_COLECAO` e aponte para o índice que você criou
na seção 4. O `.env.example` traz a pasta do acervo acadêmico
(`.runtime/chroma-academico-local`); para o índice padrão, troque por
`.runtime/chroma`. A pasta e a coleção precisam ser do mesmo índice:

```bash
CHAT_MODO=integrado
# Índice padrão; para o acervo acadêmico, use .runtime/chroma-academico-local.
CHAT_CHROMA_DB=.runtime/chroma
CHAT_CHROMA_COLECAO=<collection do mesmo índice, seção 4>
# Opcional: LLM local para planejar e redigir. Vazio usa só regras.
# CHAT_OLLAMA_MODELO=qwen2.5:7b
```

| Modo | Dados | Documentos | LLM |
|---|---|---|---|
| `fixtures` (padrão) | Fictícios fixos | Fictícios fixos | Nenhum |
| `integrado` | Os cadastrados pela usuária | Chroma | Ollama, se `CHAT_OLLAMA_MODELO` estiver preenchido |

Com Ollama, instale também o extra `llm` (`langchain-ollama`); sem ele, com
`CHAT_OLLAMA_MODELO` preenchido, toda pergunta responde `503`:

```bash
.venv-api/bin/python -m pip install --editable './packages/ai[agents,llm]'
```

Rode antes `ollama pull <modelo>` e deixe o servidor ativo em
`OLLAMA_BASE_URL`. **O LLM ainda não foi exercitado de ponta a ponta**
([evidencias-s6-01](evidencias-s6-01.md)); a demonstração confirmada usa regras.
A memória do chat (`CHAT_MEMORIA_*`) fica ligada por padrão, com 5 turnos.

A primeira pergunta no modo `integrado` leva cerca de 23 s, porque o modelo de
embeddings carrega uma vez por processo. As seguintes levam cerca de 0,1 s.

Suba o servidor:

```bash
.venv-api/bin/python apps/api/manage.py runserver
```

Em outro terminal: `curl http://127.0.0.1:8000/api/health` deve responder
`{"status": "ok", "database": "ok"}`.

## 6. Interface web

```bash
cd apps/web
npm ci
VITE_API_MODO=api VITE_COMPROVANTES_MODO=api npm run dev      # http://localhost:5173
```

No Windows PowerShell:
`$env:VITE_API_MODO = "api"; $env:VITE_COMPROVANTES_MODO = "api"; npm run dev`.

- O Vite encaminha `/api` para `localhost:8000`. O `.env` já inclui
  `http://localhost:5173` em `DJANGO_CSRF_TRUSTED_ORIGINS`; abra o app por esse
  endereço, não por `127.0.0.1`.
- Sem `VITE_API_MODO=api`, a interface usa a demonstração local (mocks) e não
  precisa do backend.
- Para testar só o chat contra o servidor, use `VITE_CHAT_MODO=api npm run dev`.
- Com `VITE_API_MODO=api`, **conta, perfil, contas, painel, movimentações
  (receitas, despesas e categorias), reserva e assistente** usam o servidor.
  A renda continua com dados fictícios. A faixa "Demonstração" da tela diz o
  que é servidor e o que é fictício.
- A tela **Comprovante** só usa o servidor com `VITE_COMPROVANTES_MODO=api`;
  sem essa variável, ela continua na demonstração local.
- Instalação e uso offline da PWA: sem conexão, o app mostra a tela de sem
  conexão e não enfileira operações
  ([README do web](../../apps/web/README.md)).

### Usuária de demonstração

Pelo app: **Começar do zero** cria a conta (`POST /api/auth/cadastro`) com um
e-mail fictício e senha de pelo menos 8 caracteres. Pelo terminal:

```bash
.venv-api/bin/python apps/api/manage.py criar_usuaria ana.ficticia
```

No primeiro acesso, o app leva a **Perfil e contas**: informe o nome de exibição
e a previsibilidade da renda, e cadastre uma conta com o saldo que você declara.

## 7. Roteiro da demonstração

Use sempre dados fictícios.

1. **Dados cadastrados.** Entre com a usuária e cadastre uma conta com saldo.
   Em **Movimentações**, crie as categorias (marque as essenciais) e cadastre
   receitas e despesas de outubro e novembro, os meses usados nas perguntas
   abaixo. O mês corrente não entra na média da reserva.
2. **Reserva com fontes.** Abra a reserva (meta, saldo, progresso) e pergunte no
   Assistente: "Quanto gastei com despesas essenciais em outubro?" e "Como
   organizar as receitas e despesas no orçamento familiar?". A resposta traz
   fontes numeradas, os limites e o rastro dos quatro agentes. Cada usuária só
   vê os próprios valores.
3. **Memória.** Faça uma pergunta de seguimento ("e em novembro?"). A conversa
   lembra até 5 turnos e recomeça vazia após 30 minutos sem perguntas.
4. **Comprovante.** Em **Comprovante**, escolha o arquivo
   `apps/web/public/exemplos/comprovante-sintetico.png` (recibo fictício de
   padaria, R$ 19,40 em 03/10/2026) ou outra imagem fictícia (JPEG, PNG ou WebP
   até 5 MB). O botão "Usar comprovante de exemplo" e o arquivo `.svg` servem
   só para a demonstração local: a API recusa SVG com
   `415 formato_nao_suportado`. A leitura exige o Tesseract; sem ele,
   a rota responde `503 ocr_nao_instalado` e a tela mostra a falha (dá para
   preencher a prévia à mão). Revise os campos, escolha uma categoria de
   despesa e confirme: a despesa é registrada uma única vez, e reenviar a
   mesma imagem pede confirmação de que é outra despesa.
   Pelo terminal, sem gravar nada no banco, `manage.py demonstrar_multimodal`
   mostra chat e comprovante com os cenários de falha, e
   `manage.py avaliar_comprovantes` mede a leitura por campo
   ([avaliação de comprovantes](../arquitetura/avaliacao-comprovantes.md)).
5. **Falhas seguras.** Mostre cada caso e a mensagem esperada:

| Situação | Como provocar | Resultado esperado |
|---|---|---|
| Pergunta sem fonte | "O que é uma reserva de emergência?" no índice padrão | Estado `abstencao` na resposta do chat (o Research Agent registra `sem_evidencias`), sem inventar resposta |
| Chat sem camada de IA | Instalar a API sem `[agents]` | `503` e aviso na tela |
| Sem OCR | Sem Tesseract, enviar comprovante | `503 ocr_nao_instalado` |
| Sessão vencida | Apagar o cookie ou esperar 8 horas | Volta para **Entrar** com aviso |
| Servidor fora do ar | Parar o `runserver` | "Não foi possível falar com o servidor agora." |
| Banco fora do ar | Parar o PostgreSQL com a API no ar | `503 banco_indisponivel` com `correlation_id`, sem detalhes internos ([logs e erros](../arquitetura/logs-e-erros.md)) |
| Sem rede | Desligar a conexão com o app aberto | Tela de sem conexão, sem fila de operações |

Fluxo dos agentes sem a API, com métricas por etapa (Chroma real, dados
fictícios fixos):

```bash
.venv-api/bin/python scripts/fluxo_integrado.py --db .runtime/chroma --colecao <nome> \
  "Como montar uma reserva de emergência?" "Quanto gastei com despesas essenciais em outubro?"
```

Demonstração multiagente sem banco, Chroma nem Ollama:
[demo-multiagente](../arquitetura/agentes/demo-multiagente.md).

## 8. Testes

```bash
cd apps/api && ../../.venv-api/bin/python manage.py test          # backend
cd ../.. && .venv-api/bin/python -m unittest discover -s tests     # camada de IA
cd apps/web && npm test && npm run build                           # web
```

Os testes do backend criam um banco temporário: o usuário do PostgreSQL precisa
de `CREATEDB` (o usuário do `compose` já tem). Testes com OCR real e com Chroma
persistente são pulados quando Tesseract ou o extra `[vector]` não estão
instalados.

## 9. Manutenção

| Ação | Comando |
|---|---|
| Limpar sessões vencidas e memória expirada (a cada 15 minutos em uma implantação) | `.venv-api/bin/python apps/api/manage.py limpar_sessoes` |
| Apagar comprovantes vencidos (72 horas) | `.venv-api/bin/python apps/api/manage.py limpar_comprovantes` |
| Parar o banco e manter os dados | `docker compose --env-file .env -f infra/compose.yaml down` |
| Apagar o banco local | `docker compose --env-file .env -f infra/compose.yaml down -v` |

## 10. Problemas comuns

| Sintoma | Causa provável | Solução |
|---|---|---|
| Chat responde `503` | Falta `[agents]`, ou `CHAT_MODO=integrado` sem `CHAT_CHROMA_DB` e `CHAT_CHROMA_COLECAO` | Instale o extra e preencha as variáveis |
| Chat responde `503` com Ollama | `CHAT_OLLAMA_MODELO` preenchido sem o extra `[llm]` | Instale `./packages/ai[agents,llm]` (seção 5) |
| `migrate` falha com `password authentication failed` | `POSTGRES_PASSWORD` trocada depois de o banco já ter subido | `docker compose --env-file .env -f infra/compose.yaml down -v` e suba de novo (apaga os dados locais) |
| Chat responde "sem evidências" a tudo | Coleção de um índice e `CHAT_CHROMA_DB` de outro, ou pergunta fora das fontes aprovadas | Use a pasta e o `collection` do mesmo índice (seção 4) e perguntas do tema |
| Primeira pergunta lenta (cerca de 23 s) | Carga única do modelo de embeddings | Aguarde; as seguintes são rápidas |
| `403` ao entrar ou salvar pelo web | Origem fora de `DJANGO_CSRF_TRUSTED_ORIGINS` | Abra `http://localhost:5173` e confira a variável |
| HTTP 400 na API | Endereço fora de `DJANGO_ALLOWED_HOSTS` | Inclua o endereço |
| Comprovante ou renda com dados fictícios em `api` | A renda ainda não usa o servidor; o comprovante precisa de `VITE_COMPROVANTES_MODO=api` | Veja a seção 6 |
| API responde `500 erro_interno` | Falha não tratada no servidor | Procure o `X-Correlation-ID` da resposta no log do `runserver` |
| Outras falhas de Docker, banco e Django | | [Tabela do guia do backend](instalacao-backend.md#6-uso-diário-e-problemas-comuns) |

## 11. Limitações conhecidas

- Sem integração bancária: saldos e valores são os que a usuária declara.
- Sem implantação em servidor público. Antes de publicar fora da rede local, é
  preciso HTTPS e limite de tentativas no cadastro
  ([README da API](../../apps/api/README.md#autenticação)).
- A qualidade da redação sem LLM é a do trecho da fonte, sem síntese.
- O retriever mede sobreposição de palavras nas fixtures e a Validation mede
  sobreposição, não significado ([evidencias-s4-07](evidencias-s4-07.md)).
