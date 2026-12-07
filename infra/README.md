# Execução e implantação

Para executar a aplicação completa em localhost, consulte o
[guia integrado da #102](../docs/desenvolvimento/aplicacao-integrada.md).
`compose.integrado.yaml` tem projeto e volumes próprios, separados do banco
de desenvolvimento descrito abaixo. Não execute os dois contra o mesmo volume.

O [guia de instalação do backend](../docs/desenvolvimento/instalacao-backend.md) explica
como instalar e verificar o Docker e como configurar o PostgreSQL.

`compose.yaml` inicia o PostgreSQL local usado pelo
[backend](../apps/api/README.md). A porta fica acessível somente em `127.0.0.1`.
Execute os comandos na raiz do repositório, depois de criar o `.env`:

```bash
docker compose --env-file .env -f infra/compose.yaml up -d --wait
docker compose --env-file .env -f infra/compose.yaml down
```

Para recomeçar com um banco vazio, use `down -v`. Esse comando apaga
definitivamente os dados locais do volume deste projeto.

O Compose abaixo continua sendo a opção de subir somente o banco.
Credenciais reais ficam em variáveis de ambiente ou em arquivos locais ignorados.
