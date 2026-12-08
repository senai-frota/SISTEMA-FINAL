"""Ocupação confirmada: apenas aprovada/em_andamento bloqueiam horários."""
from datetime import datetime, time, timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from reservas.models import Reserva
from reservas.serializers import MSG_APROVACAO_CONFLITO
from reservas.tests import _destino, _make_cnh, _make_termo, _veiculo

Usuario = get_user_model()


class DisponibilidadeOcupacaoConfirmadaTests(APITestCase):
    def setUp(self):
        self.admin = Usuario.objects.create_user(
            matricula='190001', nome='Admin Occ', password='senha123', is_admin=True,
        )
        self.u1 = Usuario.objects.create_user(
            matricula='190002', nome='Func Occ 1', password='senha123', is_admin=False,
        )
        self.u2 = Usuario.objects.create_user(
            matricula='190003', nome='Func Occ 2', password='senha123', is_admin=False,
        )
        _make_cnh(self.u1, admin=self.admin)
        _make_cnh(self.u2, admin=self.admin)
        _make_termo(self.u1, admin=self.admin, cpf_suffix='1')
        _make_termo(self.u2, admin=self.admin, cpf_suffix='2')
        self.veiculo = _veiculo('OCC1A23')
        self.destino = _destino()
        self.dia = timezone.localdate() + timedelta(days=5)
        tz = timezone.get_current_timezone()
        self.inicio = timezone.make_aware(datetime.combine(self.dia, time(10, 0)), tz)
        self.fim = timezone.make_aware(datetime.combine(self.dia, time(12, 0)), tz)

    def _criar(self, usuario, status_reserva='pendente', **extra):
        dados = {
            'usuario': usuario,
            'veiculo': self.veiculo,
            'data_inicio': self.inicio,
            'data_fim': self.fim,
            'motivo': 'OCUPACAO',
            'destino': 'UNIDADE SUL',
            'status': status_reserva,
            'modalidade': 'horario',
        }
        dados.update(extra)
        return Reserva.objects.create(**dados)

    def _payload(self, **extra):
        body = {
            'veiculo': self.veiculo.id,
            'modalidade': 'horario',
            'data_inicio': self.inicio.isoformat(),
            'data_fim': self.fim.isoformat(),
            'motivo': 'Solicitacao',
            'destino_id': self.destino.id,
            'passageiros': 1,
        }
        body.update(extra)
        return body

    def test_pendente_nao_bloqueia_agenda(self):
        self._criar(self.u1, 'pendente')
        self.client.force_authenticate(user=self.u2)
        resp = self.client.get('/api/reservas/agenda/', {
            'veiculo': self.veiculo.id,
            'data': self.dia.isoformat(),
        })
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        ocupados = [s for s in resp.data['dias'][0]['slots'] if s['estado'] == 'ocupado']
        self.assertFalse(any(s['hora'] == '10:00' for s in ocupados))

    def test_aprovada_bloqueia_agenda(self):
        self._criar(self.u1, 'aprovada')
        self.client.force_authenticate(user=self.u2)
        resp = self.client.get('/api/reservas/agenda/', {
            'veiculo': self.veiculo.id,
            'data': self.dia.isoformat(),
        })
        ocupados = [s for s in resp.data['dias'][0]['slots'] if s['estado'] == 'ocupado']
        self.assertTrue(any(s['hora'] == '10:00' for s in ocupados))

    def test_em_andamento_bloqueia_agenda(self):
        self._criar(self.u1, 'em_andamento')
        self.client.force_authenticate(user=self.u2)
        resp = self.client.get('/api/reservas/agenda/', {
            'veiculo': self.veiculo.id,
            'data': self.dia.isoformat(),
        })
        ocupados = [s for s in resp.data['dias'][0]['slots'] if s['estado'] == 'ocupado']
        self.assertTrue(any(s['hora'] == '10:00' for s in ocupados))

    def test_cancelada_nao_bloqueia(self):
        self._criar(self.u1, 'cancelada')
        self.client.force_authenticate(user=self.u2)
        resp = self.client.post('/api/reservas/', self._payload(), format='json')
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.data)

    def test_negada_nao_bloqueia(self):
        self._criar(self.u1, 'negada')
        self.client.force_authenticate(user=self.u2)
        resp = self.client.post('/api/reservas/', self._payload(), format='json')
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.data)

    def test_duas_pendentes_coexistem(self):
        self.client.force_authenticate(user=self.u1)
        r1 = self.client.post('/api/reservas/', self._payload(motivo='A'), format='json')
        self.client.force_authenticate(user=self.u2)
        r2 = self.client.post('/api/reservas/', self._payload(motivo='B'), format='json')
        self.assertEqual(r1.status_code, status.HTTP_201_CREATED, r1.data)
        self.assertEqual(r2.status_code, status.HTTP_201_CREATED, r2.data)

    def test_aprova_quando_sem_ocupacao_confirmada(self):
        reserva = self._criar(self.u1, 'pendente')
        self.client.force_authenticate(user=self.admin)
        resp = self.client.patch(
            f'/api/reservas/{reserva.id}/aprovar/',
            {'status': 'aprovada'},
            format='json',
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.data)
        self.assertEqual(resp.data['status'], 'aprovada')

    def test_aprovacao_impedida_por_aprovada_conflitante(self):
        self._criar(self.u1, 'aprovada')
        pendente = self._criar(self.u2, 'pendente')
        self.client.force_authenticate(user=self.admin)
        resp = self.client.patch(
            f'/api/reservas/{pendente.id}/aprovar/',
            {'status': 'aprovada'},
            format='json',
        )
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn(MSG_APROVACAO_CONFLITO, str(resp.data))

    def test_aprovacao_impedida_por_em_andamento_conflitante(self):
        self._criar(self.u1, 'em_andamento')
        pendente = self._criar(self.u2, 'pendente')
        self.client.force_authenticate(user=self.admin)
        resp = self.client.patch(
            f'/api/reservas/{pendente.id}/aprovar/',
            {'status': 'aprovada'},
            format='json',
        )
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn(MSG_APROVACAO_CONFLITO, str(resp.data))

    def test_apos_aprovacao_agenda_fica_ocupada(self):
        reserva = self._criar(self.u1, 'pendente')
        self.client.force_authenticate(user=self.admin)
        self.client.patch(
            f'/api/reservas/{reserva.id}/aprovar/',
            {'status': 'aprovada'},
            format='json',
        )
        self.client.force_authenticate(user=self.u2)
        agenda = self.client.get('/api/reservas/agenda/', {
            'veiculo': self.veiculo.id,
            'data': self.dia.isoformat(),
        })
        ocupados = [s for s in agenda.data['dias'][0]['slots'] if s['estado'] == 'ocupado']
        self.assertTrue(any(s['hora'] == '10:00' for s in ocupados))

    def test_edicao_nao_permite_conflito_com_aprovada(self):
        aprovada = self._criar(self.u1, 'aprovada')
        outra_ini = self.inicio + timedelta(hours=4)
        outra_fim = self.fim + timedelta(hours=4)
        pendente = self._criar(
            self.u2, 'pendente',
            data_inicio=outra_ini,
            data_fim=outra_fim,
            motivo='EDITAVEL',
        )
        self.client.force_authenticate(user=self.u2)
        resp = self.client.patch(
            f'/api/reservas/{pendente.id}/',
            {
                'data_inicio': aprovada.data_inicio.isoformat(),
                'data_fim': aprovada.data_fim.isoformat(),
            },
            format='json',
        )
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_pernoite_aprovada_bloqueia_intervalo_completo(self):
        dia2 = self.dia + timedelta(days=1)
        tz = timezone.get_current_timezone()
        ini = timezone.make_aware(datetime.combine(self.dia, time(18, 0)), tz)
        fim = timezone.make_aware(datetime.combine(dia2, time(10, 0)), tz)
        Reserva.objects.create(
            usuario=self.u1,
            veiculo=self.veiculo,
            data_inicio=ini,
            data_fim=fim,
            motivo='PERNOITE',
            destino='UNIDADE SUL',
            status='aprovada',
            modalidade='horario',
            pernoite=True,
            unidade_pernoite='UNIDADE SUL',
        )
        self.client.force_authenticate(user=self.u2)
        meio = timezone.make_aware(datetime.combine(self.dia, time(23, 0)), tz)
        disp = self.client.get('/api/reservas/disponibilidade/', {
            'veiculo': self.veiculo.id,
            'data_inicio': meio.isoformat(),
            'data_fim': (meio + timedelta(hours=1)).isoformat(),
        })
        self.assertTrue(disp.data['conflito_horario'])
        agenda = self.client.get('/api/reservas/agenda/', {
            'veiculo': self.veiculo.id,
            'data_inicio': self.dia.isoformat(),
            'data_fim': dia2.isoformat(),
        })
        self.assertEqual(len(agenda.data['dias']), 2)
        d0 = agenda.data['dias'][0]['slots']
        d1 = agenda.data['dias'][1]['slots']
        self.assertTrue(any(s['hora'] == '18:00' and s['estado'] == 'ocupado' for s in d0))
        self.assertTrue(any(s['hora'] == '09:00' and s['estado'] == 'ocupado' for s in d1))
