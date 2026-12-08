# Comandos de qualidade — FROTA SENAI / Frota SENAI

## Frontend (`SISTEMA-FINAL`)

```bash
npm ci
npm run lint
npm test
npm run build
cp .env.e2e.example .env.e2e   # preencha credenciais locais
npm run test:e2e:install
set -a && source .env.e2e && set +a && npm run test:e2e
```

## Backend (`BACKEND`)

```bash
# Lint (venv local opcional)
python3 -m venv .venv-lint && .venv-lint/bin/pip install ruff
.venv-lint/bin/ruff check .

# Testes (container ou local com test_settings)
docker compose exec backend python manage.py test --settings=config.test_settings -v1
```

## Docker consolidado

```bash
docker compose -f compose.yaml up -d --build
# Não use docker cp para “corrigir” imagens — altere o código e reconstrua.
```

## CI

Workflow em `.github/workflows/ci.yml` (lint + testes + build frontend; lint + testes backend).
