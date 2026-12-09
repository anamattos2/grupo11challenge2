# Apresentação final — roteiro, demo e plano B

Material da issue #105 ([S7-03] Preparar slides, roteiro e ensaio da apresentação final).

- **Slides (Canva):** https://canva.link/7xepyrkxqmjp4ks (15 slides, conforme roteiro); responsáveis e falas na tabela da seção 1. Atualizar o Canva e as notas com as correções desta versão e exportar em PDF para o plano B. A edição externa e o PDF ainda precisam ser conferidos.
- **Duração:** no máximo **10 min**, já contando a demo (planejado: 9:30 + folga para as trocas de apresentador). Perguntas ficam depois.
- **Dados:** toda a demo usa a usuária fictícia e valores inventados abaixo. Nenhum dado real de pessoa ou conta.

## 1. Roteiro por tópico

A apresentação segue os 7 tópicos do Challenge 2, na ordem abaixo. Os nomes foram distribuídos em ordem alfabética: Ana Paula e Daltro ficam com dois tópicos cada, e Laura, Mylena e Stenio com um. Quem trocar de tópico atualiza esta tabela e as notas do Canva.

| Tópico | Slides | Tempo | Quem apresenta |
|--------|--------|-------|----------------|
| 1. Problema, stakeholders, riscos e métricas | 1–4 | 1:40 | Ana Paula Gomes de Matos |
| 2. Base de conhecimento e recuperação | 5 | 1:00 | Ana Paula Gomes de Matos |
| 3. Comparação LLM × RAG | 6 | 1:00 | Daltro Oliveira Vinuto |
| 4. Sistema multiagentes | 7–9 | 1:30 | Daltro Oliveira Vinuto |
| 5. Multimodalidade | 10 | 1:00 | Laura Carolina de Sousa Gomes |
| 6. Integração completa (com demo) | 11–12 | 2:00 | Mylena Trindade de Mendonça |
| 7. Testes e refinamento | 13–15 | 1:20 | Stenio Ashlen Simplicio Gomes |
| **Total** | | **9:30** (+ folga até 10:00) | |

Regras de tempo: cada pessoa ensaia com cronômetro e não passa do tempo do seu tópico; a troca de apresentador é imediata. Se o grupo estiver atrasado, o tópico 7 fala o slide 13 em uma frase.

### O que falar em cada slide

| # | Slide | Tópico | Tempo | O que falar |
|---|-------|--------|-------|-------------|
| 1 | Capa — ContaComEla | 1 | 0:15 | Grupo e produto em uma frase: gestão financeira para mulheres em início de carreira, com um assistente de quatro agentes que só responde o que consegue provar. |
| 2 | O problema | 1 | 0:30 | Um LLM sozinho pode errar um valor com toda a segurança, e em finanças isso é grave. Nossa resposta: nada chega à usuária sem fonte. |
| 3 | A solução | 1 | 0:20 | PWA com quatro frentes: controle, reserva, assistente e comprovantes. Sem conexão com bancos: saldos declarados pela usuária. |
| 4 | Stakeholders, riscos e métricas | 1 | 0:35 | Stakeholders (usuárias, equipe, avaliadores, autores das fontes); personas fictícias Clara, Luiza e Marina, sem alegar entrevistas; riscos críticos (acesso cruzado, prompt malicioso, vazamento) e altos (resposta inventada, cálculo errado, OCR sem confirmação); 14 métricas com método e denominador. Fonte: `docs/definicao/`. |
| 5 | Base de conhecimento e recuperação | 2 | 1:00 | Catálogo com 20 PDFs identificados, mas apenas páginas autorizadas entram no índice padrão. Execução Docker histórica: 4 fontes, 32 trechos; conferir contagem atual no relatório do índice. Texto por página → chunks até 1.000 caracteres, sobreposição 150 → E5 Small → Chroma → até 5 trechos, score ≥ 0,85. Documento e página em cada evidência; página esperada no top 5 em 5/8 casos. |
| 6 | Comparação LLM × RAG | 3 | 1:00 | Rodada oficial de 23/11, 12 casos, revisão humana, mesmo modelo nas três variantes. Aprovação integral: LLM puro 3/12, RAG 1/12, RAG estruturado 0/12. O estruturado teve 13/13 pares afirmação–citação sustentados, mas 0/12 respostas integralmente aprovadas. Rastreabilidade não equivale a correção integral. Fonte: `evaluations/rag/relatorio-comparativo.md`. |
| 7 | Por que agentes | 4 | 0:35 | Um modelo só que busca, calcula, confere e escreve deixa o erro chegar à usuária. Cada agente tem o que pode e o que não pode fazer; contratos Pydantic recusam saída fora do formato. |
| 8 | O fluxo | 4 | 0:30 | Caminho feliz da esquerda para a direita. Dois retornos, uma vez cada; reprovada de novo, abstenção. Falhas geram saídas seguras; Communication pode retornar texto literal aprovado. Padrão Research/Analysis/Validation/Communication: 20/45/15/45 s, total 120 s. Compose: 90 s por etapa, total 240 s; cliente Ollama limita cada chamada a 40 s ou ao tempo restante, o menor. Antes do fim de cada etapa fica reservada uma margem para a resposta por regras, de até 2 s e limitada a 20% do prazo da etapa (PR #179). |
| 9 | Validation | 4 | 0:25 | Cinco regras: referência existente, natureza compatível, números conferem, suporte documental e escopo permitido. Reprovada nunca chega à usuária. |
| 10 | Multimodalidade | 5 | 1:00 | Foto do cupom → arquivo validado, metadados removidos, Tesseract em português, regras para total, data e loja. Caso ambíguo volta para a usuária. Nada vira despesa sem confirmação. Ensaio histórico `demonstrar_multimodal`: 13/13, transação revertida e imagens temporárias apagadas. No aplicativo, imagens ficam privadas e expiram em 72 h, com remoção pelo comando de limpeza. |
| 11 | Arquitetura | 6 | 0:35 | Como tudo se liga: PWA → API Django (sessão + CSRF) → PostgreSQL; OCR na API; agentes no LangGraph; Research no Chroma e nas ferramentas da API; LLM local no Ollama. |
| 12 | Os agentes em ação | 6 | 1:25 | Demo integrada com consulta já iniciada antes deste slide, se a preparação confirmar estabilidade; exibir fontes e quatro etapas. Se não terminar dentro do tempo, mostrar captura/vídeo identificado como histórico. Se usar fixtures, declarar a simulação. |
| 13 | Segurança e monitoramento | 7 | 0:25 | O que os testes garantem: isolamento por sessão, agentes só leem, memória curta, log com correlation ID sem guardar o texto. |
| 14 | Testes e refinamento | 7 | 0:40 | CI #123: API 409/409, IA 309/315 (6 pulados), web 97/97; persistência vetorial 5/5 em execução separada. Não somar suítes como casos únicos. Refinamento: triagem revisada + seleção de trechos por ID levaram a calibração de 2/6 para 4/6. Próximo passo: melhorar a busca (5/8). |
| 15 | Obrigada | 7 | 0:15 | Cada resposta com fonte, cada afirmação conferida, nada alterado sem confirmação. Abrir para perguntas. |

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

**Roteiro do slide 12 (1:25, incluído nos 2 min do tópico 6):**

1. (0:40) Abrir a demo integrada com a pergunta “O que é gestão financeira?”. A
   revalidação do PR #181 retornou duas fontes com páginas e concluiu as quatro
   etapas. Prepare a resposta com antecedência na mesma sessão. Se
   estiver executando ao vivo, iniciar a consulta antes do slide e indicar
   que está em processamento; não garantir duração inferior a 40 s.
2. (0:45) Mostrar uma abstenção por falta de evidência com a pergunta
   "Qual a cotação do bitcoin?". Na regressão da #103, no modo integrado
   (Compose com Ollama real), ela retornou abstenção `sem_evidencias`
   ([evidências S7-01](../desenvolvimento/evidencias-s7-01.md)). Conferir de
   novo na máquina da apresentação antes do evento. Se o fluxo não terminar a
   tempo, usar captura/vídeo previamente identificado com modo e versão, sem
   fingir execução ao vivo.

A demonstração de OCR pode ser mostrada no slide 10 por captura/vídeo
preparado; não adicionar uma jornada de três minutos ao tempo do slide 12.
Se o limite de 1:25 for atingido ou houver falha, avançar imediatamente.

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

**Ensaio geral com o grupo** (preencher após o ensaio):

- [ ] Data: ___/___/2026 — duração total: ____ min
- [ ] Cada pessoa escolheu seu tópico e passou sua parte dentro do tempo
- [ ] Demo executada do zero na máquina que será usada na apresentação
- [ ] Plano B ensaiado por tipo de falha (fixtures declaradas, script multiagente sem banco, captura/vídeo sem OCR)
- [ ] Contagens, corpus, prazos, privacidade e offline atualizados no Canva e notas; PDF conferido contra o roteiro
- [ ] Consulta integrada conferida na máquina da apresentação; registrar SHA, modo e fontes ou identificar claramente a contingência
- [ ] PDF do deck e vídeo da jornada salvos no Teams (canal 4_Second Challenge)
- [ ] Ajustes combinados: ______________________

## 5. Perguntas prováveis

- **De onde vêm as respostas?** Depende da pergunta. As respostas educativas citam trechos da base curada de documentos públicos, com documento e página (evidências `doc:`). As respostas sobre saldo, gastos e reserva usam os registros da própria usuária no aplicativo, lidos pelas ferramentas da API com o filtro da sessão (evidências `fin:`). Sem evidência suficiente, o sistema se abstém.
- **Por que vários agentes e não um prompt só?** Cada etapa (busca, análise, validação, comunicação) pode ser testada e trocada separadamente, e a validação bloqueia resposta sem base.
- **E os dados das usuárias?** Sessão com CSRF, isolamento e logs sanitizados. A imagem enviada fica em pasta privada, por padrão `.runtime/comprovantes`, com retenção de 72 h; o comando `limpar_comprovantes` remove arquivos vencidos e deve ser executado periodicamente. Só a demonstração multimodal de terminal usa pasta temporária apagada ao final. Na demo, só dados fictícios.
- **Funciona offline?** Sem conexão, o aplicativo aberto bloqueia operações com um aviso. Não há fila nem reenvio automático; só `/offline.html`, página pública, fica em cache. Logout de sessão do servidor exige conexão.
- **Qual LLM?** Qwen2.5:3b via Ollama no perfil Compose; no modo integrado pode recorrer a regras validadas sem trocar os dados reais por fixtures. O modo fixtures é simulação declarada, sem banco financeiro real no chat nem Chroma/Ollama.
