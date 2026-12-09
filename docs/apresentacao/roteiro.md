# Apresentação final — roteiro, demo e plano B

Material da issue #105 ([S7-03] Preparar slides, roteiro e ensaio da apresentação final).

- **Slides (Canva):** https://canva.link/7xepyrkxqmjp4ks (19 slides). Cada slide tem nas notas do apresentador o bloco, a pessoa, o tempo e o que falar. Exportar em PDF para o plano B e conferir contra este roteiro.
- **Formato da banca:** 15 min de apresentação e 10 min de perguntas. O roteiro soma **14:30** de fala e deixa 30 s de folga para as trocas.
- **Dados:** toda a demo usa a usuária fictícia e valores inventados. Nenhum dado real de pessoa ou conta.

## 1. Roteiro pelos critérios da banca

A apresentação segue a ordem dos critérios de avaliação. Os nomes seguem a ordem alfabética. Mylena e Stenio ficam com um critério cada. Laura junta a demonstração com produção, automação e custos, porque a demo roda no mesmo Compose que ela explica em seguida. Quem trocar de bloco atualiza esta tabela e as notas do Canva.

| Bloco | Critério da banca | Slides | Tempo | Quem apresenta |
|-------|-------------------|--------|-------|----------------|
| 1 | Problema e proposta | 1–5 | 2:45 | Ana Paula Gomes de Matos |
| 2 | Arquitetura da solução | 6–9 | 3:00 | Daltro Oliveira Vinuto |
| 3 e 4 | Demonstração; produção, automação e custos | 10–13 | 3:30 | Laura Carolina de Sousa Gomes |
| 5 | Monitoramento, drift e retreino | 14–15 | 2:15 | Mylena Trindade de Mendonça |
| 6 | Avaliação e resultados | 16–19 | 3:00 | Stenio Ashlen Simplicio Gomes |
| **Total** | | **19** | **14:30** (+ 0:30 de folga) | |

Os critérios 7 (respostas às perguntas) e 8 (comunicação e tempo) valem para o grupo todo. Na banca, cada pessoa responde primeiro pelo próprio bloco (seção 5) e os outros completam. Regras de tempo: cada pessoa ensaia com cronômetro e não passa do seu bloco. Se o grupo atrasar, o slide 13 (custos) vira uma frase e o slide 17 fica só com as três primeiras linhas.

### O que falar em cada slide

| # | Slide | Bloco | Tempo | O que falar |
|---|-------|-------|-------|-------------|
| 1 | Capa — ContaComEla | 1 | 0:15 | Grupo e produto numa frase: PWA de gestão financeira para mulheres em início de carreira, com um assistente de quatro agentes que só responde o que consegue provar. |
| 2 | Roteiro: seis critérios, cinco vozes | 1 | 0:15 | Seguimos a ordem dos critérios da banca, um bloco por pessoa. Não ler a tabela. |
| 3 | O problema | 1 | 0:50 | Problema: organizar renda e despesas e planejar a reserva com contas conferíveis; um chatbot comum pode inventar um número com toda a segurança. Público: mulheres em início de carreira; personas fictícias (Clara, Luiza, Marina), sem entrevistas. Impacto esperado: decisões apoiadas em números conferidos e fontes citadas. Não prometemos aumento de poupança, porque isso não foi medido. Fonte: `docs/definicao/cenario-problema.md`. |
| 4 | A proposta | 1 | 0:35 | Quatro frentes: planejar, perguntar, comprovar e registrar. Sem conexão com bancos: saldos declarados pela usuária. |
| 5 | Critério de sucesso e por que usar IA | 1 | 0:50 | Sucesso = integridade: 0 afirmações sem fonte, 0 acessos cruzados, 0 gravações sem confirmação e cálculos 100% corretos. LLM para entender perguntas livres e redigir; RAG para conhecimento curado e citável; E5 para a busca e OCR para o cupom. Cálculo, autorização e gravação ficam fora da IA de propósito. Metas da #61 (`docs/definicao/riscos-premissas-metricas.md`). |
| 6 | Arquitetura: cinco contêineres | 2 | 0:50 | `web` (Nginx + PWA), `api` (Django com sessão, CSRF, OCR e chat; Chroma e E5 rodam dentro dela), `postgres`, `ollama` e o job `preparar-indice`. Só 127.0.0.1:8080 fica exposto. A PWA nunca fala com o banco nem com o LLM. |
| 7 | Fluxo de dados de uma pergunta | 2 | 0:50 | `POST /api/chat/perguntas` → `ContextoAutorizado` com a usuária da sessão → Research (evidências `fin:` do PostgreSQL e `doc:` do Chroma) → Analysis (números por marcadores `{{id\|chave}}`) → Validation (5 regras) → Communication (até 40% de palavras novas por parágrafo). Reprovada volta uma vez; reprovada de novo, abstenção. Prazos no Compose: 90 s por etapa, 240 s no total, com margem para a resposta por regras (PR #179). |
| 8 | Papel do ML e do LLM | 2 | 0:40 | Pipeline do RAG: página → trechos de até 1.000 caracteres (sobreposição 150) → E5 Small (384 dim.) → Chroma (cosseno) → top 5 com score ≥ 0,85. Índice padrão: 32 trechos de 4 fontes aprovadas. Qwen2.5 3B só planeja, redige e comunica; Tesseract lê o cupom. Nenhum modelo calcula nem decide acesso. |
| 9 | Decisões e alternativas | 2 | 0:40 | LLM local em vez de API paga (privacidade e custo); Chroma embutido em vez de pgvector ou serviço gerenciado; quatro papéis com conferência por regras em vez de um LLM só; cálculo em `Decimal` no backend; Tesseract local em vez de OCR em nuvem. O 7B não carregou em cerca de 8 GB; o 3B é o perfil validado. |
| 10 | Demonstração: os agentes em ação | 3 | 1:30 | Rastro real do modo integrado: Research 10,8 s, Analysis 15,4 s, Validation 0 ms, Communication 9,6 s; meta R$ 12.000 e saldo R$ 600. Demo ao vivo conforme a seção 2. |
| 11 | Demonstração: do cupom à despesa | 3 | 0:40 | Arquivo validado pelo conteúdo, metadados removidos, Tesseract em português, regras para total, data e loja. Ambíguo ou ausente volta para a usuária. Nada vira despesa sem confirmação; reenvio não duplica. `demonstrar_multimodal`: 13/13. |
| 12 | Produção e automação | 4 | 0:40 | Deploy com Docker Compose num host, healthchecks e volumes; sem CD e sem nuvem (limitação). CI no GitHub Actions a cada PR para a `main`: 4 jobs (backend com PostgreSQL 17 e Tesseract, Python/notebooks com o teste do Chroma, web com Vitest e build, validação do Compose) e o verificador do legado. Execução de 09/12 em `e1ba9d8`: API 417/417, IA e RAG 316/318 (2 pulados exigem Ollama), web 97/97. |
| 13 | Custos: construir ou comprar | 4 | 0:40 | Estimativas com preços de 09/12/2026: VM de 8 GB 24 h (t3.large em São Paulo, US$ 0,1344/h) ≈ US$ 98/mês e US$ 0 por pergunta; API de LLM paga ≈ US$ 0,01 por pergunta (até 3 chamadas, ~6 mil tokens de entrada e ~1,2 mil de saída a US$ 1/5 por milhão); Google Cloud Vision: 1.000 imagens grátis por mês e depois US$ 1,50 por mil. Escolhemos construir: dado financeiro no servidor e CI reproduzível, ao custo de ~30 s por pergunta em CPU. |
| 14 | Monitoramento: logs, métricas e alertas | 5 | 1:05 | Uma linha `INFO chat` por pergunta, com correlation ID (o mesmo do cabeçalho `X-Correlation-ID`), etapas com duração e status, estado e motivo; filtro de sanitização. Falhas têm linhas próprias (`llm_reserva`, banco indisponível, comprovante recusado). Healthchecks no banco, no Ollama e na API; o `web` só sobe com a API saudável. Alertas ainda são manuais: proposta de alertar abstenção alta, p95 acima de 60 s e erros 5xx. Fonte: `docs/arquitetura/logs-e-erros.md`. |
| 15 | Drift, atualização e retreino | 5 | 1:10 | Não há treino próprio: E5 fixado por revisão e Qwen pela tag `qwen2.5:3b` (fixar por digest é melhoria). Drift de perguntas aparece como abstenção `sem_evidencias`; drift das fontes é detectado pelo SHA-256 do catálogo, e o índice é refeito pelo `preparar-indice` com nome por hash. Troca de modelo só depois de repetir as avaliações fixas. Retreino, aqui, é reindexar e reavaliar; hoje é manual. |
| 16 | Avaliação: comparação com baselines | 6 | 0:55 | Rodada oficial de 23/11, 12 casos, revisão humana, mesmo modelo: aprovação integral LLM puro 3/12, RAG 1/12, RAG estruturado 0/12; o estruturado teve 13/13 citações sustentadas. Baselines por regras: Research 11/14 na escolha de ferramentas e 0 violações de isolamento; Analysis 14/14 e 0 números sem origem; OCR com 47 cupons: valor lido em 38/42 e correto em 38/38. Fonte: `docs/relatorio/relatorio-tecnico.md`. |
| 17 | Análise de erros e limitações | 6 | 0:55 | Busca acha a página certa em 5/8; Validation mede palavras, não sentido; planejador por regras erra sinônimos (3/14); OCR só com cupons sintéticos; ~30 s por pergunta em CPU e corpus de 32 trechos. Exemplo: “Como montar uma reserva de emergência?” vira abstenção. |
| 18 | Resultados frente aos critérios | 6 | 0:55 | Isolamento, cálculos, fonte e confirmação: atingidos nos conjuntos testados (zero violações num conjunto finito não prova segurança universal). Qualidade das respostas educativas: não atingida (melhor 3/12). Próximos passos: busca, Validation semântico e alertas automáticos. |
| 19 | Obrigada | 6 | 0:15 | Fechar e abrir para as perguntas, lembrando quem responde cada bloco. |

## 2. Demo ao vivo (dados fictícios)

**Caminho principal:** Docker Compose integrado, conforme
[guia de execução e aceite](../desenvolvimento/aplicacao-integrada.md).
Prepare antes de entrar na sala, a partir da raiz do repositório, em Bash/zsh.
Requer Docker/Compose, acesso aos modelos na preparação e recursos suficientes.
O perfil validado usa Qwen2.5:3b. A revalidação com Docker e Ollama real foi
aprovada no PR #181 e registrada no guia de aceite da #102.

```bash
test -f .env.integrado || cp infra/integrado.env.example .env.integrado
# Edite .env.integrado: DJANGO_SECRET_KEY, POSTGRES_PASSWORD,
# DEMO_PASSWORD fictícia forte; preserve credenciais de volumes existentes.
dc() { docker compose --env-file .env.integrado -f infra/compose.integrado.yaml "$@"; }
dc --profile preparo config --quiet
dc build api web
dc up -d --wait postgres ollama
dc run --rm --no-deps -e CHAT_MODO=fixtures api python apps/api/manage.py migrate --noinput
dc exec ollama sh -c 'ollama pull "$CHAT_OLLAMA_MODELO"'
dc run --rm --no-deps preparar-indice
# Exporte DEMO_PASSWORD com o valor fictício definido na configuração,
# sem gravar a senha no roteiro, log ou histórico de comandos.
dc run --rm --no-deps -e DEMO_PASSWORD -e CHAT_MODO=fixtures api python apps/api/manage.py carregar_demo
dc up -d --wait api web
dc exec ollama ollama list
```

Abra http://localhost:8080 (ou a porta configurada), faça login como
`demo102` com a senha fictícia local e confira `/api/health`. Confira a
conta genérica **Conta corrente**, os valores da reserva da carga (meta
R$ 12.000,00, saldo R$ 600,00 antes de alterações) e o modo integrado.
Não use conta bancária real nem exponha credenciais. Cadastre dados
fictícios adicionais somente se necessário e confira seus efeitos no painel.
O healthcheck não comprova inferência ou recuperação documental.

**Preparação alternativa no host para o plano B com fixtures** (antes do
evento; Python 3.12–3.14, Node 22+, Docker/Compose e, para OCR, Tesseract com
`por`; consulte [instalação do backend](../desenvolvimento/instalacao-backend.md)).
Execute da raiz e não sobrescreva configuração existente.

```bash
test -f .env || cp .env.example .env
# Configure DJANGO_SECRET_KEY e POSTGRES_PASSWORD antes de iniciar o banco.
# Preserve a senha de um volume existente; confira a origem CSRF :5173.
docker compose --env-file .env -f infra/compose.yaml up -d --wait
python3 -m venv .venv-api
.venv-api/bin/python -m pip install -r apps/api/requirements.txt
.venv-api/bin/python -m pip install --editable './packages/ai[agents]'
.venv-api/bin/python -m pip check
CHAT_MODO=fixtures CHAT_OLLAMA_MODELO= .venv-api/bin/python apps/api/manage.py migrate
(cd apps/web && npm ci)
# Terminal 1, na raiz:
CHAT_MODO=fixtures CHAT_OLLAMA_MODELO= .venv-api/bin/python apps/api/manage.py runserver 8000
# Terminal 2, na raiz:
(cd apps/web && VITE_API_MODO=api VITE_COMPROVANTES_MODO=api npm run dev)
```

Abra http://localhost:5173, crie uma usuária fictícia, se necessário, e
cadastre uma conta chamada **Conta corrente**. Atenção: em `fixtures`, o
chat usa a usuária sintética fixa `usuaria-ficticia-a` e documentos
`SYN00x`; ele não consulta a conta cadastrada no banco. Declare isso à
banca e não compare seus números com os do painel. Este plano B não
comprova integração real nem aceite da #102.

**Roteiro do slide 10 (1:30, dentro dos 3:30 do bloco da Laura):**

1. (0:20) Mostrar o rastro do slide: quatro etapas, tempo de cada uma e a
   resposta com meta e saldo da `demo102`. Validation leva 0 ms porque é código.
2. (0:40) Na demo integrada, perguntar “O que é gestão financeira?”. A
   revalidação do PR #181 retornou duas fontes com páginas (F001 p. 20 e
   F018 p. 4) e concluiu as quatro etapas. Iniciar a consulta antes de
   comentar o slide e falar enquanto ela processa; não garantir duração
   inferior a 40 s.
3. (0:30) Mostrar uma abstenção por falta de evidência com a pergunta
   "Qual a cotação do bitcoin?". Na regressão da #103, no modo integrado
   (Compose com Ollama real), ela retornou abstenção `sem_evidencias`
   ([evidências S7-01](../desenvolvimento/evidencias-s7-01.md)). Conferir de
   novo na máquina da apresentação antes do evento. Se o fluxo não terminar a
   tempo, usar captura/vídeo previamente identificado com modo e versão, sem
   fingir execução ao vivo.

Não usar “Como montar uma reserva de emergência?” na demo: no índice padrão
nenhuma página trata do tema e a pergunta vira abstenção. Ela aparece no
slide 17 como exemplo de limitação.

A demonstração de OCR fica no slide 11, por captura/vídeo preparado; não
adicionar uma jornada de três minutos ao bloco. Se o limite de 1:30 do slide 10
for atingido ou houver falha, avançar imediatamente.

## 3. Plano B (serviço indisponível)

Todos os comandos de terminal abaixo partem da raiz do repositório e usam
a `.venv-api` preparada acima. Não instalar dependências nem reiniciar
serviços na frente da banca se isso ultrapassar o tempo.

| Falha | Alternativa demonstrável | Comando / ação |
|---|---|---|
| Ollama/LLM fora do ar ou lento | Captura/vídeo da integração; ou chat em fixtures já preparado, com aviso de simulação | No host, iniciar API com `CHAT_MODO=fixtures CHAT_OLLAMA_MODELO=` conforme seção 2; não mudar o Compose integrado para mocks silenciosamente |
| Interface não sobe (Node/Vite) | Três cenários multiagente com dados fixos, sem API/banco/Chroma/Ollama | Na raiz: `.venv-api/bin/python scripts/demonstrar_multiagente.py` |
| OCR/Tesseract ausente | Captura/vídeo do comprovante e confirmação; não executar demonstração multimodal sem OCR | Mostrar arquivo local previamente salvo |
| Banco PostgreSQL indisponível | Somente script multiagente independente de banco e capturas/vídeo | Na raiz: `.venv-api/bin/python scripts/demonstrar_multiagente.py`; não usar `demonstrar_multimodal` |
| Interface indisponível, mas banco e Tesseract com `por` ativos | Demonstração multimodal no terminal, somente se ensaiada e couber no tempo | Na raiz: `(cd apps/api && CHAT_MODO=fixtures CHAT_OLLAMA_MODELO= ../../.venv-api/bin/python manage.py demonstrar_multimodal)` |
| Sem internet ou máquina principal | PDF exportado e vídeo curto locais em máquina alternativa | Conferir cópia offline no pendrive; Teams é cópia adicional, não alternativa sem internet |
| Projetor indisponível | Apresentação verbal e cópia local em outra tela, conforme estrutura da sala | Avisar a organização; não depender de acesso ao Canva |

O comando multimodal usa PostgreSQL e OCR em cinco cenários; não serve
quando esses serviços falham. O script multiagente exige apenas o pacote
`finance_ai[agents]` instalado. Nenhuma contingência em fixtures comprova
os critérios de integração da #102. Se houver falha ou risco de ultrapassar
o tempo, usar o plano B imediatamente, sem repetir operações de escrita.

## 4. Registro de ensaio

**Ensaio técnico — 07/12/2026** (branch `main` em `3397257`):

| Item | Resultado |
|------|-----------|
| `python scripts/demonstrar_multiagente.py` | 3/3 cenários OK (respondida, abstenção, falha de fonte tratada) |
| `python manage.py demonstrar_multimodal` | 13/13 OK, nada persistido |
| Jornada na interface (login, perfil, conta, perguntas com fontes) em `CHAT_MODO=fixtures` | OK |
| Testes automatizados históricos | API 405/405 · IA 297 contabilizados (6 pulados) · Web 97/97 |

**Regressão de referência para slides e relatório:** [CI #123](https://github.com/anamattos2/grupo11challenge2/actions/runs/47895888717), commit `f3e2a18bdbb2ac6fbdca08c7c666761797c47e6a` do #177, árvore idêntica ao merge `d4e3332`. API 409/409, IA 309/315 (6 pulados), web 97/97, persistência vetorial 5/5 em execução separada; build e Compose config aprovados. Não somar as suítes como testes únicos nem confundir com nova execução real. Fonte: [relatório técnico](../relatorio/relatorio-tecnico.md).

**Verificação de 09/12/2026** (`main` em `e1ba9d8`, execução local fora do CI): API 417/417, IA e RAG 316/318 (2 pulados porque exigem Ollama), persistência vetorial 5/5, web 97/97 e build aprovado; `demonstrar_multiagente` 3/3 e `demonstrar_multimodal` 13/13. São os números do slide 12. Não somar as suítes.

**Ensaio geral com o grupo** (preencher após o ensaio):

- [ ] Data: ___/___/2026 — duração total: ____ min (meta: até 14:30)
- [ ] Cada pessoa passou o próprio bloco dentro do tempo da seção 1
- [ ] Demo executada do zero na máquina que será usada na apresentação
- [ ] Plano B ensaiado por tipo de falha (fixtures declaradas, script multiagente sem banco, captura/vídeo sem OCR)
- [ ] Cada pessoa respondeu em voz alta as perguntas do próprio bloco na seção 5
- [ ] Números do Canva e das notas conferidos contra este roteiro; PDF exportado
- [ ] Consulta integrada conferida na máquina da apresentação; registrar SHA, modo e fontes ou identificar claramente a contingência
- [ ] PDF do deck e vídeo da jornada salvos no Teams (canal 4_Second Challenge)
- [ ] Ajustes combinados: ______________________

## 5. Perguntas prováveis da banca

Cada pessoa responde primeiro pelo próprio bloco. As respostas abaixo são curtas de propósito: dizer o fato, o número e, quando houver, a limitação.

### Problema e proposta — Ana Paula

- **Como vocês sabem que o público precisa disso?** Não sabemos por pesquisa: as personas são fictícias e não fizemos entrevistas. O recorte vem do PRD do desafio, e as necessidades estão registradas como hipóteses em `docs/definicao/cenario-problema.md`.
- **Por que usar LLM se o cálculo é determinístico?** O LLM entra onde há linguagem: entender a pergunta, escolher ferramentas e redigir. O número sempre vem do backend. Uma calculadora não responde “quanto falta para a minha reserva e como chego lá?”.
- **Qual era o critério de sucesso?** Integridade (fonte, isolamento, confirmação e cálculo) com metas fixadas antes de medir na #61. Qualidade das respostas educativas não tinha meta numérica aprovada; reportamos o que medimos.

### Arquitetura — Daltro

- **Por que quatro agentes e não um prompt só?** Na comparação oficial, um LLM sozinho aprovou 3 de 12 e errava com segurança. Separar quem escreve de quem confere permite testar cada etapa e bloquear afirmação sem suporte. Cada agente tem contrato Pydantic com campos extras recusados.
- **Por que Chroma e não pgvector?** Com 32 trechos, o Chroma embutido na API foi o caminho mais simples, sem extensão no Postgres nem outro serviço. pgvector seria a escolha natural se o índice crescesse e quiséssemos um único banco.
- **O que acontece se o LLM falhar?** Cada etapa cai para regras. O Research usa o planejador por regras, o Analysis usa o redator por regras e o Communication devolve o texto literal aprovado. O log registra `llm_reserva ... erro=...`.
- **Como o agente não vê dados de outra usuária?** A identidade vem da sessão, nunca da pergunta. As ferramentas filtram pela usuária do `ContextoAutorizado` e os parâmetros recusam campos extras, inclusive um `usuaria_id` injetado.

### Demonstração, produção e custos — Laura

- **A demo é real ou simulada?** O rastro do slide 10 é do modo integrado (Compose com Ollama real). Se usarmos fixtures no plano B, dizemos isso na hora.
- **Por que a resposta demora uns 30 s?** O Qwen2.5 3B roda em CPU e são até três chamadas por pergunta. Validation e Research por regras levam milissegundos.
- **Como é o deploy?** Docker Compose num único host, com healthchecks no banco, no Ollama e na API; só a porta 8080 fica exposta, e só no localhost. Não há CD nem nuvem: é uma limitação assumida.
- **O CI testa o LLM de verdade?** Não. O CI usa fixtures e servidores HTTP falsos para o Ollama. A integração real foi validada à parte (PR #181), e por isso os 2 testes que exigem Ollama aparecem como pulados.
- **Quanto custaria em produção?** Estimativa: cerca de US$ 98 por mês para uma VM de 8 GB ligada 24 h, sem custo por pergunta. Com API paga, cerca de US$ 0,01 por pergunta, mas os dados financeiros sairiam do servidor.

### Monitoramento, drift e retreino — Mylena

- **Vocês têm alertas?** Não automáticos. Temos logs estruturados e healthchecks; a proposta é alertar abstenção alta, p95 acima de 60 s e erros 5xx a partir dos campos que o log já tem.
- **O log guarda a pergunta da usuária?** Não. Guarda o correlation ID, as etapas, os tempos, o estado e o motivo. Um filtro remove senha, token, CPF e e-mail antes de gravar.
- **Como detectariam drift?** Perguntas fora da base aparecem como abstenção `sem_evidencias`; uma subida dessa taxa indica lacuna no corpus. Mudança de fonte é detectada pelo SHA-256 no catálogo.
- **Quando vocês retreinam?** Não treinamos modelo. Atualizar é reindexar (`preparar-indice`) e repetir as avaliações fixas antes de aceitar a mudança. Fine-tuning só faria sentido com dados reais e consentidos.

### Avaliação e resultados — Stenio

- **O RAG piorou em relação ao LLM puro?** Em aprovação integral, sim: 1/12 contra 3/12. Mas o LLM puro não cita nada; o RAG estruturado teve 13/13 citações sustentadas. O ganho foi rastreabilidade, e a qualidade continua sendo a principal limitação.
- **Doze casos não é pouco?** É. Os números valem como evidência do conjunto testado, com denominador explícito, e não como taxa geral.
- **Zero violações de isolamento prova que é seguro?** Não. Prova que os casos executados (16 do Research e os testes da API com duas usuárias) foram bloqueados.
- **O que fariam com mais tempo?** Melhorar a busca (só 5 de 8 páginas certas no top 5), ampliar o corpus, um Validation semântico e alertas automáticos.

### Para qualquer pessoa

- **De onde vêm as respostas?** Respostas educativas citam trechos da base curada, com documento e página (evidências `doc:`). Respostas sobre saldo, gastos e reserva usam os registros da própria usuária, lidos pelas ferramentas da API com o filtro da sessão (evidências `fin:`). Sem evidência suficiente, o sistema se abstém.
- **E os dados das usuárias?** Sessão com CSRF, isolamento e logs sanitizados. A imagem enviada fica em pasta privada com retenção de 72 h, e o comando `limpar_comprovantes` remove os arquivos vencidos. Na demo, só dados fictícios.
- **Funciona offline?** Sem conexão, o aplicativo bloqueia operações com um aviso. Não há fila nem reenvio automático; só `/offline.html` fica em cache.
