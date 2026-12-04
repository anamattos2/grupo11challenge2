# Logs sanitizados e tratamento de erros (S6-03 / #101)

## ID de correlação

Toda requisição HTTP recebe um ID `req-<20 hex>` gerado pelo servidor
(`config.observabilidade.CorrelacaoMiddleware`). O cabeçalho `X-Correlation-ID`
enviado pelo cliente é ignorado.

| Onde aparece | Como |
|---|---|
| Resposta HTTP | Cabeçalho `X-Correlation-ID` em toda resposta, inclusive 401, 404, 422 e 500 |
| Corpo de erro | `correlation_id` nos erros 500 e 503 |
| Chat | `correlation_id` da resposta e da linha JSON do logger `chat` |
| Agentes | `ContextoAutorizado.correlation_id` |
| Ferramentas financeiras | Linha `ferramenta nome=... status=...` do logger `financas.ferramentas`, inclusive nas threads dos agentes |
| Todo log do projeto | `[req-...]` logo depois do nome do logger |

Exemplo de uma pergunta ao chat:

```
2026-12-04 10:12:01 INFO financas.ferramentas [req-3f2a9c...] ferramenta nome=resumo_periodo usuaria=7 status=ok codigo=- duracao_ms=4
2026-12-04 10:12:01 INFO chat [req-3f2a9c...] {"correlation_id": "req-3f2a9c...", "estado": "respondida", ...}
```

Para investigar um erro relatado pela usuária, peça o código de rastreio (o
`correlation_id` mostrado na tela) e procure por ele nos logs.

## O que nunca vai para o log

- Senhas, tokens, cookies, `sessionid`, chaves (`*_SECRET_KEY`, `api_key`), CPF e números de cartão
- Conteúdo ou nome do arquivo de comprovantes, imagens e bytes
- Pergunta e resposta do chat, valores financeiros, parâmetros e resultados de ferramentas

Duas barreiras garantem isso:

1. O código só registra IDs, códigos, estados e durações.
2. O filtro `FiltroSanitizador`, aplicado no handler `console`, troca por marcadores
   o que escapar (`[removido]`, `[imagem removida]`, `[bytes removidos]`,
   `[conteudo removido]`, `[cpf removido]`, `[numero removido]`), inclusive no
   traceback, e corta mensagens acima de 4000 caracteres.

O nível dos loggers do projeto (`api`, `chat`, `comprovantes`, `financas`,
`autenticacao`) vem de `LOG_LEVEL` (padrão `INFO`).

## Erros da API

| Situação | Status | Corpo |
|---|---|---|
| Erros previstos (sessão, CSRF, validação, não encontrado, limite) | 401, 403, 404, 422, 429... | Como antes, definidos em cada rota |
| Banco fora do ar ou conexão perdida (`OperationalError`, `InterfaceError`) | 503 | `{"codigo": "banco_indisponivel", "detail": "...", "correlation_id": "req-..."}` |
| Qualquer outra exceção não tratada | 500 | `{"codigo": "erro_interno", "detail": "...", "correlation_id": "req-..."}` |

O corpo de 500 e 503 nunca traz traceback, SQL ou mensagem interna, nem com
`DEBUG=True`. O traceback vai só para o log, sanitizado.

## Falhas cobertas por teste

Em `apps/api/tests/test_logs_erros.py`, cada falha é simulada e o teste confere
que a resposta é segura, que nada vaza (endereço interno, senha, traceback) e
que nenhum dado foi alterado:

| Falha | Resultado esperado |
|---|---|
| LLM (Ollama) fora do ar | Chat responde 200 com mensagem segura |
| Índice vetorial (Chroma) com erro | Chat responde 200 sem `respondida` |
| Cálculo falha na ferramenta do agente | Chat responde 200 sem `respondida` |
| Cálculo falha na rota (`GET /api/reserva`) | 500 `erro_interno`, dados intactos |
| Banco fora do ar | 503 `banco_indisponivel` |
| Upload: falha ao gravar o arquivo | 500, sem registro nem arquivo |
| Upload: falha ao salvar o registro | 503, arquivo removido |
| Autorização: outra usuária tenta excluir ou ler | 404 ou 401, dados intactos |
| Login: senha errada ou erro interno | A senha nunca aparece no log |
