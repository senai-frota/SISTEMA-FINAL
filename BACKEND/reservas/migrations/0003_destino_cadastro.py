# Destinos administráveis + vínculo histórico em reservas.

from django.db import migrations, models
import django.db.models.deletion


def popular_destinos_de_reservas(apps, schema_editor):
    """
    Cria registros Destino a partir dos textos distintos já gravados em
    Reserva.destino e vincula a FK quando houver correspondência.

    Não inventa nomes novos nem altera o snapshot textual.
    Destinos criados nesta carga ficam ativos para continuidade operacional.
    """
    Destino = apps.get_model('reservas', 'Destino')
    Reserva = apps.get_model('reservas', 'Reserva')

    cache = {}
    for bruto in (
        Reserva.objects.exclude(destino__isnull=True)
        .exclude(destino='')
        .values_list('destino', flat=True)
        .distinct()
    ):
        nome = ' '.join((bruto or '').strip().split())
        if not nome:
            continue
        chave = ' '.join(nome.casefold().split())
        if chave in cache:
            continue
        destino, _ = Destino.objects.get_or_create(
            nome_normalizado=chave,
            defaults={'nome': nome, 'ativo': True},
        )
        cache[chave] = destino

    for reserva in Reserva.objects.exclude(destino__isnull=True).exclude(destino=''):
        nome = ' '.join((reserva.destino or '').strip().split())
        chave = ' '.join(nome.casefold().split())
        destino = cache.get(chave)
        if destino and reserva.destino_cadastro_id is None:
            reserva.destino_cadastro_id = destino.id
            reserva.save(update_fields=['destino_cadastro'])


def noop_reverse(apps, schema_editor):
    # Mantém Destino e snapshot; apenas desfaz vínculo se necessário.
    Reserva = apps.get_model('reservas', 'Reserva')
    Reserva.objects.exclude(destino_cadastro_id=None).update(destino_cadastro_id=None)


class Migration(migrations.Migration):

    dependencies = [
        ('reservas', '0002_initial'),
    ]

    operations = [
        migrations.CreateModel(
            name='Destino',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('nome', models.CharField(max_length=255, verbose_name='Nome')),
                ('nome_normalizado', models.CharField(db_index=True, editable=False, max_length=255, unique=True, verbose_name='Nome normalizado')),
                ('ativo', models.BooleanField(db_index=True, default=True, verbose_name='Ativo')),
                ('criado_em', models.DateTimeField(auto_now_add=True, verbose_name='Criado em')),
                ('atualizado_em', models.DateTimeField(auto_now=True, verbose_name='Atualizado em')),
            ],
            options={
                'verbose_name': 'Destino',
                'verbose_name_plural': 'Destinos',
                'ordering': ['nome'],
            },
        ),
        migrations.AddField(
            model_name='reserva',
            name='destino_cadastro',
            field=models.ForeignKey(
                blank=True,
                help_text=(
                    'Vínculo com o cadastro administrável. Pode ficar vazio em reservas '
                    'legadas anteriores ao catálogo; o texto em "destino" permanece.'
                ),
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name='reservas',
                to='reservas.destino',
                verbose_name='Destino cadastrado',
            ),
        ),
        migrations.RunPython(popular_destinos_de_reservas, noop_reverse),
    ]
