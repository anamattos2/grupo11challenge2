# Contrato do chat (S6-01 / #99)

`POST /api/chat/perguntas` recebe a pergunta da usuária e devolve a resposta do
fluxo multiagente (Research → Analysis → Validation → Communication). É a rota
que a tela de chat (FE-05 / #93) chama. O formato exato está em
[`openapi.json`](openapi.json); esta página explica as regras.

## Segurança

- Exige sessão (cookie) e token CSRF no cabeçalho `X-CSRFToken`, como as outras
  escritas (`GET /api/auth/csrf` entrega o token). Sem sessão: `401`.
- A usuária vem **sempre** da sessão. O corpo só aceita `pergunta`; qualquer outro
  campo (`usuaria_id`, `permissoes`, `correlation_id`...) responde `422`.
- O backend monta o contexto dos agentes (usuária, permissões, data, ID de
  correlação). Os agentes só leem dados da própria usuária, pelas ferramentas de
  leitura da BE-06 (`contracts/consultas-financeiras.md`). Nenhuma escrita.

## Requisição

```json
{ "pergunta": "Quanto gastei com despesas essenciais em outubro?" }
```

`pergunta`: texto de 1 a 1000 caracteres.

## Resposta `200`

| Campo | Tipo | Significado |
|---|---|---|
| `correlation_id` | texto | O mesmo ID do cabeçalho `X-Correlation-ID` e dos logs |
| `estado` | `respondida`, `abstencao`, `pedido_complemento` ou `falha` | Desfecho do fluxo |
| `texto` | texto | Resposta ou mensagem segura, já em português |
| `redacao` | `communication`, `literal` ou `null` | Quem escreveu o texto de uma resposta aprovada |
| `fontes` | lista de `{evidencia_id, rotulo}` | Fontes citadas (`doc:...` documentos, `fin:...` dados da usuária); só em `respondida` |
| `ligacoes` | lista de `{afirmacao_id, evidencias_ids}` | Qual fonte sustenta cada afirmação |
| `limites` | lista de texto | Avisos de limite que a tela deve mostrar |
| `perguntas_complemento` | lista de texto | Só em `pedido_complemento`: o que a usuária precisa informar |
| `motivo` | texto ou `null` | Por que não respondeu (`sem_evidencias`, `validacao_reprovada`, `tempo_esgotado`...) |
| `etapas` | lista | Rastro: papel, status, código, duração e IDs consumidos e produzidos; nunca texto nem valores |
| `modo` | `integrado` ou `fixtures` | `fixtures` quando algum componente é sintético (dados fictícios) |
| `conversa_id` | texto | Conversa da sessão (`conv-` + 20 hex). Muda após "nova conversa", logout ou inatividade |

A tela deve distinguir os quatro estados (carregando, respondida, abstenção ou
complemento, falha) e mostrar `limites` e `fontes` quando existirem.

## Erros

| Status | Quando | Corpo |
|---|---|---|
| `401` | Sem sessão | `{"detail": "..."}` |
| `403` | CSRF ausente ou inválido | `{"detail": "..."}` |
| `422` | Corpo inválido (pergunta vazia, longa demais ou campo extra) | `{"detail": [...]}` |
| `503` | A camada de IA não está instalada ou configurada | `{"codigo": "ia_indisponivel", "detail": "..."}` |

Falhas **dentro** do fluxo (agente fora do ar, tempo esgotado, validação
reprovada) não são erros HTTP: voltam como `200` com `estado = falha` ou
`abstencao` e uma mensagem segura.

## Tempo de resposta

A requisição espera o fluxo terminar, até o prazo total (`PrazosFluxo.total`,
120 s por padrão; ver `docs/arquitetura/agentes/orquestrador.md`). A tela deve
mostrar um estado de carregamento e não repetir o envio enquanto espera.

## Modos de execução

Escolhidos no servidor por `CHAT_MODO`:

- `fixtures` (padrão): dados financeiros e documentos fictícios, sem Chroma nem
  Ollama. Serve para desenvolver a tela e para a CI. `CHAT_OLLAMA_MODELO` é
  ignorado neste modo: o fluxo usa só regras, mesmo com a variável preenchida.
- `integrado`: dados financeiros reais da usuária (BE-06), busca no Chroma e,
  se `CHAT_OLLAMA_MODELO` estiver definido, LLM local no planejamento e na redação.

Variáveis em `apps/api/README.md`.

## Memória da conversa (S6-02 / #100)

O backend guarda um resumo curto da conversa na **sessão** da usuária e o envia aos
agentes em `ContextoAutorizado.memoria`. O corpo da requisição não aceita memória nem
`conversa_id` (`422`).

| Regra | Valor padrão | Variável |
|---|---|---|
| Turnos lembrados | Últimos 5 (teto 5) | `CHAT_MEMORIA_ITENS` (`0` desliga) |
| Tamanho de cada turno | 500 caracteres (teto 500) | `CHAT_MEMORIA_CARACTERES` |
| Expiração por inatividade | 30 minutos sem perguntas | `CHAT_MEMORIA_INATIVIDADE` (minutos) |

- Cada item é `Pergunta: ... | Resposta: ...`, com espaços normalizados e corte em `…`.
- Entram turnos `respondida`, `abstencao` e `pedido_complemento`; turnos com `falha` não.
- **Isolamento:** a memória pertence à sessão e guarda o ID da dona; se outra usuária
  entrar no mesmo navegador, ou o ID não bater, a memória é descartada.
- **Nova conversa:** `POST /api/chat/conversas` (sessão + CSRF) apaga a memória e
  responde `201` com o novo `conversa_id`, para o botão "Nova conversa" da tela.

### Expiração e remoção do banco

A memória fica em `django_session` e guarda o texto das respostas, que pode ter
valores financeiros. Por isso, além de deixar de ser usada, ela precisa sair do banco:

| Situação | O que acontece |
|---|---|
| 30 minutos sem perguntas | A memória deixa de ser enviada aos agentes. Ela é **descartada no próximo acesso ao chat** (a conversa recomeça vazia, com outro `conversa_id`) ou pelo `limpar_sessoes`, o que vier primeiro |
| Logout | A sessão inteira é apagada na hora |
| Sessão vencida (8 horas, `SESSION_COOKIE_AGE`) | A sessão deixa de valer, mas o registro só sai do banco quando o `limpar_sessoes` roda |
| `python manage.py limpar_sessoes` | Apaga as sessões vencidas (como o `clearsessions` do Django) e remove a memória expirada das sessões ainda válidas, sem mudar o prazo delas; `--simular` só conta |

Na implantação, o `limpar_sessoes` deve rodar por agendador, a cada 15 minutos, para
que nenhuma memória expirada fique mais de 15 minutos no banco:

```cron
*/15 * * * * cd /srv/grupo11/apps/api && /srv/grupo11/.venv-api/bin/python manage.py limpar_sessoes
```

O agendamento entra na implantação reproduzível (S6-04 / #102), junto do
`limpar_comprovantes`.
- A memória nunca vai para os logs. A tela deve esperar uma resposta antes de enviar
  outra pergunta; envios simultâneos na mesma sessão podem perder um turno.

## Logs

Cada requisição gera uma linha JSON no logger `chat` com `correlation_id`, ID da
usuária, `estado`, `motivo`, `modo` e, por etapa, `papel`, `status`, `codigo` e
`duracao_ms`. A pergunta e o texto da resposta **não** são registrados.
