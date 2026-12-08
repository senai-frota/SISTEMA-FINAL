"""
Agenda de disponibilidade por veículo/dia.

Fonte da verdade: mesmas regras de `existem_conflitos`
(apenas aprovada e em_andamento; pendente não ocupa).
Não expõe dados pessoais — apenas intervalos ocupados.
"""
from __future__ import annotations

from datetime import datetime, time, timedelta

from django.utils import timezone

from .models import Reserva
from .serializers import STATUS_OCUPACAO_CONFIRMADA, existem_conflitos

JANELA_INICIO = time(6, 0)
JANELA_FIM = time(22, 0)
GRANULARIDADE_MINUTOS = 30


def _aware(dia, hora, tz):
    return timezone.make_aware(datetime.combine(dia, hora), tz)


def ocupacoes_no_periodo(veiculo, inicio, fim):
    """Intervalos confirmados que intersectam [inicio, fim), sem dados pessoais."""
    qs = Reserva.objects.filter(
        veiculo=veiculo,
        status__in=STATUS_OCUPACAO_CONFIRMADA,
        data_inicio__lt=fim,
        data_fim__gt=inicio,
    ).order_by('data_inicio', 'id')
    return [
        {
            'inicio': r.data_inicio.isoformat(),
            'fim': r.data_fim.isoformat(),
        }
        for r in qs
    ]


def _as_dt(valor):
    if isinstance(valor, str):
        return datetime.fromisoformat(valor)
    return valor


def _slot_ocupado(slot_ini, slot_fim, ocupacoes):
    for oc in ocupacoes:
        ini = _as_dt(oc['inicio'])
        fim = _as_dt(oc['fim'])
        if ini < slot_fim and fim > slot_ini:
            return True
    return False


def montar_dia(veiculo, dia, ocupacoes=None):
    tz = timezone.get_current_timezone()
    dia_ini = _aware(dia, JANELA_INICIO, tz)
    dia_fim = _aware(dia, JANELA_FIM, tz)
    if ocupacoes is None:
        ocupacoes = ocupacoes_no_periodo(veiculo, dia_ini, dia_fim)

    # Clip visual das ocupações ao dia (para a timeline)
    ocupacoes_dia = []
    for oc in ocupacoes:
        ini = max(_as_dt(oc['inicio']), dia_ini)
        fim = min(_as_dt(oc['fim']), dia_fim)
        if ini < fim:
            ocupacoes_dia.append({
                'inicio': ini.isoformat(),
                'fim': fim.isoformat(),
            })

    slots = []
    cursor = dia_ini
    while cursor < dia_fim:
        nxt = cursor + timedelta(minutes=GRANULARIDADE_MINUTOS)
        estado = 'ocupado' if _slot_ocupado(cursor, nxt, ocupacoes) else 'livre'
        slots.append({
            'hora': timezone.localtime(cursor).strftime('%H:%M'),
            'estado': estado,
        })
        cursor = nxt

    return {
        'data': dia.isoformat(),
        'ocupacoes': ocupacoes_dia,
        'slots': slots,
    }


def montar_agenda(veiculo, data_inicio, data_fim=None):
    """
    Agenda para um dia ou intervalo de dias civis (pernoite).
    data_fim inclusivo no calendário civil.
    """
    if data_fim is None:
        data_fim = data_inicio
    if data_fim < data_inicio:
        data_inicio, data_fim = data_fim, data_inicio

    tz = timezone.get_current_timezone()
    periodo_ini = _aware(data_inicio, JANELA_INICIO, tz)
    periodo_fim = _aware(data_fim, JANELA_FIM, tz)
    ocupacoes = ocupacoes_no_periodo(veiculo, periodo_ini, periodo_fim)

    dias = []
    cursor = data_inicio
    while cursor <= data_fim:
        dias.append(montar_dia(veiculo, cursor, ocupacoes=ocupacoes))
        cursor += timedelta(days=1)

    bloqueado = veiculo.status in ('manutencao', 'inativo')
    return {
        'veiculo': veiculo.id,
        'status_veiculo': veiculo.status,
        'veiculo_bloqueado': bloqueado,
        'janela': {
            'inicio': JANELA_INICIO.strftime('%H:%M'),
            'fim': JANELA_FIM.strftime('%H:%M'),
        },
        'granularidade_minutos': GRANULARIDADE_MINUTOS,
        'dias': dias,
    }


def intervalo_livre(veiculo, data_inicio, data_fim):
    """Revalida intervalo com a mesma regra de criação."""
    if veiculo.status in ('manutencao', 'inativo'):
        return False
    return not existem_conflitos(veiculo, data_inicio, data_fim)
