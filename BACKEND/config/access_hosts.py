"""
Helpers de hosts/origens públicas (LAN, hostname, domínio).

Permite que a implantação informe ACCESS_HOSTS no .env e derive
ALLOWED_HOSTS / CSRF_TRUSTED_ORIGINS / CORS_ALLOWED_ORIGINS sem
alterar código. Não usa curingas.
"""
from __future__ import annotations


def merge_unique(*sequences):
    seen = set()
    out = []
    for seq in sequences:
        for raw in seq or ():
            item = str(raw).strip()
            if not item or item in seen:
                continue
            seen.add(item)
            out.append(item)
    return out


def origins_from_hosts(hosts, schemes=('http', 'https'), extra_ports=()):
    """
    Gera origens CSRF/CORS a partir de hosts sem esquema.

    Portas padrão (80/443) não são sufixadas. Portas extras (ex.: 8080)
    geram http://host:8080 e https://host:8080 quando informadas.
    """
    origins = []
    ports = [str(p).strip() for p in (extra_ports or ()) if str(p).strip()]
    for host in hosts or ():
        host = str(host).strip()
        if not host or '://' in host:
            continue
        # Host:porta explícito no ACCESS_HOSTS → origem com o esquema.
        if ':' in host and not host.startswith('['):
            # IPv4:porta ou hostname:porta
            for scheme in schemes:
                origins.append(f'{scheme}://{host}')
            continue
        for scheme in schemes:
            origins.append(f'{scheme}://{host}')
            for port in ports:
                if (scheme == 'http' and port == '80') or (scheme == 'https' and port == '443'):
                    continue
                origins.append(f'{scheme}://{host}:{port}')
    return merge_unique(origins)


def split_hosts_and_origins(values):
    """Separa entradas sem esquema (hosts) das que já são origens."""
    hosts = []
    origins = []
    for raw in values or ():
        item = str(raw).strip()
        if not item:
            continue
        if '://' in item:
            origins.append(item.rstrip('/'))
        else:
            hosts.append(item)
    return hosts, origins
