# Pendências e configurações do departamento

Separação explícita entre o que o software já entrega e o que depende da infraestrutura institucional.

## 1. Problemas corrigidos nesta preparação de entrega

- Acesso por IP com `DisallowedHost` (hosts/origens via `ACCESS_HOSTS`)
- Fallback do frontend para `localhost:8000` em deploy Nginx
- Destino obrigatório em reservas
- Calendário de disponibilidade baseado na API
- Ocupação de agenda: apenas `aprovada` / `em_andamento` (pendente não bloqueia)
- Aprovação com revalidação e `select_for_update`
- Saneamento de dados de demonstração/E2E
- Comando `criar_admin_inicial` e `sanear_entrega_institucional`
- Documentação de implantação institucional e entrega

## 2. Configurações que o departamento deve preencher

| Item | Onde | Observação |
|------|------|------------|
| IP ou hostname definitivo | `ACCESS_HOSTS` / `ALLOWED_HOSTS` | Sem esquema |
| Origens CSRF/CORS | `.env` | Com `http://` ou `https://` |
| Domínio público | `.env` + DNS | Quando existir |
| Certificado HTTPS | Proxy TLS | Ver `HTTPS-PRODUCAO.md` |
| `SECRET_KEY` / auditoria | `.env` | Novas chaves |
| `DB_PASSWORD` | `.env` | Forte |
| Primeiro administrador | `criar_admin_inicial` | Senha institucional |
| SMTP | `FROTA_EMAIL_*` | Opcional; desligado por padrão |
| Porta HTTP | `HTTP_PORT` | Se 80 estiver ocupada |
| Política de backup | Operação | Jobs fora do Compose mínimo |

## 3. Limitações técnicas reais

- Compose entrega HTTP; TLS não vem embutido no `nginx/default.conf` de desenvolvimento
- SPA usa JWT em `localStorage` (não cookie HttpOnly de API)
- E-mail operacional opt-in
- Restore de dump deve ser ensaiado pela TI em ambiente isolado
- Teste em “outro dispositivo da rede” depende de disponibilidade física/rede

## 4. Dependências de infraestrutura externa

- Servidor e capacidade (CPU/RAM/disco)
- Firewall/ liberação de porta
- DNS e certificado
- SMTP institucional (se desejado)
- Política LGPD/retenção de documentos
- Procedimento de backup/restore corporativo
