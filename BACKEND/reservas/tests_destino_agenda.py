"""Destino obrigatório e agenda de disponibilidade."""
from datetime import datetime, time, timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from reservas.models import Reserva
from reservas.serializers import MSG_DESTINO_OBRIGATORIO
from reservas.tests import _make_cnh, _make_termo, _veiculo

Usuario = get_user_model()


class DestinoObrigatorioTests(APITestCase):
    def setUp(self):
        self.admin = Usuario.objects.create_user(
            matricula='180001', nome='Admin Dest', password='senha123', is_admin=True,
        )
        self.usuario = Usuario.objects.create_user(
            matricula='180002', nome='Func Dest', password='senha123', is_admin=False,
        )
        _make_cnh(self.usuario, admin=self.admin)
        _make_termo(self.usuario, admin=self.admin, cpf_suffix='1')
        self.veiculo = _veiculo('DST1A23')
        self.client.force_authenticate(user=self.usuario)
        self.inicio = timezone.localtime(timezone.now()).replace(
            hour=9, minute=0, second=0, microsecond=0,
        ) + timedelta(days=3)

    def _base(self, **extra):
        payload = {
            'veiculo': self.veiculo.id,
            'modalidade': 'horario',
            'data_inicio': self.inicio.isoformat(),
            'data_fim': (self.inicio + timedelta(hours=2)).isoformat(),
            'motivo': 'Visita',
            'destino': 'UNIDADE SUL',
            'passageiros': 1,
        }
        payload.update(extra)
        return payload

    def test_cria_com_destino(self):
        resp = self.client.post('/api/reservas/', self._base(), format='json')
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.data)
        self.assertEqual(resp.data['destino'], 'UNIDADE SUL')

    def test_rejeita_sem_destino(self):
        payload = self._base()
        payload.pop('destino')
        resp = self.client.post('/api/reservas/', payload, format='json')
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('destino', resp.data)

    def test_rejeita_destino_vazio_ou_espacos(self):
        for valor in ('', '   ', '\t'):
            resp = self.client.post('/api/reservas/', self._base(destino=valor), format='json')
            self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST, valor)
            self.assertIn('destino', resp.data)
            self.assertIn(MSG_DESTINO_OBRIGATORIO, str(resp.data))

    def test_legado_sem_destino_continua_listavel(self):
        reserva = Reserva.objects.create(
            usuario=self.usuario,
            veiculo=self.veiculo,
            data_inicio=self.inicio + timedelta(days=1),
            data_fim=self.inicio + timedelta(days=1, hours=2),
            motivo='LEGADO',
            destino=None,
            status='pendente',
            modalidade='horario',
        )
        resp = self.client.get(f'/api/reservas/{reserva.id}/')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertIn(resp.data.get('destino'), (None, ''))

    def test_atualizacao_exige_destino_em_legado(self):
        reserva = Reserva.objects.create(
            usuario=self.usuario,
            veiculo=self.veiculo,
            data_inicio=self.inicio + timedelta(days=2),
            data_fim=self.inicio + timedelta(days=2, hours=2),
            motivo='LEGADO UPDATE',
            destino=None,
            status='pendente',
            modalidade='horario',
        )
        self.client.force_authenticate(user=self.admin)
        resp = self.client.patch(
            f'/api/reservas/{reserva.id}/',
            {'motivo': 'AJUSTE'},
            format='json',
        )
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('destino', resp.data)
        resp_ok = self.client.patch(
            f'/api/reservas/{reserva.id}/',
            {'destino': 'UNIDADE NORTE'},
            format='json',
        )
        self.assertEqual(resp_ok.status_code, status.HTTP_200_OK, resp_ok.data)
        self.assertEqual(resp_ok.data['destino'], 'UNIDADE NORTE')


class AgendaDisponibilidadeTests(APITestCase):
    def setUp(self):
        self.admin = Usuario.objects.create_user(
            matricula='180011', nome='Admin Agenda', password='senha123', is_admin=True,
        )
        self.usuario = Usuario.objects.create_user(
            matricula='180012', nome='Func Agenda', password='senha123', is_admin=False,
        )
        _make_cnh(self.usuario, admin=self.admin)
        _make_termo(self.usuario, admin=self.admin, cpf_suffix='2')
        self.veiculo = _veiculo('AGD1A23')
        self.client.force_authenticate(user=self.usuario)
        self.dia = timezone.localdate() + timedelta(days=4)
        tz = timezone.get_current_timezone()
        self.inicio = timezone.make_aware(datetime.combine(self.dia, time(10, 0)), tz)
        self.fim = timezone.make_aware(datetime.combine(self.dia, time(12, 0)), tz)
        Reserva.objects.create(
            usuario=self.usuario,
            veiculo=self.veiculo,
            data_inicio=self.inicio,
            data_fim=self.fim,
            motivo='OCUPA',
            destino='UNIDADE SUL',
            status='aprovada',
            modalidade='horario',
        )

    def test_agenda_marca_slots_ocupados_sem_dados_pessoais(self):
        resp = self.client.get('/api/reservas/agenda/', {
            'veiculo': self.veiculo.id,
            'data': self.dia.isoformat(),
        })
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.data)
        self.assertEqual(resp.data['veiculo'], self.veiculo.id)
        self.assertEqual(resp.data['granularidade_minutos'], 30)
        dia = resp.data['dias'][0]
        ocupados = [s for s in dia['slots'] if s['estado'] == 'ocupado']
        livres = [s for s in dia['slots'] if s['estado'] == 'livre']
        self.assertTrue(any(s['hora'] == '10:00' for s in ocupados))
        self.assertTrue(any(s['hora'] == '11:30' for s in ocupados))
        self.assertTrue(any(s['hora'] == '09:00' for s in livres))
        self.assertTrue(any(s['hora'] == '12:00' for s in livres))
        blob = str(resp.data)
        self.assertNotIn(self.usuario.nome, blob)
        self.assertNotIn(self.usuario.matricula, blob)
        for oc in dia['ocupacoes']:
            self.assertIn('inicio', oc)
            self.assertIn('fim', oc)
            self.assertEqual(set(oc.keys()), {'inicio', 'fim'})

    def test_agenda_pendente_nao_ocupa_slot(self):
        Reserva.objects.filter(veiculo=self.veiculo).update(status='pendente')
        resp = self.client.get('/api/reservas/agenda/', {
            'veiculo': self.veiculo.id,
            'data': self.dia.isoformat(),
        })
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        ocupados = [s for s in resp.data['dias'][0]['slots'] if s['estado'] == 'ocupado']
        self.assertFalse(any(s['hora'] == '10:00' for s in ocupados))

    def test_agenda_multidia_pernoite(self):
        dia2 = self.dia + timedelta(days=1)
        resp = self.client.get('/api/reservas/agenda/', {
            'veiculo': self.veiculo.id,
            'data_inicio': self.dia.isoformat(),
            'data_fim': dia2.isoformat(),
        })
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp.data['dias']), 2)

    def test_cancelada_libera_slots(self):
        reserva = Reserva.objects.get(veiculo=self.veiculo, motivo='OCUPA')
        reserva.status = 'cancelada'
        reserva.save(update_fields=['status'])
        resp = self.client.get('/api/reservas/agenda/', {
            'veiculo': self.veiculo.id,
            'data': self.dia.isoformat(),
        })
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        ocupados = [s for s in resp.data['dias'][0]['slots'] if s['estado'] == 'ocupado']
        self.assertFalse(any(s['hora'] == '10:00' for s in ocupados))

    def test_agenda_exige_autenticacao(self):
        self.client.force_authenticate(user=None)
        resp = self.client.get('/api/reservas/agenda/', {
            'veiculo': self.veiculo.id,
            'data': self.dia.isoformat(),
        })
        self.assertIn(resp.status_code, (401, 403))
