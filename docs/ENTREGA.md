# Entrega institucional — Sistema de Gestão de Frota — SENAI

| Campo | Valor |
|-------|--------|
| Nome oficial | Sistema de Gestão de Frota — SENAI |
| Nome curto (UI) | Frota SENAI / FROTA / SENAI |
| Pacote | Código-fonte + Docker Compose + documentação |
| Estado de dados | Limpo (sem usuários, reservas, veículos ou mídia operacional) |
| Autenticação SPA | JWT Bearer (access/refresh); Admin Django usa sessão/CSRF |
| Entrada HTTP | Nginx (`web`) → `/api`, `/admin`, `/media`, SPA |

## 1. Requisitos de infraestrutura

- Servidor Linux com Docker Engine 24+ e Compose
- Porta HTTP livre (`HTTP_PORT`, padrão 80)
- Disco para volumes `pgdata`, `media`, `staticfiles`
- IP ou hostname institucional (informado pela TI)
- Certificado TLS (produção) — opcional na homologação HTTP

## 2. Arquitetura (resumo)

```
Cliente → Nginx:80 → SPA (React)
                   → /api  → Gunicorn/Django
                   → /media → Django (JWT/token)
                   → /admin → Django
Django → PostgreSQL (rede interna Compose)
Rotina operacional → loop cancelamento/checkout atrasado
```

## 3. Implantação

Siga, nesta ordem:

1. [IMPLANTACAO-INSTITUCIONAL.md](IMPLANTACAO-INSTITUCIONAL.md)
2. [README-DOCKER.md](../README-DOCKER.md)
3. [HTTPS-PRODUCAO.md](HTTPS-PRODUCAO.md) — somente com TLS real

### `.env` (valores que a TI preenche)

| Variável | Observação |
|----------|------------|
| `SECRET_KEY` | Nova, forte, exclusiva desta instalação |
| `AUDITORIA_CHAVE_INTEGRIDADE` | Estável; não trocar após uso |
| `DB_PASSWORD` | Forte |
| `ACCESS_HOSTS` | IP/hostname **sem** esquema |
| `CSRF_TRUSTED_ORIGINS` / `CORS_ALLOWED_ORIGINS` | Com `http://` ou `https://` |
| `COOKIE_SECURE` | `False` em HTTP; `True` com HTTPS |
| `VITE_API_URL` | `/api` |
| `DEBUG` | `False` |

**Não** copie `.env` de outro ambiente. **Não** versione `.env`.

## 4. Primeiro acesso (obrigatório)

O banco de entrega chega **sem usuários**.

```bash
docker compose up -d --build
docker compose exec backend python manage.py criar_admin_inicial \
  --matricula <MATRICULA_INSTITUCIONAL> \
  --nome "<NOME>" \
  --password '<SENHA_FORTE_MIN_10>'
```

Regras do comando:

- Só executa se **não** existir nenhum usuário
- Senha mínima de 10 caracteres
- Não há endpoint público de criação de administrador
- Não há senha padrão no pacote

Depois: cadastrar setores, veículos, usuários e documentos reais.

## 5. Saneamento (referência operacional)

Em ambiente de desenvolvimento, antes de gerar pacote limpo:

```bash
# Backup prévio obrigatório (fora do repositório)
docker compose exec backend python manage.py sanear_entrega_institucional --confirmar
```

Remove dados operacionais e mídia; preserva estrutura/migrações.

## 6. Documentação complementar

| Documento | Público |
|-----------|---------|
| [usuario/manual-usuario.md](usuario/manual-usuario.md) | Motoristas/solicitantes |
| [administrador/manual-administrador.md](administrador/manual-administrador.md) | Gestores da frota |
| [desenvolvimento/api.md](desenvolvimento/api.md) | Integração |
| [arquitetura/](arquitetura/) | TI |
| [operacao/](operacao/) | Operação |
| [PERNOITE.md](PERNOITE.md) | Regra de pernoite |
| [PENDENCIAS-DEPARTAMENTO.md](PENDENCIAS-DEPARTAMENTO.md) | Itens da TI |

## 7. Migrações (greenfield)

Este pacote inclui **migrações consolidadas** por app Django, adequadas a instalação em banco novo (`migrate` a partir do zero).

Instalações que já aplicaram o histórico incremental anterior **não** devem substituir arquivos de migração de forma improvisada: há risco de divergência de `django_migrations` e do schema. Para essas bases, a TI deve planejar instalação limpa (novo volume) ou procedimento controlado de migração — fora do escopo deste pacote.

O nome interno do projeto Compose permanece `fleetops` apenas para continuidade de volumes Docker (`fleetops_*`); não é o nome do produto.

## 8. Limitações conhecidas

- HTTPS institucional depende de domínio/certificado da TI
- SMTP desligado por padrão (`FROTA_EMAIL_ENABLED`)
- Check-in de vistoria exige cliente mobile (política do sistema)
- Tokens JWT da SPA ficam no `localStorage` (não HttpOnly) — ver ADR-001

## 9. Verificação mínima pós-instalação

```bash
curl -sS -o /dev/null -w '%{http_code}\n' http://IP_OU_HOST/
curl -sS -X POST http://IP_OU_HOST/api/usuarios/login/ \
  -H 'Content-Type: application/json' \
  -d '{"matricula":"<MAT>","password":"<SENHA>"}'
docker compose ps
```
