# Implantação institucional — FROTA SENAI / Frota SENAI

Guia objetivo para o departamento instalar o sistema em servidor e disponibilizá-lo na rede ou com domínio institucional.

Complementa: [operacao/implantacao.md](operacao/implantacao.md), [README-DOCKER.md](../README-DOCKER.md), [HTTPS-PRODUCAO.md](HTTPS-PRODUCAO.md).

## 1. Pré-requisitos do servidor

- Linux (Debian/Ubuntu recomendado) com acesso administrativo
- Docker Engine 24+ e plugin Compose (`docker compose version`)
- Porta HTTP livre (`80` ou outra definida em `HTTP_PORT`)
- Espaço em disco para volumes `pgdata`, `media` e `staticfiles`
- Rede de saída **no build** (PyPI e npm). Em runtime, APIs externas são opcionais
- IP fixo ou hostname/DNS institucional (fornecido pela TI)

**Não invente** domínio, certificado ou IP: use os valores oficiais do servidor.

## 2. Docker e Docker Compose

```bash
# Debian/Ubuntu (exemplo — siga o procedimento oficial da TI)
sudo apt-get update
sudo apt-get install -y docker.io docker-compose-v2
sudo usermod -aG docker "$USER"
# reinicie a sessão do usuário
docker compose version
```

## 3. Preparação do `.env`

```bash
cd /opt/frota-senai   # ou diretório escolhido pela TI
[ -f .env ] || cp .env.example .env
nano .env
```

Preencha **obrigatoriamente** (valores do servidor definitivo):

| Variável | O que colocar |
|----------|----------------|
| `SECRET_KEY` | Chave longa aleatória (não reutilizar de outro ambiente) |
| `AUDITORIA_CHAVE_INTEGRIDADE` | Chave estável; **não alterar** após gravar auditoria |
| `DB_PASSWORD` | Senha forte do PostgreSQL |
| `ACCESS_HOSTS` | IP e/ou hostname de acesso, **sem** `http://` (ex.: `10.0.0.50,frota.unidade.local`) |
| `ALLOWED_HOSTS` | Mantenha `localhost,127.0.0.1` + hosts se desejar listar explicitamente |
| `CSRF_TRUSTED_ORIGINS` | Origens com esquema; ou deixe o mínimo e use `ACCESS_HOSTS` (deriva http/https) |
| `CORS_ALLOWED_ORIGINS` | Em geral alinhado ao CSRF; SPA na mesma origem via Nginx |
| `HTTP_PORT` | `80` ou porta publicada no host |
| `PUBLIC_HTTP_PORTS` | Se a porta pública não for 80/443 (ex.: `8080`) |
| `VITE_API_URL` | `/api` (mesma origem) |
| `COOKIE_SECURE` | `False` em HTTP; `True` somente com HTTPS real |
| `DEBUG` | `False` |

Gerar chaves:

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(50))"
```

### Autenticação da SPA

A API usa **JWT Bearer** (tokens no `localStorage` do navegador), renovados via `/api/usuarios/refresh/`.  
O Django Admin usa sessão/CSRF (cookies). Em HTTP na LAN, `COOKIE_SECURE=False`. Em HTTPS de produção, use `config.production` (ver abaixo).

## 4. IP ou domínio de acesso

Exemplo — homologação por IP:

```env
ACCESS_HOSTS=10.0.0.50
CSRF_TRUSTED_ORIGINS=http://localhost,http://127.0.0.1,http://10.0.0.50
CORS_ALLOWED_ORIGINS=http://localhost,http://127.0.0.1,http://10.0.0.50
COOKIE_SECURE=False
```

Exemplo — domínio institucional (ainda HTTP interno):

```env
ACCESS_HOSTS=frota.unidade.local
CSRF_TRUSTED_ORIGINS=http://localhost,http://127.0.0.1,http://frota.unidade.local
```

Após alterar `.env` de hosts/origens:

```bash
docker compose up -d --force-recreate backend
```

O IP/domínio **não** deve ser gravado no código-fonte.

## 5. HTTP e HTTPS

| Ambiente | Configuração |
|----------|----------------|
| Local / LAN HTTP | `DEBUG=False`, `COOKIE_SECURE=False`, **não** use `config.production` |
| Produção HTTPS | `DJANGO_SETTINGS_MODULE=config.production`, `SECURE_PROXY_SSL_HEADER=True`, origens `https://…` — ver [HTTPS-PRODUCAO.md](HTTPS-PRODUCAO.md) |

Não habilite HSTS em HTTP local.

## 6. Inicialização

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f backend web
```

Serviços: `db`, `backend`, `rotina`, `web` (Nginx na porta `HTTP_PORT`).

**Nunca** execute `docker compose down -v` em ambiente com dados.

## 7. Primeiro administrador

O pacote de entrega institucional deve chegar **sem usuários**. Crie o primeiro admin:

```bash
docker compose exec backend python manage.py criar_admin_inicial \
  --matricula <MATRICULA_INSTITUCIONAL> \
  --nome "Administrador" \
  --password 'SENHA_FORTE_MIN_10_CARACTERES'
```

- Só funciona em banco sem usuários.
- Não há senha padrão no pacote.
- Não existe endpoint público para criar administrador.

Se o ambiente ainda tiver dados de homologação, use backup e, se apropriado:

```bash
docker compose exec backend python manage.py sanear_entrega_institucional --confirmar
```

(somente após backup; remove dados operacionais.)

## 8. Verificação de funcionamento

```bash
# Página
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1/
# Login (substitua IP/host e credenciais)
curl -sS -X POST http://IP_OU_HOST/api/usuarios/login/ \
  -H 'Content-Type: application/json' \
  -d '{"matricula":"000001","password":"…"}'
```

Checklist no navegador:

1. Abrir `http://IP_OU_HOST/`
2. Login
3. Navegar em Veículos / Reservas
4. Consultar agenda de disponibilidade
5. Logout e novo login
6. Recarregar página autenticada (F5)

## 9. Persistência

Volumes Compose:

- `pgdata` — PostgreSQL
- `media` — uploads (CNH, termos, vistorias, fotos)
- `staticfiles` — estáticos Django

PostgreSQL **não** é publicado na rede do host.

## 10. Backup e restauração

```bash
# Backup lógico do banco
docker compose exec -T db pg_dump -U "$DB_USER" "$DB_NAME" > backup-$(date +%F).sql

# Backup de mídia (volume Compose interno "fleetops_media" — nome técnico, não do produto)
docker run --rm -v fleetops_media:/data -v "$PWD":/backup alpine \
  tar czf /backup/media-$(date +%F).tar.gz -C /data .
```

Restauração: pare o backend, restaure o dump/arquivo e suba novamente. Procedimento detalhado sob responsabilidade da TI.

## 11. Atualização futura

```bash
# Preserve .env e volumes
git pull   # ou rsync do pacote oficial, sem sobrescrever .env
docker compose up -d --build
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py collectstatic --noinput
```

## 12. Diagnóstico rápido

| Sintoma | Causa provável | Ação |
|---------|----------------|------|
| `Bad Request (400)` / DisallowedHost | Host/IP fora de `ALLOWED_HOSTS`/`ACCESS_HOSTS` | Incluir o host em `ACCESS_HOSTS` e recriar o backend |
| Login OK em localhost, falha no IP | Mesmo acima ou CSRF Admin | Conferir `CSRF_TRUSTED_ORIGINS` / `ACCESS_HOSTS` |
| API em `:8000` no navegador | Build sem `VITE_API_URL=/api` | Rebuild do serviço `web` com `VITE_API_URL=/api` |
| 401 após F5 | Token ausente/expirado | Novo login; verificar refresh |
| CSRF 403 no Admin | Origem não confiável | Incluir `http://IP` ou `https://dominio` |
| Containers unhealthy | Logs do backend/db | `docker compose logs backend db` |

## Valores que a TI deve informar

- IP ou hostname definitivo do servidor
- Porta HTTP/HTTPS publicada
- Domínio e certificado (se houver)
- Política de backup
- Conta do primeiro administrador
