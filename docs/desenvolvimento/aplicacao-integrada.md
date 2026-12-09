# Aplicação integrada — execução e aceite local da #102

Execução local para a Residência em IA. O ambiente conecta a interface aos
dados declarados no Django/PostgreSQL e oferece o preparo de Chroma, Ollama,
quatro agentes, memória de sessão e OCR. Não acessa sistemas bancários.

Para desenvolver com recarga automática (API e web rodando no host, só o banco
em Docker), use o [ambiente integrado para desenvolvimento local](ambiente-integrado.md).

O roteiro foi validado historicamente com serviços reais e dados fictícios.
Os PRs #176 e #177 já estão na `main`, incluindo #101 (logs e erros) e #94
(PWA/offline). A #102 permanece aberta para a revisão do aceite. A revalidação com Ollama
real está registrada na execução de 09/12/2026. Os testes
automatizados e a demonstração com modelos reais são evidências distintas.

## Pré-requisitos

- Docker Engine ou Docker Desktop em execução, com Compose.
- Internet no primeiro build e no download dos modelos. Reserve espaço para
  as imagens, o PyTorch CPU, os pesos E5 e o modelo escolhido no Ollama.
- CPU e memória suficientes para o modelo; `qwen2.5:3b` é o padrão deste Compose para o perfil local validado. O tempo de resposta depende do computador. Não há promessa
  de desempenho em hardware sem validação.
- Na validação local, o Docker tinha cerca de 8 GB de memória: o modelo 7B
  falhou ao carregar por memória insuficiente. Para esse perfil, configure
  `CHAT_OLLAMA_MODELO=qwen2.5:3b`, já definido no arquivo de exemplo.
- `OLLAMA_NUM_PREDICT=384` limita a geração. `OLLAMA_REQUEST_TIMEOUT=40`
  limita o tempo total de cada chamada ao modelo, inclusive streaming, e o
  timeout de transporte. O limite efetivo é o menor entre esse valor e o
  tempo restante da etapa (incluindo o prazo global). O prazo do grafo continua em
  `CHAT_PRAZO_AGENTE=90` e `CHAT_PRAZO_TOTAL=240`. Os limites não garantem
  a mesma latência em outro computador; saídas truncadas/inválidas continuam
  sujeitas às validações e à redação por regras.

O comando `docker version` precisa mostrar **Client e Server**. Confira
`docker compose version`. Se a instalação disponibiliza apenas o executável
`docker-compose`, substitua `docker compose` por `docker-compose` na função
abaixo. Não é necessário instalar Python ou Node no host para esse fluxo.

## 1. Configurar uma cópia local

Na raiz do repositório, em Bash ou zsh:

```bash
cp infra/integrado.env.example .env.integrado
```

Edite `.env.integrado`: defina chave Django, senha PostgreSQL e uma senha
fictícia forte em `DEMO_PASSWORD`. O arquivo é ignorado pelo Git. Não o
adicione ao commit. Se mudar `WEB_PORT`, atualize também as duas origens em
`DJANGO_CSRF_TRUSTED_ORIGINS` para usar a mesma porta.

Para abreviar os próximos comandos, nesta sessão do terminal:

```bash
dc() { docker compose --env-file .env.integrado -f infra/compose.integrado.yaml "$@"; }
dc --profile preparo config --quiet
dc build api web
```

O serviço web é construído com `VITE_API_MODO=api` e
`VITE_COMPROVANTES_MODO=api`. Nginx serve a interface e encaminha `/api/`
ao Django, na mesma origem; não há CORS nem login separado para o chat.
Somente a porta web é publicada, em `127.0.0.1`. O banco, Ollama e a API
ficam na rede interna do projeto `grupo11-integrado`.

## 2. Preparar banco, LLM e índice

```bash
dc up -d --wait postgres ollama
dc run --rm --no-deps -e CHAT_MODO=fixtures api python apps/api/manage.py migrate --noinput
dc exec ollama sh -c 'ollama pull "$CHAT_OLLAMA_MODELO"'
dc run --rm --no-deps preparar-indice
dc run --rm --no-deps -e DEMO_PASSWORD -e CHAT_MODO=fixtures api python apps/api/manage.py carregar_demo
```

A senha `DEMO_PASSWORD` é repassada apenas ao contêiner temporário da carga.
`fixtures` é usado **somente nos comandos administrativos** para evitar
aquecer embeddings enquanto migrações ou carga executam. A API interativa
usa obrigatoriamente `CHAT_MODO=integrado`, banco da sessão, Chroma e o LLM
configurado; não há troca automática para mocks quando um serviço falha.
O plano B de demonstração do #175 pode selecionar `CHAT_MODO=fixtures`
explicitamente, mas usa dados fictícios e não comprova a integração com
PostgreSQL, Chroma ou Ollama. Não é evidência de aceite da #102. O fallback
por regras dentro do modo integrado é distinto de trocar para fixtures.

O índice usa somente páginas já aprovadas em `knowledge/catalogo.json`,
sem `--academic-local`. Fontes sem aprovação continuam excluídas. PDFs
entram por montagens de leitura, não são copiados para a imagem Docker.
O script verifica identidades usando o pipeline existente e grava a coleção
retornada em `/runtime/indice/relatorio.json`. O inicializador da API lê esse
relatório para definir `CHAT_CHROMA_COLECAO`, sem pedir que alguém copie o
nome à mão. Se o preparo falhar ou o relatório for inválido, a API não sobe.

E5 tem revisão de pesos fixada no pipeline. Tags de imagens e dependências
diretas vêm dos arquivos versionados; dependências transitivas e tags de
modelos podem evoluir. Trata-se de reprodução funcional, não de imagens
binariamente idênticas. Registre o commit, as versões e `ollama list` nas
evidências da entrega.

`carregar_demo` cria a usuária comum **demo102** (sem privilégios), perfil,
conta manual, categorias, transações dos três meses completos anteriores e
do mês atual, plano e dois movimentos. O saldo da conta é declarado e não é
sincronizado com as transações. Dados esperados, antes de qualquer edição:

| Indicador | Resultado |
|---|---|
| Despesa essencial média | R$ 2.000,00 |
| Meses de cobertura | 6 |
| Meta | R$ 12.000,00 |
| Saldo da reserva (500 + 200 − 100) | R$ 600,00 |
| Receitas/despesas do mês atual | R$ 3.000,00 / R$ 500,00 |

A carga roda numa transação. Repetir o comando não adiciona movimentos,
não redefine senha e não sobrescreve edições se `demo102` já existir.
Ela é optativa: também é possível cadastrar uma usuária pela interface e
informar seus próprios dados fictícios manualmente.

## 3. Subir e conferir

```bash
dc up -d --wait api web
dc ps
dc exec -e CHAT_MODO=fixtures api python apps/api/manage.py check
dc exec ollama ollama list
```

Abra <http://localhost:8080> (ou a porta configurada). Entre com `demo102`
e a senha que você definiu. Acesse `/api/health` pela mesma origem: deve
responder HTTP 200 com banco `ok`. Esse healthcheck **não comprova** que o
modelo respondeu, que o índice tem evidências suficientes ou que todos os
agentes executaram; use o roteiro abaixo para conferir isso.

Em **Movimentos**, o botão **Ler comprovante** abre a prévia conectada ao
servidor. Depois de confirmar, **Ver movimentações** volta à listagem real.
A faixa do aplicativo identifica quais telas estão integradas.

## 4. Roteiro de aceite

Use exclusivamente informações e imagens fictícias. Registre commit,
configuração sem senhas, resultado observado e evidência para cada item.

1. Confira os indicadores do painel/reserva contra a tabela da carga.
   Cadastre uma despesa, um aporte e uma retirada e confira as alterações.
2. No Assistente, pergunte sobre a reserva e o período das despesas.
   Confira estado do fluxo, fontes e localizações; uma resposta genérica ou
   abstenção não comprova resposta fundamentada. Registre o relatório das
   quatro etapas e confirme o modo integrado e o modelo efetivamente usado.
3. Faça uma pergunta de continuação na mesma sessão e confira a memória.
   Saia, entre com outra usuária fictícia e confira isolamento dos dados e
   da conversa. O histórico da primeira não pode aparecer na segunda.
4. Envie uma imagem fictícia, revise valor, data, estabelecimento e categoria.
   Antes de confirmar, nenhuma despesa deve existir; depois, uma única deve
   aparecer na listagem. Reenvie a confirmação do mesmo ID e confira que
   total e quantidade permanecem iguais. Reenviar a imagem deve sinalizar
   possível duplicação e exigir decisão explícita.
5. Com a #101 integrada, interrompa o LLM e simule falhas de cálculo,
   autorização e upload. A resposta precisa ser segura, sem dados sensíveis
   em corpo/log e sem gravações indevidas. Registre o ID de correlação.
6. Com a #94 integrada, confira instalação e política offline, incluindo
   logout e reconexão com autenticação real. Dados financeiros não devem
   ficar disponíveis no cache nem ser reenviados silenciosamente.

A tela **Renda** permanece informativa/demonstrativa. O Compose não publica
uma aplicação de produção: Django usa `runserver`, HTTP e DEBUG local para
compatibilidade dos cookies em localhost. Uma implantação pública exige um
servidor WSGI/ASGI, HTTPS e configuração própria; não exponha esta porta na rede.

## Manutenção e parada

Até automatizar o agendamento na entrega seguinte, execute a cada 15 minutos
durante a demonstração os comandos de retenção existentes:

```bash
dc exec -e CHAT_MODO=fixtures api python apps/api/manage.py limpar_sessoes
dc exec -e CHAT_MODO=fixtures api python apps/api/manage.py limpar_comprovantes
```

Somente ao encerrar a demonstração, execute:

```bash
dc down
```

`down` preserva os volumes de dados, índice, pesos e imagens privadas.
Não use `down -v` para atualizar o ambiente: apaga os dados persistidos.
Mudanças no código ou catálogo exigem novo build. Mudanças no catálogo também
exigem executar `preparar-indice` com a API parada, pois o banco Chroma é persistente local e
não deve ser reconstruído por outro processo enquanto o chat o utiliza.

## Rastros históricos (anteriores ao #177, sem SHA) — 07/12/2026

[Rastros e resultados em JSON](evidencias-integracao-102.json), sem credenciais
nem conteúdo de contas reais.

Base: PR #176, seguido dos ajustes de limites do Ollama e isolamento dos testes.
Configuração validada: Docker Desktop 4.82.0, PostgreSQL 17, `qwen2.5:3b`,
384 tokens de saída, timeout HTTP original 40 s, prazo de etapa 90 s e total 240 s.
O SHA exato da árvore executada originalmente não foi registrado. As evidências
são históricas e não validam o novo cancelamento por prazo total; repetir o
roteiro e registrar o SHA efetivamente testado antes do aceite final.
O Docker estava configurado com cerca de 8 GB de memória. O modelo 7B não
carregou nesse perfil; o 3B carregou e respondeu. Não há garantia de desempenho
em outro hardware.

### Integração real histórica

- Imagens API/web construídas; migrações e carga `demo102` executadas no
  PostgreSQL. `pip check` sem conflitos, `/api/health` com banco `ok`.
- Índice reconstruído: 32 trechos de quatro fontes aprovadas.
- Pergunta sobre a reserva: `estado=respondida`, modo integrado, quatro etapas
  concluídas e Validation aprovada. Meta R$ 12.000,00 e saldo R$ 600,00, obtidos
  do PostgreSQL. Soma das durações das etapas: aproximadamente 68,6 segundos.
- Pergunta “O que é gestão financeira?”: resposta com fontes documentais,
  quatro etapas e Validation aprovada; soma das etapas de aproximadamente
  69,0 segundos. Ollama real participou das chamadas; uma saída inválida ou
  truncada pode ser descartada pelos agentes em favor das regras. Não tratar
  `modo=integrado` como garantia de que todo texto foi redigido pelo LLM.
- A pessoa responsável informou ter concluído o roteiro manual de memória e
  isolamento com duas contas fictícias. O backend também testa esses controles;
  o relato manual não é um rastro automatizado de conversas com LLM real.
- Chromium contra a aplicação Docker: envio de imagem fictícia, revisão,
  confirmação e navegação para a listagem real aprovados. O upload não cria
  despesa antes da confirmação. Repetir a confirmação retorna a mesma despesa;
  imagem reenviada exige decisão explícita, sem duplicação silenciosa.
- Valor negativo retorna 422 sem gravar; acesso sem sessão retorna 401.
- Offline com formulário aberto: modal bloqueia interação, Escape repetido
  não o fecha, rascunho volta intacto ao reconectar. A sessão de servidor não
  oferece logout local enganoso. Cache contém somente `/offline.html`.
  Logout online revoga a sessão; `/api/auth/me` retorna 401 depois dele.

### Reprodução histórica do README

Executado em projeto separado, `grupo11-repro102`, com banco, índice e volumes
novos, credenciais fictícias próprias e porta 8081. As imagens foram construídas
com cache local de camadas; não foi uma máquina física recém-instalada.
Foram executados: validação Compose, build API/web, inicialização PostgreSQL e
Ollama, migrações, download do modelo, preparo do índice, carga `demo102` e
inicialização API/web. O healthcheck respondeu com banco `ok`, e login e leitura
da reserva foram aprovados. Para repetir sem interferir na demonstração:

```bash
# Em uma cópia de .env.integrado, configure WEB_PORT=8081 e as duas origens
# CSRF com :8081. Use outro POSTGRES_DB e senhas locais próprias.
dc() { docker compose -p grupo11-repro102 --env-file .env.repro102 -f infra/compose.integrado.yaml "$@"; }
```

Execute então as seções 1–3 com essa função. Não compartilhe o arquivo de
credenciais nem acrescente `down -v` ao roteiro.

Falha real exercitada somente nesse ambiente isolado: Ollama desligado durante
uma pergunta sobre a reserva. A API retornou resposta validada pelas regras,
com dados e fonte financeira do banco, sem exceção interna no corpo. Ollama foi
reiniciado depois. Os testes de logs/erros cobrem também cálculo, autorização,
banco, sanitização de logs e correlação das falhas. O experimento de desligar o
modelo não substitui esses testes nem significa que o LLM respondeu offline.

### Regressão automatizada histórica

- Backend: **408 testes aprovados em PostgreSQL**, em aproximadamente 61 s,
  com hasher padrão da aplicação e banco de testes novo. Contratos e casos de
  avaliação estavam disponíveis. Não houve teste pulado nessa suíte.
- IA: **306 testes executados, 304 aprovados e 2 opcionais pulados**, incluindo
  documentos, persistência vetorial, contratos, agentes e limites do Ollama.
- Frontend: **97 testes aprovados** e build TypeScript/Vite aprovado.
- Navegador: **2 testes Playwright aprovados**, com produção em modo demonstração;
  o roteiro integrado contra Docker foi conferido separadamente acima.
- Testes de chat com banco/fixtures agora definem explicitamente
  `CHAT_OLLAMA_MODELO=""`, sem herdar o modelo real do Compose. Antes desse
  isolamento, a suíte fazia chamadas externas e demorava indevidamente.
  As chamadas com modelo real ficam na validação de integração separada.

Para repetir a suíte backend na imagem, use um banco de testes vazio e monte
os casos de avaliação, que não fazem parte da imagem de execução:

```bash
dc run --rm --no-deps -w /app/apps/api \
  -v "$PWD/evaluations:/app/evaluations:ro" -e CHAT_MODO=fixtures \
  api python manage.py test --noinput
```

Execute depois `npm test` e `npm run test:e2e` em `apps/web`; este último exige
Chromium instalado pelo Playwright. As duas validações com LLM real acima não
são executadas por esses comandos unitários.

### Qualidade educativa e limites restantes

A seleção da Analysis descarta fragmentos cortados, prefere definições curtas
em perguntas conceituais, não repete frases idênticas e considera as formas
“financeiro” e “financeira”. O texto selecionado continua ligado à evidência;
a inspeção de instruções vê o trecho inteiro, inclusive partes descartadas.
O índice e os contratos não foram alterados por essa melhoria.

Na execução histórica anterior ao #177, as somas das etapas ficaram abaixo
dos prazos configurados (68,6 s e 69,0 s); isso não valida o cancelamento
por prazo total do código atual. Respostas de cerca de um minuto ainda são
lentas. Otimizações de latência, síntese mais natural e
apresentação de citações distintas da mesma página continuam como melhorias.
A instalação gráfica da PWA fora do navegador de testes deve ser conferida na
máquina da apresentação. O ambiente usa servidor Django de desenvolvimento,
HTTP local e DEBUG; não representa implantação pública de produção.

O roteiro técnico local foi executado historicamente. A revisão e integração
dos PRs #176 e #177 estão concluídas. Não marque a execução real de outro
commit ou ambiente como aprovada apenas com base nestes resultados.

## Revalidação após a revisão do PR #177

O teste de transporte usa a biblioteca LangChain/Ollama instalada contra um servidor HTTP fictício local, sem pesos. Ele verifica chamadas consecutivas, ferramentas, cancelamento com resposta em fluxo e liberação da vaga. Não comprova a geração real do modelo nem a interrupção do processamento interno do servidor Ollama.

Antes de encerrar a #102, no ambiente Docker isolado, registre `git rev-parse HEAD`, `ollama list`, os valores dos quatro limites e os rastros sanitizados das consultas sobre reserva e gestão financeira. Repita com timeout curto (por exemplo 1 s), restaure a configuração e confirme que a próxima consulta funciona. Repita com Ollama desligado e religado, sem usar dados reais. Registre também a duração observada, eventual fallback para regras e a versão do modelo. Não substitua os registros históricos por resultados não executados.


### Execução de 09/12/2026

O roteiro foi reproduzido no commit `2b4fe43d23967a01778a3cd8a8fc5839e09aa203`,
em um projeto Docker isolado com volumes novos, porta 8102 e dados fictícios.
O PostgreSQL recebeu as migrações e a carga demo102, o Chroma indexou 32 trechos,
e o Ollama carregou `qwen2.5:3b` (`357c53fb659c`). Os quatro serviços ficaram
saudáveis, e o healthcheck retornou banco `ok`.

A reserva retornou saldo de R$ 600 e meta de R$ 12.000 em 36,07 s.
A continuação na mesma conversa levou 33,84 s. A consulta
educativa retornou fontes com páginas em 29,02 s. As três
consultas concluíram Research, Analysis, Validation e Communication.
Outra conta fictícia não recebeu dados nem a conversa da primeira.

A API confirmou aportes, retiradas, bloqueio por saldo insuficiente,
confirmação única de comprovante e rejeição de valores negativos e duplicação.
No Chrome, o cache continha apenas a página pública offline e o rascunho
voltou ao reconectar. A sessão revogada retornou HTTP 401 em nova consulta.

Com timeout de 1 s, seis requisições no Ollama terminaram em cerca de 1 s.
As duas consultas do aplicativo responderam por regras em 3,38 s e 3,14 s.
Com o Ollama desligado, a reserva respondeu com fonte financeira em
0,62 s. Após restaurar o serviço e o timeout de 40 s, a
consulta seguinte foi concluída em 51,19 s, com chamadas
HTTP 200 registradas pelo Ollama. O consumo interno do runner após o
cancelamento não foi medido.

Os rastros da execução estão no [JSON de evidências](evidencias-integracao-102.json).
O aceite aguarda revisão dos resultados.

## Consolidação da regressão após os merges (07/12/2026)

A referência principal é o CI #123 (primeira tentativa). O CI [#121](https://github.com/anamattos2/grupo11challenge2/actions/runs/47893906291),
[#122](https://github.com/anamattos2/grupo11challenge2/actions/runs/47893949883) e
[#123](https://github.com/anamattos2/grupo11challenge2/actions/runs/47895888717) foi aprovado no
commit `f3e2a18bdbb2ac6fbdca08c7c666761797c47e6a` do PR #177. O #122 passou após reexecução do job que
falhou na tentativa 1, no job `python-and-notebooks`, por timeout no download
de onnxruntime (`TimeoutError: The read operation timed out`); a tentativa 2
foi aprovada e não houve mudança de código
para a reexecução. A comparação do commit testado com a main
`d4e3332dc34ee696617835929b8880cbc5f9a237` retornou zero arquivos alterados. Isso vincula a regressão à
árvore integrada, sem alegar uma nova execução diretamente na main.

| Verificação no CI #123 | Resultado |
|---|---|
| Backend, PostgreSQL 17, migrações e testes | 409/409 |
| IA, extra documents/agents/llm | 309/315 (6 pulados) |
| Persistência Chroma em ambiente separado | 5/5 |
| Frontend Vitest | 97/97 |
| Build web em modo API e Compose config | Aprovados |

Os cinco testes vetoriais foram executados separadamente e não devem ser
somados como casos únicos à suíte de IA. O CI não executa Playwright nem
inferência com pesos reais. As duas execuções Playwright registradas acima
são históricas. Os testes de transporte e configuração pertencem à regressão
atual; a liberação do processamento interno do servidor Ollama real ainda
não foi medida.

## Aceite da issue #102

| Critério | Evidência | Situação |
|---|---|---|
| Web, chat, RAG, vetor, LLM, quatro agentes e memória integrados | PRs #176/#177; rastros históricos; CI #123; `revalidacao_real` (09/12) | Revalidado em 09/12; aguarda revisão |
| README permite subir ambiente, banco, índice e dados fictícios | Seções 1–3; reprodução histórica com volumes novos e cache de imagens; CI Compose; `revalidacao_real` (09/12) | Revalidado em 09/12; aguarda revisão |
| Demonstração de cadastro, reserva com fontes, comprovante confirmado e falhas seguras sem integração bancária | Rastros históricos, roteiro manual e regressão automatizada; `revalidacao_real` (09/12) | Revalidado em 09/12; aguarda revisão |

### Checklist da execução real

- [x] SHA obtido por `git rev-parse HEAD` e data/hardware/versões sem segredos.
- [x] Compose e serviços reais iniciados em projeto isolado; modelo em `ollama list`, índice e carga fictícia conferidos.
- [x] Cadastro/movimentos e reserva; pergunta financeira e educativa com fontes, quatro etapas, Validation e rastros sanitizados; registrar fallback quando houver.
- [x] Continuação de conversa e isolamento com duas contas fictícias.
- [x] Comprovante confirmado uma vez, duplicação bloqueada, falhas de autorização e valor inválido sem gravação; offline/reconexão.
- [x] Timeout curto, retorno seguro, restauração de limites, consulta seguinte; Ollama desligado e religado. Verificar desconexão/liberação de recursos e, se observável, cessação da geração no servidor; não inferir esse último resultado apenas da resposta HTTP.
- [x] Registrar os resultados no JSON, no campo `revalidacao_real`.
- [ ] Revisar os três critérios de aceite antes de encerrar a issue.

A aprovação deste documento não equivale à aprovação de uma execução ainda não realizada. Não é necessário publicar em produção nem integrar contas bancárias para cumprir a #102.
