"""
Configuração de produção HTTPS para Frota SENAI / FROTA SENAI.

Uso (somente com TLS real no proxy):
  DJANGO_SETTINGS_MODULE=config.production
  DEBUG=False
  SECURE_PROXY_SSL_HEADER=True   # se o proxy envia X-Forwarded-Proto
  CSRF_TRUSTED_ORIGINS=https://seu-dominio
  ALLOWED_HOSTS=seu-dominio,localhost

NÃO use este módulo em HTTP local — redirecionamento HTTPS e HSTS quebrariam
o ambiente de desenvolvimento.
"""
from decouple import config as env_config

from .settings import *  # noqa: F401, F403

DEBUG = False

# Cookies apenas em HTTPS
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = 'Lax'
CSRF_COOKIE_SAMESITE = 'Lax'

# Redirecionamento e HSTS (habilitar só atrás de TLS terminado)
SECURE_SSL_REDIRECT = True
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = False
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = 'same-origin'
X_FRAME_OPTIONS = 'DENY'

# Proxy (Nginx / load balancer) — ativar via env SECURE_PROXY_SSL_HEADER=True
if env_config('SECURE_PROXY_SSL_HEADER', default=True, cast=bool):
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')

USE_X_FORWARDED_HOST = True

# CORS restrito: sem LAN e sem wildcard
CORS_ALLOW_LAN = False
CORS_ALLOWED_ORIGIN_REGEXES = []

# Renderers: somente JSON (já padrão em settings)
REST_FRAMEWORK = {
    **REST_FRAMEWORK,  # noqa: F405
    'DEFAULT_RENDERER_CLASSES': [
        'rest_framework.renderers.JSONRenderer',
    ],
}
