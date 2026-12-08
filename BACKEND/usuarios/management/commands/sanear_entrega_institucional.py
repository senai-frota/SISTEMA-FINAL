"""
Remove dados operacionais de desenvolvimento/demonstração para entrega institucional.

Preserva: migrações, estrutura, permissões Django, índices.

Uso (irreversível sem backup):

  python manage.py sanear_entrega_institucional --confirmar

Não roda no entrypoint. Exige flag explícita.
"""
from __future__ import annotations

import shutil
from pathlib import Path

from django.conf import settings
from django.contrib.sessions.models import Session
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction


class Command(BaseCommand):
    help = 'Sanea dados operacionais para entrega institucional (exige --confirmar).'

    def add_arguments(self, parser):
        parser.add_argument(
            '--confirmar',
            action='store_true',
            help='Confirma a remoção irreversível de dados operacionais.',
        )
        parser.add_argument(
            '--manter-midia',
            action='store_true',
            help='Não apaga arquivos em MEDIA_ROOT (apenas registros no banco).',
        )

    def handle(self, *args, **options):
        if not options['confirmar']:
            raise CommandError(
                'Abortado. Reexecute com --confirmar após backup. '
                'Esta operação remove usuários, reservas, veículos, documentos e auditoria operacional.'
            )

        with transaction.atomic():
            self._apagar_operacional()

        if not options['manter_midia']:
            self._limpar_midia()

        self._relatorio_final()

    def _apagar_operacional(self):
        from django.contrib.admin.models import LogEntry
        from rest_framework_simplejwt.token_blacklist.models import (
            BlacklistedToken,
            OutstandingToken,
        )

        from auditoria.models import RegistroAuditoria
        from reservas.models import (
            AutorizacaoCheckinAntecipado,
            EventoOperacional,
            Reserva,
        )
        from termos.models import TermoResponsabilidade
        from usuarios.models import DocumentoCNH, Setor, SolicitacaoRecuperacaoSenha, Usuario
        from veiculos.models import FotoVeiculo, Veiculo, VeiculoBackup
        from vistorias.models import FotoVistoria, Vistoria

        contagens = {
            'fotos_vistoria': FotoVistoria.objects.count(),
            'vistorias': Vistoria.objects.count(),
            'autorizacoes_checkin': AutorizacaoCheckinAntecipado.objects.count(),
            'eventos_operacionais': EventoOperacional.objects.count(),
            'reservas': Reserva.objects.count(),
            'fotos_veiculo': FotoVeiculo.objects.count(),
            'veiculos_backup': VeiculoBackup.objects.count(),
            'veiculos': Veiculo.objects.count(),
            'termos': TermoResponsabilidade.objects.count(),
            'cnh': DocumentoCNH.objects.count(),
            'recuperacao': SolicitacaoRecuperacaoSenha.objects.count(),
            'auditoria': RegistroAuditoria.objects.count(),
            'tokens': OutstandingToken.objects.count(),
            'usuarios': Usuario.objects.count(),
            'setores': Setor.objects.count(),
            'sessoes': Session.objects.count(),
            'admin_log': LogEntry.objects.count(),
        }
        self.stdout.write('Inventário pré-saneamento: ' + str(contagens))

        # Ordem segura de exclusão ORM
        FotoVistoria.objects.all().delete()
        Vistoria.objects.all().delete()
        AutorizacaoCheckinAntecipado.objects.all().delete()
        EventoOperacional.objects.all().delete()
        Reserva.objects.all().delete()
        FotoVeiculo.objects.all().delete()
        VeiculoBackup.objects.all().delete()
        Veiculo.objects.all().delete()
        TermoResponsabilidade.objects.all().delete()
        DocumentoCNH.objects.all().delete()
        SolicitacaoRecuperacaoSenha.objects.all().delete()

        BlacklistedToken.objects.all().delete()
        OutstandingToken.objects.all().delete()
        Session.objects.all().delete()
        LogEntry.objects.all().delete()

        # Auditoria é append-only no ORM — TRUNCATE documentado para entrega limpa.
        with connection.cursor() as cursor:
            cursor.execute('TRUNCATE TABLE auditoria_registroauditoria RESTART IDENTITY CASCADE')

        Usuario.objects.all().delete()
        Setor.objects.all().delete()

        self.stdout.write(self.style.WARNING('Dados operacionais removidos do banco.'))

    def _limpar_midia(self):
        root = Path(settings.MEDIA_ROOT)
        if not root.exists():
            self.stdout.write('MEDIA_ROOT inexistente — nada a limpar.')
            return
        removidos = 0
        for filho in root.iterdir():
            if filho.name.startswith('.'):
                continue
            if filho.is_dir():
                shutil.rmtree(filho)
                removidos += 1
            elif filho.is_file():
                filho.unlink()
                removidos += 1
        self.stdout.write(self.style.WARNING(f'Mídia operacional limpa ({removidos} itens em {root}).'))

    def _relatorio_final(self):
        from auditoria.models import RegistroAuditoria
        from reservas.models import Reserva
        from usuarios.models import Usuario
        from veiculos.models import Veiculo
        from vistorias.models import Vistoria

        self.stdout.write(self.style.SUCCESS(
            'Estado pós-saneamento: '
            f'usuarios={Usuario.objects.count()} '
            f'veiculos={Veiculo.objects.count()} '
            f'reservas={Reserva.objects.count()} '
            f'vistorias={Vistoria.objects.count()} '
            f'auditoria={RegistroAuditoria.objects.count()}'
        ))
        self.stdout.write(
            'Próximo passo: docker compose exec backend python manage.py criar_admin_inicial '
            '--matricula <MATRICULA> --nome "<NOME>" --password \'<SENHA_FORTE>\''
        )
