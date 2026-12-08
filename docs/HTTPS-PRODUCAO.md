# Produção HTTPS — FROTA SENAI / Frota SENAI

Este guia prepara o hardening TLS. **Não** ative no ambiente local HTTP.

## Pré-requisitos

- TLS terminado no proxy (Nginx/Traefik/load balancer) com certificado válido
- `DEBUG=False`
- `SECRET_KEY` e `AUDITORIA_CHAVE_INTEGRIDADE` fortes e estáveis
- `ALLOWED_HOSTS` e `CSRF_TRUSTED_ORIGINS` com o domínio público (`https://...`)

## Ativação Django

No serviço backend (Compose/serviço):

```bash
DJANGO_SETTINGS_MODULE=config.production
SECURE_PROXY_SSL_HEADER=True
USE_X_FORWARDED_HOST=True
DEBUG=False
CSRF_TRUSTED_ORIGINS=https://seu-dominio.exemplo
CORS_ALLOWED_ORIGINS=https://seu-dominio.exemplo
CORS_ALLOW_LAN=False
```

O módulo `config.production` habilita:

- `SECURE_SSL_REDIRECT`
- `SESSION_COOKIE_SECURE` / `CSRF_COOKIE_SECURE`
- HSTS (1 ano, includeSubDomains; preload desligado por padrão)
- `SECURE_CONTENT_TYPE_NOSNIFF`, `X_FRAME_OPTIONS=DENY`, `SECURE_REFERRER_POLICY`

## Nginx

Mantenha os cabeçalhos defensivos já presentes em `nginx/default.conf`.
Com HTTPS real, acrescente no `server` TLS:

```nginx
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
```

Não publique a porta do PostgreSQL. Mídia continua proxied ao Django (JWT/token).

## Validação

HTTPS só se considera validado com certificado real e smoke em `https://`.
Ambiente local HTTP permanece com `DEBUG`/`SECURE_*` permissivos conforme `.env`.
