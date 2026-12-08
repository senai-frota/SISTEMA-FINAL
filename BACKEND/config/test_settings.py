"""
Settings usados apenas por `manage.py test --settings=config.test_settings`.
Isola os testes do PostgreSQL/Supabase de desenvolvimento.
"""
from .settings import *  # noqa: F401, F403

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': BASE_DIR / 'test_db.sqlite3',  # noqa: F405
    }
}

# Testes usam sempre disco local (não dependem do bucket Supabase).
USE_SUPABASE_STORAGE = False
FROTA_EMAIL_ENABLED = False
EMAIL_BACKEND = 'django.core.mail.backends.locmem.EmailBackend'

# Evita flaky por rate-limit compartilhado (mesmo IP 127.0.0.1 entre casos).
RECUPERACAO_LIMITE_IP_HORA = 10_000
REST_FRAMEWORK = {
    **REST_FRAMEWORK,  # noqa: F405
    'DEFAULT_THROTTLE_RATES': {
        **REST_FRAMEWORK.get('DEFAULT_THROTTLE_RATES', {}),  # noqa: F405
        'login': '1000/min',
        'recuperacao': '1000/min',
    },
}
STORAGES = {
    'default': {
        'BACKEND': 'django.core.files.storage.FileSystemStorage',
        'OPTIONS': {
            'location': str(MEDIA_ROOT),  # noqa: F405
            'base_url': MEDIA_URL,  # noqa: F405
        },
    },
    'staticfiles': {
        'BACKEND': 'django.contrib.staticfiles.storage.StaticFilesStorage',
    },
}
