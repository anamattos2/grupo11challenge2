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

As telas importam `api` de `src/api/client.ts`. Para integrar, implemente nesse
arquivo as mesmas funções usando os endpoints do Django. `GET /api/health` já é
consultado de verdade, e o Vite encaminha `/api` para `localhost:8000`.

`src/api/types.ts` é uma proposta de contrato e precisa ser revisada com o backend.
Os cálculos do mock existem só para simular a API: na integração, a interface
continua exibindo os valores retornados, sem recalcular regras oficiais.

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
- **Offline.** Quando a conexão cai com o app aberto, as telas e os formulários
  saem de exibição. O cliente local rejeita operações offline e descarta as
  operações pendentes interrompidas pela perda de conexão. Não há fila nem
  reenvio automático ao reconectar. Uma nova tentativa exige ação explícita.
- **Logout.** Encerrar a sessão remove seu marcador do `sessionStorage` e
  descarta dados de demonstração, prévias, histórico e operações pendentes da
  sessão em memória, inclusive se a pessoa sair pela tela offline. A página
  offline pública pode permanecer no cache. O tema fica salvo como preferência
  de interface. A revogação da futura sessão autenticada do servidor depende da
  integração da #90 e exige conexão.

A validação da FE-06 passou com `npm test` (39 testes) e `npm run build`.
No Chrome, foram conferidos a elegibilidade para instalação, o service
worker ativo, a página pública em uma navegação sem rede, o bloqueio das
telas abertas e o encerramento da sessão local offline.

## Decisões a confirmar

- O limite de 5 MB e os formatos de imagem são provisórios (pendência P09).
- Recusar retirada acima do saldo é provisório (pendência P05).
- As citações do assistente são trechos reais de `knowledge/catalogo.json`, mas as
  respostas são simuladas até a integração com o RAG e os agentes.
- O guia de renda resume a Lei nº 11.788/2008 e a CLT e deve passar por revisão.
