# Mecânica de pernoite — evidências e comportamento

## Fontes históricas

| Fonte | Conteúdo |
|---|---|
| `FROTA/BACKEND/reservas/migrations/0003_reserva_modalidade_reserva_turno.py` | Campos `modalidade` e `turno` |
| `FROTA/BACKEND/reservas/migrations/0004_reserva_pernoite.py` | Campos `pernoite` (bool) e `unidade_pernoite` |
| `FROTA/BACKEND/reservas/serializers.py` | `validar_pernoite`, `validar_intervalo_dias` |
| `FROTA/docs/usuario/manual-usuario.md` | Regras de negócio documentadas |
| `FROTA/SISTEMA-FINAL/.../ReservationFormModal.jsx` | UX de solicitação |
| `FROTA-T/BACKEND/reservas/migrations/0001_initial.py` | Mesmos campos já consolidados (squash) |

No Frota SENAI atual (`FROTA-T`), a mecânica **já estava no backend e no formulário**; as migrations 0003/0004 do SENAI original foram incorporadas ao `0001_initial` (não faltam colunas no banco).

## Regras confirmadas por código/docs

1. `pernoite` é flag booleana na reserva (não é modalidade separada).
2. Só com modalidade **horário personalizado** (proibido em turno).
3. Com `pernoite=True`, `unidade_pernoite` é obrigatória.
4. Sem pernoite, início e fim devem ser no **mesmo dia civil** (fuso local).
5. Com pernoite, o intervalo `data_inicio`→`data_fim` pode atravessar a meia-noite / vários dias (até 14 dias à frente).
6. Conflitos usam o intervalo completo (indisponibilidade em todos os dias/horários cobertos) apenas para reservas **aprovadas** ou **em andamento**; pendentes não ocupam a agenda.
7. Pernoite **não** dispensa check-in/vistoria nem cancela automaticamente de forma diferente.
8. Exibição em aprovações, reservas, relatórios (`pernoites_validas`) e calendário (soma por dia ocupado).

## Não recuperável / fora do escopo evidenciado

- Lista fechada institucional de unidades de pernoite (o original usa texto livre).
- Limite máximo específico de noites além da janela geral de 14 dias.
- Fluxo de aprovação especial só para pernoite (usa o mesmo fluxo de aprovação).

## Uso na interface

Veículos → Reservar → modalidade **Horário personalizado** → marcar **Pernoite** → informar data de retorno e unidade.
