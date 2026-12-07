# Frontend / PWA

Interface do ContaComEla em React + TypeScript, para mulheres das
engenharias da FCTE/UnB, a partir do 6º semestre, com renda comprovada. Referência:
FE-01. Todas as telas usam dados fictícios e mocks do contrato.

## Executar

Requer Node.js 22 ou superior. Na pasta `apps/web`:

```bash
npm ci
npm run dev        # http://localhost:5173
npm test           # cálculos do mock, idempotência e formatação
npm run build      # checagem de tipos e build de produção
```

Na tela de entrada, **Já tenho conta** abre a demonstração preenchida e
**Começar do zero** abre o cadastro. O backend não é necessário.

## Rotas e estados

Use o seletor **Estado da tela**, no topo do app, para reproduzir cada estado.

| Rota | Tela | Carregando | Vazio | Erro |
|---|---|---|---|---|
| `/bem-vinda` | Página inicial com acesso a entrar e cadastro | Não busca dados | Não se aplica | Não se aplica |
| `/entrar` | Login | Não busca dados | Não se aplica | Validação em texto |
| `/cadastro` | Criação de conta | Não busca dados | Não se aplica | Validação em texto |
| `/comecar` | Cadastro em três etapas | Botão em progresso | Não se aplica | Alerta, nada é presumido |
| `/` | Painel | Esqueleto | Meta e registros pendentes | Mensagem e nova tentativa |
| `/movimentacoes` | Receitas e despesas | Esqueleto | Sem registros ou sem resultado no filtro | Mensagem e nova tentativa |
| `/comprovante` | Leitura, revisão e confirmação | Esqueleto | Área de envio | Mensagem e nova tentativa |
| `/reserva` | Meta, simulação e histórico | Esqueleto | Dados faltantes explicitados | Mensagem e nova tentativa |
| `/renda` | Fontes de renda e guia por tipo | Esqueleto | Nenhuma renda cadastrada | Mensagem e nova tentativa |
| `/assistente` | Chat com fontes e limites | Aviso de progresso | Sugestões de perguntas | Mensagem e nova tentativa |
| `/design-system` | Documentação viva | Não busca dados | Não se aplica | Não se aplica |

## Estrutura

```text
src/
  api/            contrato (types.ts), mock.ts e ponto de troca (client.ts)
  design-system/  tokens, componentes, formatação e tema
  app/            rotas, layout, sessão e telas
public/           manifesto, service worker e ícones da PWA
```

## Integração com a API

Por padrão, as telas usam a demonstração local (`src/api/mock.ts` e o cliente em
memória de `src/api/conta.ts`). O Vite encaminha `/api` ao Django em
`localhost:8000`.

### Conta, perfil e contas no servidor (FE-02 / #90)

1. Suba o Django com as migrações aplicadas. Em desenvolvimento, inclua
   `http://localhost:5173` em `DJANGO_CSRF_TRUSTED_ORIGINS` e abra o Vite pelo
   mesmo host.
2. Inicie o frontend com `VITE_API_MODO=api npm run dev`.
3. Em **Começar do zero**, crie a conta com um e-mail fictício
   (`POST /api/auth/cadastro`). Quem já tem usuária criada pela equipe
   (`manage.py criar_usuaria`) entra por **Entrar**, com o e-mail ou o nome de usuária.
4. No primeiro acesso, o app leva para **Perfil e contas** (ícone de pessoa no
   topo): informe o nome de exibição e a previsibilidade da renda e cadastre as
   contas com o saldo que você declara.

| Situação | O que a tela mostra |
|---|---|
| Senha errada (401 no login) | "E-mail ou senha incorretos." |
| Sessão vencida (401 em qualquer outra rota) | Volta para **Entrar** com o aviso "Sua sessão terminou" |
| Token CSRF recusado (403) | Pede para recarregar a página e tentar de novo |
| E-mail já cadastrado ou conta com nome repetido (409) | Mensagem no campo do e-mail ou do nome |
| Dados inválidos (422) | Mensagem em português em cada campo, pelo último item de `loc` |
| Servidor fora do ar | "Não foi possível falar com o servidor agora." |

E-mails vão em minúsculas no cadastro e no login, porque o servidor recusa
nomes que só diferem na caixa. Não há exclusão de contas: a API não oferece
essa rota. Nesse modo, a renda e os comprovantes ainda usam dados fictícios,
e a faixa de demonstração avisa isso.

### Receitas e despesas no servidor (FE-03 / #91)

Com `VITE_API_MODO=api`, **Movimentações** usa as rotas de
`contracts/transacoes-categorias.md`:

- **Categorias** (botão no topo): criar, renomear, trocar o tipo e excluir. O
  servidor não cria categorias padrão, então uma conta nova começa pedindo as
  primeiras. "Essencial" é marcado na categoria de despesa, não em cada
  movimentação. Categoria com movimentações não pode ser excluída nem mudar de
  tipo (409), e a tela mostra o motivo.
- **Movimentações:** listagem por mês e ano (de janeiro de 2000 até o mês
  atual, no fuso de São Paulo), com filtro de categoria e de tipo, totais de
  receitas, despesas e resultado do servidor. "Mostrar mais" busca a próxima
  página de 50 com `deslocamento`, sem teto de itens. Cadastro e edição pedem
  valor, data (de 01/01/2000 até hoje, o mesmo intervalo da listagem, para que
  tudo que se registra possa ser consultado, editado e excluído), categoria do
  mesmo tipo, conta opcional e descrição opcional. Ao salvar uma movimentação de
  outro mês, a listagem vai para o mês dela. Vincular uma conta não altera o
  saldo declarado dela.
- **Falhas:** o aviso de sucesso só aparece depois da resposta do servidor. Se
  salvar ou excluir falhar, a tela diz "Nada foi salvo" ou "Nada foi excluído",
  mantém o formulário ou a linha como estavam e mostra o motivo; erros que
  envolvem mais de um campo (data no futuro, receita essencial) aparecem no
  formulário, e os demais ficam no campo certo.

A leitura de comprovantes continua na demonstração e não aparece em
Movimentações nesse modo.

### Painel e reserva no servidor (FE-04 / #92)

Com `VITE_API_MODO=api`, **Reserva** usa `contracts/reserva.md` e o **Painel**
usa as consultas de `contracts/consultas-financeiras.md`. A tela mostra o que o
backend calcula, sem recalcular regras:

- **Reserva:** meta, saldo declarado, progresso e meses cobertos, com a régua
  de marcos por mês e a conta detalhada (período usado, média de despesas
  essenciais, saldo inicial, aportes e retiradas). O plano (saldo inicial e
  meses de cobertura, de 1 a 60) é salvo por `PUT /api/reserva`. Aportes e
  retiradas são registrados e excluídos, mas não editados, como no contrato.
  A lista mostra 50 por vez, do mais recente ao mais antigo; "Mostrar mais"
  busca a próxima página com `deslocamento`, então qualquer movimento pode ser
  alcançado e excluído para correção.
- **Estados:** `dados_insuficientes` lista o que falta, sem presumir valores,
  e lembra que o mês atual não entra na média; `meta_zero` explica que não há
  progresso e sugere conferir as categorias essenciais.
- **Conflitos (409):** registrar antes de salvar o plano, retirar mais que o
  saldo, excluir um aporte ou reduzir o saldo inicial deixando o saldo negativo
  aparecem com a mensagem do servidor, e nada muda na tela.
- **Painel:** reserva, receitas, despesas e despesas essenciais do mês, total
  declarado nas contas e as últimas movimentações.
- Painel e reserva repetem o aviso de que os valores são declarados pela
  usuária e não vêm de contas bancárias.

**Sair do aplicativo** encerra primeiro a sessão no servidor. Se o servidor não
responder, a pessoa continua na tela e vê um aviso para tentar de novo: assim,
a sessão não fica aberta em um aparelho compartilhado.

### Chat conectado ao servidor (FE-05 / #93)

Com `VITE_API_MODO=api`, o Assistente usa a sessão do aplicativo. Para testar
só o chat, use `VITE_CHAT_MODO=api npm run dev`: o Assistente pede login
próprio em **Entrar no chat**, com uma usuária do Django.

1. Suba o Django com `CHAT_MODO=fixtures` para obter respostas com dados fictícios.
2. Envie uma pergunta. A tela mostra o estado do fluxo, as fontes com os
   rótulos de localização fornecidos pelo servidor, o suporte das afirmações
   e os limites. Em caso de erro HTTP, a tela informa a falha e mantém a
   pergunta para reenvio.

O chat envia apenas a pergunta e usa o cookie de sessão e o token CSRF do
Django. A conversa fica na memória da tela. Sem nenhuma das duas variáveis,
o Assistente abre a demonstração local.

### Revisão e confirmação de comprovantes (S5-03 / #97)

Use `VITE_COMPROVANTES_MODO=api` para enviar imagens ao Django, revisar
os campos e confirmar a despesa. É necessária uma sessão válida no servidor.
No fluxo atual, ela pode ser aberta pelo Assistente com `VITE_CHAT_MODO=api`
ou pelo endpoint de login da API. Cadastre uma categoria de despesa para a
usuária antes do teste. Com OCR indisponível, preencha a prévia manualmente.

A confirmação usa o ID do comprovante para identificar reenvios. Se uma
imagem já usada for enviada novamente, a tela pede confirmação explícita de
que se trata de outra despesa. A tela de movimentações ainda usa o mock
enquanto a integração da #91 estiver pendente.

## Instalação e uso offline (FE-06 / #94)

Execute `npm run build` e `npm run preview` em `apps/web`. Abra a URL
do preview em localhost para testar o service worker. Em publicação, use
HTTPS. Em um navegador com suporte, instale pelo menu de instalação do
navegador. O manifesto define escopo na raiz, abertura em janela própria e
ícones de 192 e 512 pixels.

- **Cache.** O service worker guarda apenas `/offline.html`, uma página
  pública. Navegações usam a rede primeiro e, quando ela falha, mostram essa
  página. Requisições à API, gravações, respostas do chat e comprovantes não
  passam pelo cache da PWA. A ativação remove versões antigas do cache com o
  prefixo `contacomela-interface-`.
- **Offline.** Quando a conexão cai com o app aberto, a tela sem conexão
  cobre o app. Ela é um `<dialog>` modal, para ficar acima de qualquer diálogo
  do app que esteja aberto. As telas continuam montadas, ocultas e inertes, para que uma
  queda curta não apague formulários em andamento. No modo de demonstração, o
  cliente local rejeita operações offline e descarta as operações pendentes
  interrompidas pela perda de conexão. No modo servidor, uma requisição que já
  saiu pode ser gravada pelo servidor mesmo que a conexão caia em seguida.
  Não há fila nem reenvio automático ao reconectar. Uma nova tentativa exige
  ação explícita.
- **Logout.** Encerrar a sessão remove seu marcador do `sessionStorage` e
  descarta dados de demonstração (inclusive perfil e contas), prévias,
  histórico do chat e operações pendentes da sessão em memória. Offline, o
  botão "Encerrar sessão local" só aparece quando a sessão é puramente local.
  Com sessão no servidor (`VITE_API_MODO=api` ou `VITE_CHAT_MODO=api`), sair
  exige conexão, porque o cookie precisa ser revogado no servidor; a tela
  offline pede para reconectar. A página offline pública pode permanecer no
  cache. O tema fica salvo como preferência de interface.
- **Atualização.** Uma versão nova do service worker assume logo
  (`skipWaiting` + `clients.claim`), sem esperar as janelas instaladas
  fecharem, e apaga os caches antigos.

A validação da FE-06 passou com `npm test` (70 testes) e `npm run build`.
Os testes com interação no navegador ficam em `e2e/` e rodam com
`npm run test:e2e` (Playwright, contra o build de produção). Na primeira vez,
rode `npx playwright install chromium`, ou aponte `CHROME_PATH` para um Chrome
já instalado. Eles cobrem a tela offline aberta por cima de um diálogo do app:
o botão de sair recebe foco e clique, Esc não fecha a tela e o formulário do
diálogo volta intacto ao reconectar.
No Chrome, foram conferidos a elegibilidade para instalação, o service
worker ativo, a página pública em uma navegação sem rede, o bloqueio das
telas abertas e o encerramento da sessão local offline.

## Decisões a confirmar

- O limite de 5 MB e os formatos de imagem são provisórios (pendência P09).
- Recusar retirada acima do saldo é provisório (pendência P05).
- No modo demonstração, as respostas do assistente são simuladas com fontes do catálogo.
- O guia de renda resume a Lei nº 11.788/2008 e a CLT e deve passar por revisão.
