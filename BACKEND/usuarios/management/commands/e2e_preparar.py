"""
Prepara / limpa dados isolados para E2E (prefixo E2EFX / placas E2E*).

Uso:
  python manage.py e2e_preparar
  python manage.py e2e_preparar --limpar

Não apaga dados operacionais fora do prefixo.
"""
from __future__ import annotations

import json
import secrets
from datetime import timedelta
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management.base import BaseCommand
from django.utils import timezone
from reservas.models import Destino, Reserva
from termos.models import TermoResponsabilidade, VALIDADE_DIAS
from usuarios.models import DocumentoCNH, Setor
from veiculos.models import Veiculo

Usuario = get_user_model()
PREFIXO_NOME = 'E2EFX'
SENHA_PADRAO = 'E2eSenhaForte9'


def _pdf(name='doc.pdf'):
    return SimpleUploadedFile(name, b'%PDF-1.4 e2e-fixture', content_type='application/pdf')


def _matricula_unica():
    # Somente dígitos; evita colisão com 000001
    return f'9{secrets.randbelow(10**7):07d}'


def _placa_unica():
    alfabeto = 'ABCDEFGHJKLMNPRSTUVWXYZ'
    return f"E2E{secrets.choice(alfabeto)}{secrets.randbelow(100):02d}"


class Command(BaseCommand):
    help = 'Prepara ou limpa fixtures E2E isoladas (E2EFX).'

    def add_arguments(self, parser):
        parser.add_argument('--limpar', action='store_true', help='Inativa/cancela fixtures E2E.')
        parser.add_argument('--json', action='store_true', help='Imprime credenciais em JSON.')

    def handle(self, *args, **options):
        if options['limpar']:
            self._limpar()
            self.stdout.write(self.style.SUCCESS('Fixtures E2E limpas/inativadas.'))
            return

        setor, _ = Setor.objects.get_or_create(
            nome=f'{PREFIXO_NOME} Setor',
            defaults={'ativo': True},
        )
        if not setor.ativo:
            setor.ativo = True
            setor.save(update_fields=['ativo'])

        matricula = _matricula_unica()
        usuario = Usuario.objects.create_user(
            matricula=matricula,
            nome=f'{PREFIXO_NOME} Operador',
            email=f'{matricula}@e2e.local',
            password=SENHA_PADRAO,
            is_admin=False,
            setor=setor,
        )
        usuario.precisa_definir_senha = False
        usuario.save(update_fields=['precisa_definir_senha'])

        DocumentoCNH.objects.create(
            usuario=usuario,
            data_validade=timezone.localdate() + timedelta(days=365),
            arquivo=_pdf('cnh-e2e.pdf'),
            status='aprovado',
            data_decisao=timezone.now(),
        )
        TermoResponsabilidade.objects.create(
            usuario=usuario,
            cpf=f'{matricula[-11:]:0>11}'[:11],
            cnh=f'1{matricula[-10:]}'[:11],
            data_solicitacao=timezone.localdate(),
            arquivo_pdf=_pdf('termo-e2e.pdf'),
            status='aprovado',
            data_validade=timezone.localdate() + timedelta(days=VALIDADE_DIAS),
            data_decisao=timezone.now(),
        )

        placa = _placa_unica()
        veiculo = Veiculo.objects.create(
            placa=placa,
            modelo=f'{PREFIXO_NOME} Modelo',
            marca='E2E',
            ano=2024,
            cor='Branco',
            tipo_combustivel='flex',
            capacidade=5,
            status='disponivel',
            km_atual=1000,
        )

        nome_destino = f'{PREFIXO_NOME} Destino'
        destino = Destino.objects.filter(nome__iexact=nome_destino).first()
        if destino is None:
            destino = Destino(nome=nome_destino, ativo=True)
            destino.save()
        elif not destino.ativo:
            destino.ativo = True
            destino.save(update_fields=['ativo'])

        payload = {
            'matricula': matricula,
            'senha': SENHA_PADRAO,
            'usuario_id': usuario.id,
            'veiculo_id': veiculo.id,
            'placa': placa,
            'setor_id': setor.id,
            'destino_id': destino.id,
            'destino_nome': destino.nome,
        }
        if options['json']:
            self.stdout.write(json.dumps(payload))
        else:
            self.stdout.write(json.dumps(payload, indent=2))

    def _limpar(self):
        # Cancela reservas ligadas a usuários/veículos E2E
        usuarios = Usuario.objects.filter(nome__startswith=PREFIXO_NOME)
        veiculos = Veiculo.objects.filter(placa__startswith='E2E')
        Reserva.objects.filter(usuario__in=usuarios).exclude(
            status__in=['cancelada', 'concluida', 'negada'],
        ).update(status='cancelada')
        Reserva.objects.filter(veiculo__in=veiculos).exclude(
            status__in=['cancelada', 'concluida', 'negada'],
        ).update(status='cancelada')
        veiculos.update(status='inativo')
        usuarios.update(is_active=False)
        Destino.objects.filter(nome__startswith=PREFIXO_NOME).update(ativo=False)
