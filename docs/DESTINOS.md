# Destinos de reserva administráveis

| Campo | Valor |
|-------|--------|
| Produto | Sistema de Gestão de Frota — SENAI |
| Escopo | Cadastro de locais usados na solicitação de reserva |

## Modelo

- Entidade `Destino`: `nome`, `nome_normalizado` (único), `ativo`, timestamps.
- `Reserva.destino` permanece como **snapshot textual** no momento da solicitação.
- `Reserva.destino_cadastro` (FK `PROTECT`, opcional) vincula ao cadastro.

## Compatibilidade histórica

A migração `reservas.0003_destino_cadastro`:

1. Cria a tabela de destinos.
2. Deduplica textos distintos já gravados em `Reserva.destino`.
3. Cria registros ativos correspondentes e preenche a FK quando houver match.
4. **Não** altera nem apaga o texto histórico da reserva.

Reservas sem texto de destino continuam consultáveis; na edição passam a exigir `destino_id` do catálogo.

## API

| Método | Rota | Quem |
|--------|------|------|
| GET | `/api/reservas/destinos/?ativo=true` | Autenticado (solicitante vê só ativos por padrão) |
| POST/PATCH | `/api/reservas/destinos/` | Admin |
| POST reserva | `/api/reservas/` com `destino_id` | Solicitante |

Texto livre em `destino` na criação/atualização é rejeitado.

## UI

- Administração: menu **Destinos** (admin).
- Reserva: select alimentado pelos destinos ativos; bloqueio com mensagem se não houver nenhum.
