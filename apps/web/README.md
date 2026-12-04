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

## Decisões a confirmar

- O limite de 5 MB e os formatos de imagem são provisórios (pendência P09).
- Recusar retirada acima do saldo é provisório (pendência P05).
- O service worker guarda só a interface. Dados financeiros não ficam offline (P10).
- As citações do assistente são trechos reais de `knowledge/catalogo.json`, mas as
  respostas são simuladas até a integração com o RAG e os agentes.
- O guia de renda resume a Lei nº 11.788/2008 e a CLT e deve passar por revisão.
