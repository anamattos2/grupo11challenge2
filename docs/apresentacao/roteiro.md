# Apresentação final — roteiro, demo e plano B

Material da issue #105 ([S7-03] Preparar slides, roteiro e ensaio da apresentação final).

- **Slides (Canva):** https://canva.link/7xepyrkxqmjp4ks — 13 slides; quem fala e o que falar estão nas notas do apresentador de cada slide e na tabela da seção 1. Exportar em PDF pelo Canva para o plano B.
- **Duração alvo:** ~10 min de fala + ~3 min de demo + perguntas
- **Dados:** toda a demo usa a usuária fictícia e valores inventados abaixo. Nenhum dado real de pessoa ou conta.

## 1. Roteiro por slide

A coluna "Quem apresenta" é uma sugestão: ajustem no ensaio geral e atualizem esta tabela e as notas do Canva.

| # | Slide | Tempo | Quem apresenta | O que falar |
|---|-------|-------|----------------|-------------|
| 1 | Capa — ContaComEla | 0:30 | Ana Paula | Apresentar o grupo e o produto em uma frase: ajuda mulheres em início de carreira a organizar as finanças e montar a reserva de emergência. O diferencial é o assistente de quatro agentes que buscam, analisam, conferem e só então escrevem. |
| 2 | O problema | 0:45 | Ana Paula | O problema é confiança: um LLM sozinho pode errar um valor com toda a segurança, e em finanças isso é grave. Nossa resposta: nada chega à usuária sem fonte (registros dela ou documento público). |
| 3 | A solução | 0:40 | Laura | PWA instalável com quatro frentes: controle, reserva, assistente e comprovantes. Sem conexão com bancos: os saldos são declarados pela usuária. |
| 4 | Arquitetura | 1:00 | Daltro | PWA → API Django (sessão + CSRF) → PostgreSQL; OCR com Tesseract. O chat aciona os quatro agentes via LangGraph. Research busca no Chroma e nas ferramentas da API. LLM local no Ollama por privacidade. |
| 5 | RAG e banco vetorial | 1:00 | Daltro | 20 PDFs públicos com hash → extração por página → chunks de até 1.000 caracteres → E5 Small → Chroma → até 5 trechos com score ≥ 0,85. Cada trecho tem documento e página, o que permite ao Validation conferir. Avaliação: 5/8 páginas encontradas e 13/13 referências verificadas. |
| 6 | Por que agentes | 1:00 | Mylena | Um modelo só que busca, calcula, confere e escreve deixa qualquer erro chegar à usuária. Cada agente tem o que pode e o que não pode fazer; contratos em Pydantic recusam saída fora do formato. |
| 7 | O fluxo | 1:00 | Mylena | Caminho feliz da esquerda para a direita. Dois retornos, uma vez cada: Analysis → Research (cálculo faltante) e Validation → Analysis (revisão). Saídas seguras: abstenção, complemento ou falha. Prazos: 20 s, 45 s, 15 s, 120 s no total. |
| 8 | Os agentes em ação | 1:00 | Stenio | Demo ao vivo (seção 2) ou a captura do slide: resposta com fonte numerada e as quatro etapas; o ID da execução é o mesmo correlation ID do log. Pergunta fora do escopo vira abstenção. |
| 9 | Validation | 0:45 | Stenio | As cinco regras: referência existente, natureza compatível, números conferem, suporte documental e escopo permitido. Análise reprovada nunca chega ao Communication. |
| 10 | Modalidade imagem | 0:45 | Laura | Foto do cupom → validação do arquivo, remoção de metadados, Tesseract em português. Caso difícil (dois totais, sem data) volta "ambíguo"/"ausente". Nada vira despesa sem confirmação. |
| 11 | Segurança e monitoramento | 0:40 | Ana Paula | Isolamento por usuária da sessão, agentes só leem, memória curta que some sozinha. Log com correlation ID e tempo de cada agente, sem guardar o texto da pergunta. |
| 12 | Resultados em números | 0:40 | Daltro | 799 testes (405 API, 297 IA, 97 interface), 13/13 referências verificadas, 5/8 páginas encontradas — e por isso o Validation existe. |
| 13 | Obrigado | 0:20 | Todas/os | Frase de fechamento: cada resposta com fonte, cada afirmação conferida, nada alterado sem confirmação. Deixar o repositório na tela e abrir para perguntas. |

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

Roteiro da demo (~3 min):

1. Entrar com **ana@exemplo.com / Senha-ficticia-2026** (usuária fictícia; criar antes pelo cadastro se o banco estiver vazio).
2. Mostrar o perfil e cadastrar a conta fictícia **"Conta corrente Nubank" — R$ 2.350,00**.
3. Perguntar no chat: *"Como montar uma reserva de emergência?"* → mostrar a resposta **com as fontes** citadas.
4. Fazer uma pergunta fora da base: *"Qual a cotação do bitcoin?"* → mostrar que o sistema **se abstém** em vez de inventar (testado no ensaio; evitar improvisar outra pergunta, porque perguntas com palavras parecidas com a base podem ser respondidas).
5. (Opcional) Mostrar o terminal com o correlation ID da requisição nos logs sanitizados.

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
- [ ] Cada pessoa passou sua parte dentro do tempo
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
