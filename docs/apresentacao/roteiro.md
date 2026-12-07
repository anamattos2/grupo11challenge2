# Apresentação final — roteiro, demo e plano B

Material da issue #105 ([S7-03] Preparar slides, roteiro e ensaio da apresentação final).

- **Slides (Canva):** https://canva.link/7xepyrkxqmjp4ks — 13 slides; quem fala e o que falar estão nas notas do apresentador de cada slide e na tabela da seção 1. Exportar em PDF pelo Canva para o plano B.
- **Duração:** no máximo **10 min**, já contando a demo (planejado: 8:45 + ~1 min de folga para trocas de apresentador). Perguntas ficam depois.
- **Dados:** toda a demo usa a usuária fictícia e valores inventados abaixo. Nenhum dado real de pessoa ou conta.

## 1. Roteiro por tópico

A apresentação tem 5 tópicos, e cada pessoa apresenta um, na ordem abaixo. A distribuição inicial segue a ordem alfabética dos nomes. Cada pessoa pode trocar de tópico com outra; quem trocar atualiza esta tabela e as notas do Canva.

| Tópico | Slides | Tempo | Quem apresenta |
|--------|--------|-------|----------------|
| 1. Problema e solução | 1–3 | 1:40 | Ana Paula Gomes de Matos |
| 2. Arquitetura e RAG | 4–5 | 1:40 | Daltro Oliveira Vinuto |
| 3. Sistema multiagente | 6–7 | 1:40 | Laura Carolina de Sousa Gomes |
| 4. Agentes em ação (demo) e Validation | 8–9 | 2:00 | Mylena Trindade de Mendonça |
| 5. Imagem, segurança e resultados | 10–13 | 1:45 | Stenio Ashlen Simplicio Gomes |
| **Total** | | **8:45** (+ folga até 10:00) | |

Regras de tempo: cada pessoa ensaia com cronômetro e não passa do tempo do seu tópico; a troca de apresentador é imediata (a próxima pessoa já fica ao lado). Se o grupo estiver atrasado, quem estiver no tópico 5 encurta os slides 11 e 12 para uma frase cada.

### O que falar em cada slide

| # | Slide | Tópico | Tempo | O que falar |
|---|-------|--------|-------|-------------|
| 1 | Capa — ContaComEla | 1 | 0:20 | Apresentar o grupo e o produto em uma frase: ajuda mulheres em início de carreira a organizar as finanças e montar a reserva de emergência. O diferencial é o assistente de quatro agentes que buscam, analisam, conferem e só então escrevem. |
| 2 | O problema | 1 | 0:40 | O problema é confiança: um LLM sozinho pode errar um valor com toda a segurança, e em finanças isso é grave. Nossa resposta: nada chega à usuária sem fonte (registros dela ou documento público). |
| 3 | A solução | 1 | 0:40 | PWA instalável com quatro frentes: controle, reserva, assistente e comprovantes. Sem conexão com bancos: os saldos são declarados pela usuária. |
| 4 | Arquitetura | 2 | 0:50 | PWA → API Django (sessão + CSRF) → PostgreSQL; OCR com Tesseract. O chat aciona os quatro agentes via LangGraph. Research busca no Chroma e nas ferramentas da API. LLM local no Ollama por privacidade. |
| 5 | RAG e banco vetorial | 2 | 0:50 | 20 PDFs públicos com hash → extração por página → chunks de até 1.000 caracteres → E5 Small → Chroma → até 5 trechos com score ≥ 0,85. Cada trecho tem documento e página, o que permite ao Validation conferir. Avaliação: 5/8 páginas encontradas e 13/13 referências verificadas. |
| 6 | Por que agentes | 3 | 0:50 | Um modelo só que busca, calcula, confere e escreve deixa qualquer erro chegar à usuária. Cada agente tem o que pode e o que não pode fazer; contratos em Pydantic recusam saída fora do formato. |
| 7 | O fluxo | 3 | 0:50 | Caminho feliz da esquerda para a direita. Dois retornos, uma vez cada: Analysis → Research (cálculo faltante) e Validation → Analysis (revisão). Saídas seguras: abstenção, complemento ou falha. Prazos: 20 s, 45 s, 15 s, 120 s no total. |
| 8 | Os agentes em ação | 4 | 1:30 | Demo ao vivo de 1:30 (seção 2) no lugar da fala do slide. Se a demo falhar, mostrar o slide: resposta com fonte numerada, as quatro etapas e o ID da execução, que é o mesmo correlation ID do log. |
| 9 | Validation | 4 | 0:30 | As cinco regras: referência existente, natureza compatível, números conferem, suporte documental e escopo permitido. Análise reprovada nunca chega ao Communication. |
| 10 | Modalidade imagem | 5 | 0:30 | Foto do cupom → validação do arquivo, remoção de metadados, Tesseract em português. Caso difícil (dois totais, sem data) volta "ambíguo"/"ausente". Nada vira despesa sem confirmação. |
| 11 | Segurança e monitoramento | 5 | 0:30 | Isolamento por usuária da sessão, agentes só leem, memória curta que some sozinha. Log com correlation ID e tempo de cada agente, sem guardar o texto da pergunta. |
| 12 | Resultados em números | 5 | 0:30 | 799 testes (405 API, 297 IA, 97 interface), 13/13 referências verificadas, 5/8 páginas encontradas — e por isso o Validation existe. |
| 13 | Obrigado | 5 | 0:15 | Frase de fechamento: cada resposta com fonte, cada afirmação conferida, nada alterado sem confirmação. Deixar o repositório na tela e abrir para perguntas com o grupo todo. |

## 2. Demo ao vivo (dados fictícios)

Pré-requisitos (antes de entrar na sala):

```bash
# terminal 1 — API
cd apps/api
export CHAT_MODO=fixtures          # respostas determinísticas, não depende de Ollama
python manage.py migrate
python manage.py runserver 8000

# terminal 2 — interface
cd apps/web
VITE_API_MODO=api npm run dev      # http://localhost:5173
```

Antes da apresentação (não conta no tempo): subir API e interface, **já entrar** com **ana@exemplo.com / Senha-ficticia-2026** (usuária fictícia; criar pelo cadastro se o banco estiver vazio), deixar a conta fictícia **"Conta corrente Nubank" — R$ 2.350,00** cadastrada e a tela do chat aberta.

Roteiro da demo (**1:30**, dentro do tópico 4):

1. (0:45) Perguntar no chat: *"Como montar uma reserva de emergência?"* → mostrar a resposta **com as fontes** e as etapas dos quatro agentes.
2. (0:45) Perguntar: *"Qual a cotação do bitcoin?"* → mostrar que o sistema **se abstém** em vez de inventar. Usar exatamente essa pergunta (testada no ensaio); perguntas com palavras parecidas com a base podem ser respondidas.

Se a demo passar de 1:30 ou travar, parar e seguir com o slide 8.

## 3. Plano B (serviço indisponível)

| Falha | Alternativa demonstrável | Comando / ação |
|-------|--------------------------|----------------|
| Ollama/LLM fora do ar ou lento | Chat em modo fixtures (respostas determinísticas com fonte) | `export CHAT_MODO=fixtures` antes de subir a API |
| Interface não sobe (Node/Vite) | Demonstração dos agentes direto no terminal | `python scripts/demonstrar_multiagente.py` (3 cenários: resposta com fontes, abstenção sem evidência, fonte indisponível) |
| OCR/Tesseract ausente na máquina | Demonstração multimodal no terminal, sem salvar nada | `cd apps/api && python manage.py demonstrar_multimodal` |
| Banco PostgreSQL indisponível | Mostrar os scripts acima (não dependem da jornada web) e as capturas do deck | — |
| Sem internet / projetor / máquina | PDF exportado do Canva + vídeo curto da jornada gravado antes | Levar o PDF e o vídeo em pendrive e no Teams |

Regra no dia: se um passo da demo falhar duas vezes, passar direto para o plano B correspondente sem tentar consertar ao vivo.

## 4. Registro de ensaio

**Ensaio técnico — 07/12/2026** (branch `main` em `3397257`):

| Item | Resultado |
|------|-----------|
| `python scripts/demonstrar_multiagente.py` | 3/3 cenários OK (respondida, abstenção, falha de fonte tratada) |
| `python manage.py demonstrar_multimodal` | 13/13 OK, nada persistido |
| Jornada na interface (login, perfil, conta, perguntas com fontes) em `CHAT_MODO=fixtures` | OK |
| Testes automatizados | API 405/405 · IA 297 (6 pulados, dependem de serviço externo) · Web 97/97 |

**Ensaio geral com o grupo** (preencher após o ensaio):

- [ ] Data: ___/___/2026 — duração total: ____ min
- [ ] Cada pessoa escolheu seu tópico e passou sua parte dentro do tempo
- [ ] Demo executada do zero na máquina que será usada na apresentação
- [ ] Plano B testado pelo menos uma vez (CHAT_MODO=fixtures + scripts de terminal)
- [ ] PDF do deck e vídeo da jornada salvos no Teams (canal 4_Second Challenge)
- [ ] Ajustes combinados: ______________________

## 5. Perguntas prováveis

- **De onde vêm as respostas?** Da base curada de fontes públicas; toda resposta traz a fonte, e sem evidência o sistema se abstém.
- **Por que vários agentes e não um prompt só?** Cada etapa (busca, análise, validação, comunicação) pode ser testada e trocada separadamente, e a validação bloqueia resposta sem base.
- **E os dados das usuárias?** Sessão com CSRF, logs sanitizados, OCR sem persistir a imagem; na demo, só dados fictícios.
- **Funciona offline?** A interface é PWA e mantém o shell offline; as respostas precisam da API.
- **Qual LLM?** Modelo local via Ollama; em ambiente sem LLM, o modo fixtures mantém o fluxo demonstrável.
