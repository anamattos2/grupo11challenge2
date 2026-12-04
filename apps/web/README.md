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

As telas usam o cliente mock em `src/api/client.ts` por padrão. O Vite
encaminha `/api` ao Django em `localhost:8000`.

### Chat conectado ao servidor (FE-05 / #93)

1. Suba o Django com o endpoint do PR #151, uma usuária de teste e
   `CHAT_MODO=fixtures` para obter respostas com dados fictícios.
2. Em desenvolvimento, inclua `http://localhost:5173` em
   `DJANGO_CSRF_TRUSTED_ORIGINS` e use o mesmo host para abrir o Vite.
3. Inicie o frontend com `VITE_CHAT_MODO=api npm run dev`. Entre na
   demonstração do aplicativo, abra **Assistente** e autentique-se em
   **Entrar no chat** com o usuário do Django.
4. Envie uma pergunta. A tela mostra o estado do fluxo, as fontes com os
   rótulos de localização fornecidos pelo servidor, o suporte das afirmações
   e os limites. Em caso de erro HTTP, a tela informa a falha e mantém a
   pergunta para reenvio.

O chat envia apenas a pergunta e usa o cookie de sessão e o token CSRF do
Django. A conversa fica na memória da tela. As outras telas continuam
usando mocks. Sem `VITE_CHAT_MODO=api`, o Assistente abre a demonstração local.

A validação da FE-05 executou o build e os 40 testes do frontend. No Chrome,
com o Django do #151 em modo `fixtures` e sessões em SQLite temporário,
foram conferidos login, CSRF, resposta com fontes documentais e financeiras,
localização, suporte, abstenção e logout. Carregamento, reprovação e falha
foram conferidos no navegador com respostas simuladas.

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

## Decisões a confirmar

- O limite de 5 MB e os formatos de imagem são provisórios (pendência P09).
- Recusar retirada acima do saldo é provisório (pendência P05).
- O service worker guarda só a interface. Dados financeiros não ficam offline (P10).
- No modo demonstração, as respostas do assistente são simuladas com fontes do catálogo.
- O guia de renda resume a Lei nº 11.788/2008 e a CLT e deve passar por revisão.
