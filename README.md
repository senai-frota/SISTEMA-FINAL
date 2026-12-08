# Sistema de Gestão de Frota — SENAI

Aplicação web institucional para gestão da frota de veículos do SENAI: solicitação e aprovação de reservas, check-in/check-out com vistoria fotográfica, controle de CNH e termo de responsabilidade, relatórios e trilha de auditoria.

| | |
|---|---|
| Nome oficial | Sistema de Gestão de Frota — SENAI |
| Nome curto na interface | Frota SENAI / FROTA / SENAI |
| Frontend | React 18 + Vite 5 (`SISTEMA-FINAL/`) |
| Backend | Django 5.2 + DRF (`BACKEND/`) |
| Banco | PostgreSQL 16 (Compose) |
| Fuso | `America/Sao_Paulo` |
| Classificação | Uso interno |

Documentação: **[docs/README.md](docs/README.md)** · Entrega: **[docs/ENTREGA.md](docs/ENTREGA.md)**

## Escopo

Funcionários autenticados (matrícula e senha) solicitam veículos; administradores aprovam; a retirada e a devolução exigem vistoria fotográfica no celular. Há trilha de auditoria com integridade encadeada.

**Não implementado:** telemetria GPS obrigatória, aplicativo nativo, faturamento, ERP SENAI, envio real de e-mail (código existe e permanece desligado por padrão).

## Principais funcionalidades

- Autenticação por matrícula e senha (JWT), primeiro acesso e recuperação assistida por administrador
- Cadastro de veículos, galeria de fotos e consulta auxiliar FIPE (opcional)
- Reservas por horário ou turno, com destino obrigatório e aprovação/negação justificada
- Agenda de disponibilidade (ocupação apenas por reservas aprovadas ou em andamento)
- Pernoite institucional (flag + unidade; só em horário personalizado)
- Check-in e check-out com vistoria fotográfica e quilometragem (mobile)
- CNH e termo de responsabilidade com fluxo de aprovação
- Catálogo de setores, relatórios exportáveis e auditoria

## Arquitetura

```mermaid
flowchart LR
  Navegador[Navegador SPA] -->|HTTP /api /admin /media /static| Nginx
  Nginx --> Django[Gunicorn Django]
  Django --> PG[(PostgreSQL)]
  Django --> Disco[Volume media]
  Rotina[Serviço rotina] --> PG
  Django -.->|opcional HTTPS| FIPE[API FIPE Parallelum]
```

O `compose.yaml` publica HTTP (`listen 80`). TLS não está embutido no Compose. Serviços: `db`, `backend`, `rotina`, `web`.

## Estrutura do repositório

```
├── BACKEND/           # API Django
├── SISTEMA-FINAL/     # SPA React
├── nginx/             # Configuração do proxy
├── docs/              # Documentação detalhada
├── compose.yaml       # Ambiente Docker
├── .env.example       # Modelo de variáveis (sem segredos)
└── README-DOCKER.md   # Operação Docker
```

## Configuração e inicialização

```bash
cp .env.example .env
# Preencha: SECRET_KEY, AUDITORIA_CHAVE_INTEGRIDADE, DB_PASSWORD,
#           ACCESS_HOSTS (IP/hostname), CSRF/CORS, HTTP_PORT
python3 -c "import secrets; print(secrets.token_urlsafe(50))"
docker compose up -d --build
```

Primeiro administrador (banco sem usuários):

```bash
docker compose exec backend python manage.py criar_admin_inicial \
  --matricula <MATRICULA> --nome "<NOME>" --password '<SENHA_FORTE>'
```

Guia completo: [docs/IMPLANTACAO-INSTITUCIONAL.md](docs/IMPLANTACAO-INSTITUCIONAL.md).

## Migrações

Este repositório usa **migrações consolidadas** adequadas a instalação **greenfield** (banco novo). Instalações antigas que aplicaram séries incrementais anteriores não devem trocar o histórico de migrações improvisadamente — planeje instalação limpa ou procedimento específico de migração com a TI.

## Identidade

A identidade oficial do produto é **Sistema de Gestão de Frota — SENAI**.  
Arquivos em `IDENTIDADE/extracted/` são material histórico de referência visual antiga e **não** definem a marca do produto entregue.

## Licença

Ver [LICENSE](LICENSE).
