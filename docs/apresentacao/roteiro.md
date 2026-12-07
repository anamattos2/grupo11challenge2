# Apresentação final — roteiro, demo e plano B

Material da issue #105 ([S7-03] Preparar slides, roteiro e ensaio da apresentação final).

- **Slides (Canva):** https://canva.link/7xepyrkxqmjp4ks — 15 slides; quem fala e o que falar estão nas notas do apresentador de cada slide e na tabela da seção 1. Exportar em PDF pelo Canva para o plano B.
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
| 5 | Base de conhecimento e recuperação | 2 | 1:00 | 20 PDFs públicos com origem e hash → texto por página → trechos de até 1.000 caracteres com 150 de sobreposição → E5 Small → Chroma → até 5 trechos com score ≥ 0,85. Cada trecho tem documento e página. Página esperada no top 5 em 5 de 8 casos. |
| 6 | Comparação LLM × RAG | 3 | 1:00 | Rodada oficial de 23/11, 12 casos, revisão humana, mesmo modelo nas três variantes. Aprovação integral: LLM puro 3/12, RAG 1/12, RAG estruturado 0/12. Só o estruturado teve 13/13 citações sustentadas: o RAG não acertou mais, mas passou a provar o que diz. Fonte: `evaluations/rag/relatorio-comparativo.md`. |
| 7 | Por que agentes | 4 | 0:35 | Um modelo só que busca, calcula, confere e escreve deixa o erro chegar à usuária. Cada agente tem o que pode e o que não pode fazer; contratos Pydantic recusam saída fora do formato. |
| 8 | O fluxo | 4 | 0:30 | Caminho feliz da esquerda para a direita. Dois retornos, uma vez cada; reprovada de novo, abstenção. Saídas seguras com mensagem fixa. Prazo total de 120 s. |
| 9 | Validation | 4 | 0:25 | Cinco regras: referência existente, natureza compatível, números conferem, suporte documental e escopo permitido. Reprovada nunca chega à usuária. |
| 10 | Multimodalidade | 5 | 1:00 | Foto do cupom → arquivo validado, metadados removidos, Tesseract em português, regras para total, data e loja. Caso ambíguo volta para a usuária. Nada vira despesa sem confirmação. `demonstrar_multimodal`: 13/13 sem salvar nada. |
| 11 | Arquitetura | 6 | 0:35 | Como tudo se liga: PWA → API Django (sessão + CSRF) → PostgreSQL; OCR na API; agentes no LangGraph; Research no Chroma e nas ferramentas da API; LLM local no Ollama. |
| 12 | Os agentes em ação | 6 | 1:25 | Demo ao vivo (seção 2). Se travar ou passar do tempo, mostrar o slide. |
| 13 | Segurança e monitoramento | 7 | 0:25 | O que os testes garantem: isolamento por sessão, agentes só leem, memória curta, log com correlation ID sem guardar o texto. |
| 14 | Testes e refinamento | 7 | 0:40 | 799 testes (405 API, 297 IA, 97 interface). Refinamento: triagem revisada + seleção de trechos por ID levaram a calibração de 2/6 para 4/6. Próximo passo: melhorar a busca (5/8). |
| 15 | Obrigada | 7 | 0:15 | Cada resposta com fonte, cada afirmação conferida, nada alterado sem confirmação. Abrir para perguntas. |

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

Roteiro da demo (**1:25**, dentro do tópico 6 — Integração completa):

1. (0:40) Perguntar no chat: *"Como montar uma reserva de emergência?"* → mostrar a resposta **com as fontes** e as etapas dos quatro agentes.
2. (0:45) Perguntar: *"Qual a cotação do bitcoin?"* → mostrar que o sistema **se abstém** em vez de inventar. Usar exatamente essa pergunta (testada no ensaio); perguntas com palavras parecidas com a base podem ser respondidas.

Se a demo passar de 1:25 ou travar, parar e seguir com o slide 12.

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
