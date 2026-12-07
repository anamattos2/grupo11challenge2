# Aplicação integrada — primeira entrega da #102

Execução local para a Residência em IA. O ambiente conecta a interface aos
dados declarados no Django/PostgreSQL e oferece o preparo de Chroma, Ollama,
quatro agentes, memória de sessão e OCR. Não acessa sistemas bancários.

Para desenvolver com recarga automática (API e web rodando no host, só o banco
em Docker), use o [ambiente integrado para desenvolvimento local](ambiente-integrado.md).

Esta entrega prepara a execução; **a #102 permanece aberta** até demonstrar
todos os critérios com os serviços reais. A base já inclui a #101 (logs e
erros) e a #94 (PWA/offline). Não confundir testes com mocks ou SQLite com
essa demonstração final.

## Pré-requisitos

- Docker Engine ou Docker Desktop em execução, com Compose.
- Internet no primeiro build e no download dos modelos. Reserve espaço para
  as imagens, o PyTorch CPU, os pesos E5 e o modelo escolhido no Ollama.
- CPU e memória suficientes para o modelo; `qwen2.5:7b` é o padrão já usado
  pelo projeto. O tempo de resposta depende do computador. Não há promessa
  de desempenho em hardware sem validação.
- Na validação local, o Docker tinha cerca de 8 GB de memória: o modelo 7B
  falhou ao carregar por memória insuficiente. Para esse perfil, configure
  `CHAT_OLLAMA_MODELO=qwen2.5:3b` antes do download e da inicialização.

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

## 4. Roteiro de aceite a executar antes de encerrar a #102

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

## Evidência desta primeira entrega

- Configuração Compose validada com `docker-compose ... config --quiet`.
- Testes da carga: média/virada do ano, repetição sem sobrescrita, ausência
  de senha e reversão da carga inteira em falha intermediária.
- Na retomada sobre `main` (`3397257`), 32 testes de carga e logs/erros
  passaram com SQLite temporário; 97 testes do frontend e build com os dois
  modos API ativados passaram. A configuração Compose também foi revalidada.
- Na preparação anterior, 9 testes de carga e confirmação passaram com SQLite
  temporário.
- Chromium com Django local e SQLite temporário: login com a carga `demo102`,
  botão **Ler comprovante**, preenchimento manual com OCR desligado,
  confirmação e **Ver movimentações** exibindo a despesa na listagem real.
  Esse teste não valida os contêineres, o OCR real ou o chat com LLM.
- Validação com Docker Desktop em 07/12/2026: imagens web/API construídas;
  PostgreSQL 17, Ollama, API e Nginx iniciados; `/api/health` retornou banco `ok`.
  Migrações e carga `demo102` executadas no PostgreSQL, `pip check` sem conflitos.
- Índice real criado com 32 trechos das quatro fontes aprovadas. Login e consulta
  da reserva retornaram meta de R$ 12.000,00 e saldo declarado de R$ 600,00.
- Chromium contra `http://localhost:8080`: envio de imagem fictícia ao OCR,
  revisão manual, confirmação e navegação para a listagem exibiram a despesa
  persistida no PostgreSQL. Isso comprova o fluxo, não a precisão geral do OCR.
- LLM: `qwen2.5:7b` não carregou por memória insuficiente (4,3 GiB necessários,
  4,1 GiB disponíveis). Configuração local alterada para `qwen2.5:3b`; o modelo
  carregou, Research consultou a reserva, mas Analysis excedeu 90 segundos.
  A API retornou `estado=falha`, `motivo=tempo_esgotado`, sem resposta financeira
  inventada. Portanto, resposta completa com LLM/RAG, memória entre perguntas,
  isolamento entre usuárias e demais falhas do roteiro ainda exigem evidência.
- Validação direcionada em PostgreSQL novo: 38 testes de carga fictícia,
  confirmação e logs/erros passaram. O ambiente de testes usou hasher MD5 para
  agilidade; autenticação da demonstração manteve a configuração original.
- Regressão completa: a primeira execução teve 29 erros por ausência de contratos
  e casos de avaliação na imagem de teste. Contratos foram adicionados à imagem;
  casos de avaliação montados somente para os testes. A segunda execução foi
  interrompida por duração prolongada; não conta como aprovação da suíte completa.
  A tentativa de reutilizar o banco interrompido falhou por resíduos; os 38 testes
  aprovados acima rodaram em outro banco, criado vazio. A regressão integral segue
  pendente para a #103 e para fechar as evidências finais da entrega.
- O ambiente está utilizável para os fluxos financeiros e comprovantes, mas a
  #102 permanece aberta até resolver desempenho/recursos e concluir o aceite.
- A execução foi validada localmente antes da preparação do PR, sem alterações
  diretas em `main`. Configurações com senhas permanecem fora do versionamento.

Referências: [API](../../apps/api/README.md), [web](../../apps/web/README.md),
[índice](indice-vetorial.md), [chat e memória](../../contracts/chat.md),
[comprovantes](../../docs/arquitetura/comprovantes.md).


## Ajuste de qualidade das respostas educativas

A pergunta “o que é gestão financeira?” revelou uma janela recuperada que
começava por “ões que…”. A seleção da Analysis passou a descartar fragmentos
sem início e fim de frase, preferir definições explícitas e curtas em perguntas
conceituais e eliminar frases duplicadas. As formas “financeiro” e “financeira”
passam a compartilhar relevância lexical. O texto selecionado continua literal
e ligado à evidência; os filtros de instruções ainda examinam o trecho inteiro,
inclusive os fragmentos descartados. Não houve mudança de contratos nem do índice.

Validação: 97 testes dos agentes executados, 95 aprovados e 2 opcionais pulados;
incluem seis regressões para cortes, concisão, duplicação, ausência de suporte,
instruções em fragmentos e correspondência entre as formas do adjetivo.
A melhoria de seleção não resolve o prazo do LLM nem equivale a uma avaliação
ampla de qualidade ou de paráfrases.

A seleção foi conferida no índice real para “o que é gestão financeira?”, em
execução isolada com o redator por regras (sem LLM, sem alterar a configuração
da API interativa). Retornou uma frase completa sobre planejamento financeiro,
com uma citação à página 5 e Validation aprovada. Research levou aproximadamente
5,5 segundos nessa execução; isso não mede a latência do aplicativo com LLM.
A imagem da API foi reconstruída e o contêiner local atualizado.


## Continuação do aceite — 07/12/2026

A pessoa responsável informou ter concluído o roteiro manual de memória e
isolamento com duas contas fictícias. Esse registro é relato de teste manual;
não substitui um rastro automatizado das conversas nem comprova uso do LLM.

O roteiro automatizado foi executado no Chromium contra o ambiente Docker
em `http://localhost:8080`, com contas novas de prefixo `aceite102-` e dados
fictícios, sem alterar as contas utilizadas pela equipe. Resultados aprovados:

- Upload cria somente prévia, com nenhuma transação antes da confirmação.
- Confirmação inicial retorna 201; repetir o mesmo ID retorna 200 e a mesma
  transação. Quantidade de despesas permanece igual a um.
- Reenviar a imagem sinaliza `duplicacao_provavel`; confirmar sem aceitar
  explicitamente retorna 409, sem gravar outra despesa.
- Valor negativo retorna 422, sem gravação. Acesso sem sessão retorna 401.
- Formulário aberto fica sob o modal offline; Escape repetido não libera o
  aplicativo. A sessão de servidor não oferece saída local enganosa.
- Ao reconectar, a descrição digitada no formulário permanece intacta.
- Cache do navegador contém somente `/offline.html`, sem páginas financeiras
  nem respostas da API. Navegação sem rede exibe a página pública offline.
- Logout online invalida a sessão: `/api/auth/me` passa a retornar 401.

A primeira tentativa do roteiro precisou preparar o perfil da conta nova e
corrigir o seletor para “Descrição (opcional)”; foram ajustes no teste, não
mudanças no comportamento do aplicativo.

Pendências para concluir a #102: comprovar resposta completa dentro do prazo
com LLM efetivamente executado, validar reprodução do roteiro completo a partir
do README e vincular os PRs revisados/mergeados. A regressão integral permanece
inconclusiva; não registrar as verificações direcionadas como aprovação de
408 testes. Esta entrega parcial deve ser revisada por PR e não encerra a #102.
