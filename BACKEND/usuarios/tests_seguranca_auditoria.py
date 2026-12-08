"""
Regressões de segurança identificadas na auditoria integral.
"""
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from usuarios.models import Usuario
from usuarios.permissions import IsAdmin


def _pdf(nome='doc.pdf'):
    return SimpleUploadedFile(nome, b'%PDF-1.4 conteudo-teste', content_type='application/pdf')


def _html_disfarçado(nome='cnh.pdf'):
    return SimpleUploadedFile(
        nome,
        b'<html><script>alert(1)</script></html>',
        content_type='application/pdf',
    )


class UploadDocumentoSegurancaTests(APITestCase):
    def setUp(self):
        self.user = Usuario.objects.create_user(
            matricula='900001', nome='Motorista Audit', password='SenhaForte9', is_admin=False,
        )
        self.client.force_authenticate(user=self.user)

    def test_cnh_rejeita_html_com_extensao_pdf(self):
        resp = self.client.post(
            '/api/usuarios/cnh/',
            {'arquivo': _html_disfarçado()},
            format='multipart',
        )
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_cnh_aceita_pdf_real(self):
        resp = self.client.post(
            '/api/usuarios/cnh/',
            {'arquivo': _pdf('ok.pdf')},
            format='multipart',
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)


class AdminInativoSegurancaTests(APITestCase):
    def test_admin_inativo_nao_autentica(self):
        admin = Usuario.objects.create_user(
            matricula='900002', nome='Admin Inativo', password='SenhaForte9', is_admin=True,
        )
        admin.is_active = False
        admin.save(update_fields=['is_active'])
        resp = self.client.post('/api/usuarios/login/', {
            'matricula': '900002',
            'password': 'SenhaForte9',
        }, format='json')
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_is_admin_exige_conta_ativa(self):
        admin = Usuario.objects.create_user(
            matricula='900003', nome='Admin Flag', password='SenhaForte9', is_admin=True,
        )
        admin.is_active = False
        admin.save(update_fields=['is_active'])

        class Req:
            user = admin

        self.assertFalse(IsAdmin().has_permission(Req(), None))

    def test_admin_sem_senha_nao_faz_primeiro_acesso_vazio(self):
        admin = Usuario.objects.create_user(
            matricula='900004', nome='Admin Sem Senha', password=None, is_admin=True,
        )
        self.assertTrue(admin.precisa_definir_senha)
        resp = self.client.post('/api/usuarios/login/', {
            'matricula': '900004',
            'password': '',
        }, format='json')
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)


class VistoriaImutavelSegurancaTests(APITestCase):
    def setUp(self):
        from datetime import timedelta
        from django.utils import timezone
        from reservas.models import Reserva
        from veiculos.models import Veiculo
        from vistorias.models import Vistoria

        self.user = Usuario.objects.create_user(
            matricula='900010', nome='Op Vistoria', password='SenhaForte9', is_admin=False,
        )
        self.outro = Usuario.objects.create_user(
            matricula='900011', nome='Outro Op', password='SenhaForte9', is_admin=False,
        )
        self.veiculo = Veiculo.objects.create(
            placa='TST1A23', modelo='TESTE', marca='AUDIT', ano=2024, cor='PRATA',
            status='disponivel', km_atual=1000,
        )
        inicio = timezone.now() + timedelta(hours=1)
        fim = inicio + timedelta(hours=2)
        self.reserva = Reserva.objects.create(
            usuario=self.user,
            veiculo=self.veiculo,
            data_inicio=inicio,
            data_fim=fim,
            motivo='AUDITORIA',
            destino='TESTE',
            passageiros=1,
            status='aprovada',
        )
        self.reserva_outro = Reserva.objects.create(
            usuario=self.outro,
            veiculo=self.veiculo,
            data_inicio=fim + timedelta(hours=1),
            data_fim=fim + timedelta(hours=3),
            motivo='AUDITORIA',
            destino='TESTE',
            passageiros=1,
            status='aprovada',
        )
        self.vistoria = Vistoria.objects.create(
            reserva=self.reserva,
            tipo='checkin',
            unidade='sul',
            quilometragem=1000,
            realizada_por=self.user,
        )

    def test_usuario_nao_pode_patch_vistoria(self):
        self.client.force_authenticate(user=self.user)
        resp = self.client.patch(
            f'/api/vistorias/{self.vistoria.id}/',
            {'reserva': self.reserva_outro.id, 'quilometragem': 1},
            format='json',
        )
        self.assertEqual(resp.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.vistoria.refresh_from_db()
        self.assertEqual(self.vistoria.reserva_id, self.reserva.id)
        self.assertEqual(self.vistoria.quilometragem, 1000)
