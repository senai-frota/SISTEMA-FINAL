"""Destino obrigatório (catálogo) e agenda de disponibilidade."""
from datetime import datetime, time, timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from reservas.models import Destino, Reserva
from reservas.serializers import MSG_DESTINO_OBRIGATORIO, MSG_DESTINO_INATIVO, MSG_DESTINO_TEXTO_LIVRE
from reservas.tests import _destino, _make_cnh, _make_termo, _veiculo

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
        self.destino = _destino('UNIDADE SUL')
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
            'destino_id': self.destino.id,
            'passageiros': 1,
        }
        payload.update(extra)
        return payload

    def test_cria_com_destino_ativo(self):
        resp = self.client.post('/api/reservas/', self._base(), format='json')
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.data)
        self.assertEqual(resp.data['destino'], 'UNIDADE SUL')
        self.assertEqual(resp.data['destino_id'], self.destino.id)
        reserva = Reserva.objects.get(pk=resp.data['id'])
        self.assertEqual(reserva.destino_cadastro_id, self.destino.id)

    def test_rejeita_sem_destino_id(self):
        payload = self._base()
        payload.pop('destino_id')
        resp = self.client.post('/api/reservas/', payload, format='json')
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('destino_id', resp.data)

    def test_rejeita_texto_livre(self):
        payload = self._base()
        payload.pop('destino_id')
        payload['destino'] = 'TEXTO LIVRE'
        resp = self.client.post('/api/reservas/', payload, format='json')
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn(MSG_DESTINO_TEXTO_LIVRE, str(resp.data))

    def test_rejeita_destino_inexistente(self):
        resp = self.client.post('/api/reservas/', self._base(destino_id=999999), format='json')
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('destino_id', resp.data)

    def test_rejeita_destino_desativado(self):
        inativo = _destino('DESTINO INATIVO', ativo=False)
        resp = self.client.post('/api/reservas/', self._base(destino_id=inativo.id), format='json')
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn(MSG_DESTINO_INATIVO, str(resp.data))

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
        self.assertIn('destino_id', resp.data)
        norte = _destino('UNIDADE NORTE')
        resp_ok = self.client.patch(
            f'/api/reservas/{reserva.id}/',
            {'destino_id': norte.id},
            format='json',
        )
        self.assertEqual(resp_ok.status_code, status.HTTP_200_OK, resp_ok.data)
        self.assertEqual(resp_ok.data['destino'], 'UNIDADE NORTE')
        self.assertEqual(resp_ok.data['destino_id'], norte.id)

    def test_preserva_snapshot_apos_renomear_cadastro(self):
        resp = self.client.post('/api/reservas/', self._base(), format='json')
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.data)
        reserva_id = resp.data['id']
        self.client.force_authenticate(user=self.admin)
        patch = self.client.patch(
            f'/api/reservas/destinos/{self.destino.id}/',
            {'nome': 'NOME NOVO'},
            format='json',
        )
        self.assertEqual(patch.status_code, status.HTTP_200_OK, patch.data)
        self.client.force_authenticate(user=self.usuario)
        detalhe = self.client.get(f'/api/reservas/{reserva_id}/')
        self.assertEqual(detalhe.data['destino'], 'UNIDADE SUL')


class DestinoAdminApiTests(APITestCase):
    def setUp(self):
        self.admin = Usuario.objects.create_user(
            matricula='180021', nome='Admin Cat', password='senha123', is_admin=True,
        )
        self.usuario = Usuario.objects.create_user(
            matricula='180022', nome='Func Cat', password='senha123', is_admin=False,
        )
        self.client.force_authenticate(user=self.admin)

    def test_funcionario_nao_cria_destino(self):
        self.client.force_authenticate(user=self.usuario)
        resp = self.client.post('/api/reservas/destinos/', {'nome': 'X'}, format='json')
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

    def test_crud_listagem_ativacao(self):
        criar = self.client.post('/api/reservas/destinos/', {
            'nome': 'Campus Norte',
            'ativo': True,
        }, format='json')
        self.assertEqual(criar.status_code, status.HTTP_201_CREATED, criar.data)
        destino_id = criar.data['id']

        dup = self.client.post('/api/reservas/destinos/', {
            'nome': 'campus norte',
            'ativo': True,
        }, format='json')
        self.assertEqual(dup.status_code, status.HTTP_400_BAD_REQUEST)

        lista = self.client.get('/api/reservas/destinos/')
        self.assertEqual(lista.status_code, status.HTTP_200_OK)
        payload_lista = lista.data.get('results', lista.data) if isinstance(lista.data, dict) else lista.data
        nomes = [d['nome'] for d in payload_lista]
        self.assertIn('Campus Norte', nomes)

        patch = self.client.patch(f'/api/reservas/destinos/{destino_id}/', {
            'ativo': False,
        }, format='json')
        self.assertEqual(patch.status_code, status.HTTP_200_OK, patch.data)
        self.assertFalse(patch.data['ativo'])

        ativos = self.client.get('/api/reservas/destinos/', {'ativo': 'true'})
        payload_ativos = ativos.data.get('results', ativos.data) if isinstance(ativos.data, dict) else ativos.data
        nomes_ativos = [d['nome'] for d in payload_ativos]
        self.assertNotIn('Campus Norte', nomes_ativos)

        self.client.force_authenticate(user=self.usuario)
        lista_user = self.client.get('/api/reservas/destinos/')
        self.assertEqual(lista_user.status_code, status.HTTP_200_OK)
        payload_user = lista_user.data.get('results', lista_user.data) if isinstance(lista_user.data, dict) else lista_user.data
        nomes_user = [d['nome'] for d in payload_user]
        self.assertNotIn('Campus Norte', nomes_user)

    def test_desativar_nao_apaga_reservas(self):
        destino = _destino('HISTORICO')
        usuario = self.usuario
        _make_cnh(usuario, admin=self.admin)
        _make_termo(usuario, admin=self.admin, cpf_suffix='9')
        veiculo = _veiculo('DST9Z99')
        inicio = timezone.now() + timedelta(days=2)
        reserva = Reserva.objects.create(
            usuario=usuario,
            veiculo=veiculo,
            data_inicio=inicio,
            data_fim=inicio + timedelta(hours=2),
            motivo='HIST',
            destino='HISTORICO',
            destino_cadastro=destino,
            status='pendente',
            modalidade='horario',
        )
        resp = self.client.patch(
            f'/api/reservas/destinos/{destino.id}/',
            {'ativo': False},
            format='json',
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        reserva.refresh_from_db()
        self.assertEqual(reserva.destino, 'HISTORICO')
        self.assertEqual(reserva.destino_cadastro_id, destino.id)
        self.assertTrue(Destino.objects.filter(pk=destino.id).exists())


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
        self.destino = _destino()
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
            destino_cadastro=self.destino,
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
