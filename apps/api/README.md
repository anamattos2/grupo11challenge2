Backend financeiro

Servidor Django / Django Ninja com persistência em PostgreSQL, inicializado na
[BE-01 / #83](https://github.com/anamattos2/grupo11challenge2/issues/83). A
[BE-02 / #84](https://github.com/anamattos2/grupo11challenge2/issues/84) adiciona
sessão e isolamento por usuária, e a
[BE-03 / #85](https://github.com/anamattos2/grupo11challenge2/issues/85), perfil
financeiro e contas manuais. A
[BE-04 / #86](https://github.com/anamattos2/grupo11challenge2/issues/86) adiciona
categorias, receitas e despesas, e a
[BE-05 / #87](https://github.com/anamattos2/grupo11challenge2/issues/87), a reserva
de emergência. A [BE-06 / #88](https://github.com/anamattos2/grupo11challenge2/issues/88)
adiciona as consultas de leitura para as telas e os agentes de IA.

Responsabilidades: sessão, autorização, regras financeiras, persistência e
ferramentas determinísticas para os agentes. OpenAPI é a referência das
interfaces HTTP. Nunca aceitar identidade sugerida pelo modelo como autorização.

## Executar localmente

Pré-requisitos: Python 3.12 a 3.14 e Docker com Compose. A instalação, a configuração
e a verificação de cada ferramenta estão no
[guia de instalação do backend](../../docs/desenvolvimento/instalacao-backend.md).
Com as ferramentas prontas, execute na raiz do repositório:

```bash
cp .env.example .env
python3 -m venv .venv-api
.venv-api/bin/python -m pip install -r apps/api/requirements.txt
docker compose --env-file .env -f infra/compose.yaml up -d --wait
.venv-api/bin/python apps/api/manage.py migrate
.venv-api/bin/python apps/api/manage.py runserver
```

| Endereço | Conteúdo |
|---|---|
| <http://127.0.0.1:8000/api/health> | Estado da API e da conexão com o banco |
| <http://127.0.0.1:8000/api/docs> | Documentação interativa |
| <http://127.0.0.1:8000/api/openapi.json> | Contrato OpenAPI |

`/api/health` responde 200 com o banco acessível e 503 quando ele está
indisponível. A página `/api/docs` carrega seus recursos visuais de uma CDN.

## Autenticação

A autenticação é interna ao aplicativo, usa a sessão do Django em cookie e não
envolve login bancário. A própria usuária cria a conta em `POST /api/auth/cadastro`
(FE-02 / #90). Para criar uma usuária com dados fictícios pelo terminal, em `apps/api`:

```bash
../../.venv-api/bin/python manage.py criar_usuaria ana.ficticia
```

| Rota | Acesso | Resultado |
|---|---|---|
| `GET /api/auth/csrf` | Pública | 200 com o token CSRF e o cookie `csrftoken` |
| `POST /api/auth/cadastro` | Pública, com CSRF | 201 com a usuária e a sessão aberta; 409 se o nome de usuário já existe; 422 para nome inválido ou senha fraca |
| `POST /api/auth/login` | Pública, com CSRF | 200 com a usuária; 401 para credenciais inválidas |
| `GET /api/auth/me` | Sessão | 200 com a usuária atual |
| `POST /api/auth/logout` | Sessão, com CSRF | 204 e sessão apagada no servidor |

Requisições de escrita enviam o token no cabeçalho `X-CSRFToken`. O login renova
o token, portanto leia novamente o cookie `csrftoken` depois de entrar. Sem sessão,
as rotas protegidas respondem 401; sem token CSRF, as escritas respondem 403. A
sessão expira em 8 horas.

No cadastro, `username` aceita letras, números e `@ . + - _` (um e-mail serve) e é
único sem diferenciar maiúsculas e minúsculas, garantido no banco por um índice em
`LOWER(username)` (migração `autenticacao/0001`), inclusive em cadastros simultâneos. A senha passa pelos validadores do
Django: mínimo de 8 caracteres, não pode ser comum, só numérica nem parecida com o
nome de usuário. O 422 usa o formato `{"detail": [{"type", "loc", "msg"}]}`, com
`type` igual a `username_invalido` ou `senha_invalida`, e nunca repete a senha.
O cadastro não tem limite de tentativas; antes de publicar o app fora da rede
local, é preciso limitar requisições por IP.

### Regras para novas rotas

- Toda rota exige sessão por padrão. Uma rota pública precisa de `auth=None` e de
  inclusão explícita na lista verificada em `tests/test_autenticacao.py`.
- Modelos com dados pessoais herdam de `RegistroDaUsuaria`.
- Listagens usam `Modelo.objects.da_usuaria(request.auth)`.
- Consultas e mutações por ID usam `obter_da_usuaria_ou_404`. O registro de outra
  usuária responde 404, igual a um ID inexistente.
- A dona do registro vem de `request.auth`, nunca do corpo ou da URL.

## Perfil e contas manuais

Perfis, nomes e saldos são declarados pela usuária e não são sincronizados com
bancos. Rotas, validações e erros estão em
[contracts/perfil-contas.md](../../contracts/perfil-contas.md).

## Categorias, receitas e despesas

Transações são informadas pela usuária, nunca importadas de bancos, e não alteram o
saldo declarado das contas. Rotas, validações, filtros e totais estão em
[contracts/transacoes-categorias.md](../../contracts/transacoes-categorias.md).

## Reserva de emergência

`GET /api/reserva` calcula meta, saldo declarado e progresso a partir dos valores
cadastrados no aplicativo. Os filtros `mes_inicio` e `mes_fim` definem o período das
despesas essenciais; sem eles, a API usa os 3 últimos meses completos. Regras, decisões
e erros estão em [contracts/reserva.md](../../contracts/reserva.md).

## Consultas financeiras

As rotas em `/api/consultas` são somente de leitura e atendem as telas e os agentes de IA.
Agentes usam apenas as ferramentas permitidas, com parâmetros tipados, e a usuária vem
sempre da sessão. Ferramentas, resultados e erros estão em
[contracts/consultas-financeiras.md](../../contracts/consultas-financeiras.md).

## Chat com os agentes

`POST /api/chat/perguntas` roda o fluxo de quatro agentes para a usuária da
sessão. Regras e formato em [contracts/chat.md](../../contracts/chat.md).
Exige `pip install --editable './packages/ai[agents]'` (ver o guia de instalação).

| Variável | Padrão | Efeito |
|---|---|---|
| `CHAT_MODO` | `fixtures` | `fixtures`: dados e documentos fictícios, sem Chroma nem Ollama. `integrado`: dados reais da usuária (BE-06) e busca no Chroma |
| `CHAT_CHROMA_DB` | vazio | Pasta do banco Chroma (obrigatória no modo `integrado`) |
| `CHAT_CHROMA_COLECAO` | vazio | Nome da coleção do índice (obrigatória no modo `integrado`) |
| `CHAT_CATALOGO` | `knowledge/catalogo.json` | Catálogo com os títulos dos documentos citados |
| `CHAT_OLLAMA_MODELO` | vazio | Modelo do Ollama para planejar e redigir (por exemplo `qwen2.5:7b`). Vazio: só regras. Só vale com `CHAT_MODO=integrado`; em `fixtures` é ignorado. `OLLAMA_BASE_URL` indica o servidor |
| `OLLAMA_NUM_PREDICT` | `384` | Máximo de tokens gerados por chamada (inteiro de 1 a 2048) |
| `OLLAMA_REQUEST_TIMEOUT` | `40` | Limite total por chamada em segundos (maior que 0 e até 300), reduzido ao tempo restante da etapa quando executada no grafo |
| `CHAT_PRAZO_TOTAL`, `CHAT_PRAZO_AGENTE` | prazos padrão | Segundos de cada agente e do fluxo todo (ver [orquestrador](../../docs/arquitetura/agentes/orquestrador.md)) |
| `CHAT_MEMORIA_ITENS` | `5` | Turnos lembrados por conversa (teto 5; `0` desliga a memória) |
| `CHAT_MEMORIA_CARACTERES` | `500` | Tamanho máximo de cada turno lembrado (teto 500) |
| `CHAT_MEMORIA_INATIVIDADE` | `30` | Minutos sem perguntas até a conversa recomeçar vazia |

As duas variáveis do Ollama são validadas na inicialização da API. Os scripts
`avaliar_analysis.py` e `avaliar_research.py` também usam esses limites;
para comparar avaliações, registre modelo e orçamento, e configure um limite
maior explicitamente se necessário (por exemplo, `OLLAMA_NUM_PREDICT=1024`).
Saídas truncadas podem afetar a pontuação; não compare resultados com limites
diferentes como se fossem equivalentes.

A memória do chat fica na sessão. Sessões vencidas e memória expirada saem do
banco com o comando abaixo, que deve rodar a cada 15 minutos na implantação
(ver [contrato do chat](../../contracts/chat.md)):

```bash
.venv-api/bin/python apps/api/manage.py limpar_sessoes
```

Cada pergunta gera uma linha JSON no logger `chat` (ID de correlação, usuária,
estado, motivo e duração por etapa; nunca a pergunta nem a resposta).

## Logs e erros

Toda resposta traz o cabeçalho `X-Correlation-ID`, o mesmo ID que aparece em
todas as linhas de log da requisição, inclusive nas ferramentas usadas pelos
agentes. Os logs passam por um filtro que remove senhas, tokens, CPF, cartões e
imagens; o traceback guarda arquivos, linhas e tipos, nunca o texto das exceções.
Exceções não tratadas respondem 500 `erro_interno` e falhas do banco respondem 503
`banco_indisponivel`, sempre com `correlation_id` e sem detalhes internos, inclusive
quando a falha acontece ao salvar a sessão. O nível dos logs vem de `LOG_LEVEL` (padrão `INFO`). Detalhes em
[logs e erros](../../docs/arquitetura/logs-e-erros.md).
## Demonstração e avaliação de comprovantes

`python manage.py demonstrar_multimodal` mostra o chat (texto) e a leitura de
comprovantes (imagem), com os cenários de falha, sem gravar nada no banco.
`python manage.py avaliar_comprovantes` mede a extração por campo no conjunto
fictício de `evaluations/comprovantes/`. Detalhes em
[avaliação de comprovantes](../../docs/arquitetura/avaliacao-comprovantes.md) (S5-04 / #98).

## Contrato OpenAPI

Ao alterar uma rota ou schema, atualize o contrato versionado em
`contracts/openapi.json`, na raiz, rodando o comando dentro de `apps/api`:

```bash
../../.venv-api/bin/python manage.py exportar_contrato
```

## Comprovantes por imagem

Upload autenticado de comprovantes (S5-01 / #95): JPEG, PNG ou WebP até 5 MB,
validados pelo conteúdo, guardados sem metadados numa pasta privada e apagados
depois de 72 horas. Rotas, validações, retenção e logs estão em
[comprovantes](../../docs/arquitetura/comprovantes.md). A limpeza dos vencidos
roda com:

```bash
.venv-api/bin/python apps/api/manage.py limpar_comprovantes
```

`POST /api/comprovantes/{id}/extracao` lê valor total, data e estabelecimento
com o Tesseract (local), marcando cada campo como presente, ausente ou ambíguo
(S5-02 / #96). Sem o Tesseract instalado, a rota responde 503. Detalhes em
[extração de comprovantes](../../docs/arquitetura/extracao-comprovantes.md).

## Testar

Execute os testes dentro de `apps/api`, pois a raiz tem outra pasta `tests`:

```bash
cd apps/api
../../.venv-api/bin/python manage.py test
```

## Configuração

Toda a configuração vem de variáveis de ambiente, descritas no
[guia do ambiente](../../docs/desenvolvimento/ambiente.md). A aplicação não
inicia se `DJANGO_SECRET_KEY`, `POSTGRES_DB`, `POSTGRES_USER` ou
`POSTGRES_PASSWORD` estiverem ausentes.
