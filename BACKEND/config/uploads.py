"""
Validação de uploads documentais e de fotos de vistoria.

A tipagem é determinada pelo conteúdo (assinatura / Pillow), não pelo
Content-Type ou extensão enviados pelo cliente.
"""
from __future__ import annotations

import uuid

from django.conf import settings
from PIL import Image, UnidentifiedImageError
from rest_framework import serializers

# PDF: %PDF-
# JPEG: FF D8 FF
# PNG: 89 50 4E 47
ASSINATURAS = {
    b'%PDF-': 'pdf',
    b'\xff\xd8\xff': 'jpg',
    b'\x89PNG\r\n\x1a\n': 'png',
}

FORMATOS_IMAGEM = {
    'JPEG': 'jpg',
    'PNG': 'png',
}

MSG_DOCUMENTO = 'Envie um arquivo PDF, JPG ou PNG válido.'
MSG_IMAGEM = 'Envie uma imagem JPG ou PNG válida.'
MSG_VAZIO = 'O arquivo enviado está vazio.'
MAX_PIXELS = 40_000_000


def _limite_documento_bytes() -> int:
    return int(getattr(settings, 'DOCUMENTO_TAMANHO_MAXIMO_MB', 10)) * 1024 * 1024


def _limite_vistoria_bytes() -> int:
    return int(getattr(settings, 'VISTORIA_FOTO_TAMANHO_MAXIMO_MB', 8)) * 1024 * 1024


def _ler_cabecalho(arquivo, nbytes: int = 16) -> bytes:
    pos = arquivo.tell() if hasattr(arquivo, 'tell') else 0
    try:
        arquivo.seek(0)
        return arquivo.read(nbytes) or b''
    finally:
        try:
            arquivo.seek(pos)
        except Exception:
            arquivo.seek(0)


def _extensao_por_assinatura(cabecalho: bytes) -> str | None:
    for assinatura, extensao in ASSINATURAS.items():
        if cabecalho.startswith(assinatura):
            return extensao
    return None


def validar_documento(arquivo, *, campo: str | None = None):
    """
    Valida PDF/JPG/PNG por conteúdo e tamanho.
    Devolve metadados {extensao, tamanho_bytes}.
    """
    tamanho = getattr(arquivo, 'size', 0) or 0
    if tamanho <= 0:
        erro = MSG_VAZIO
        raise serializers.ValidationError({campo: [erro]} if campo else erro)

    limite = _limite_documento_bytes()
    if tamanho > limite:
        erro = f'O arquivo deve ter no máximo {limite // (1024 * 1024)} MB.'
        raise serializers.ValidationError({campo: [erro]} if campo else erro)

    cabecalho = _ler_cabecalho(arquivo)
    extensao = _extensao_por_assinatura(cabecalho)
    if not extensao:
        erro = MSG_DOCUMENTO
        raise serializers.ValidationError({campo: [erro]} if campo else erro)

    if extensao in ('jpg', 'png'):
        try:
            arquivo.seek(0)
            with Image.open(arquivo) as imagem:
                if imagem.format not in FORMATOS_IMAGEM:
                    raise serializers.ValidationError(
                        {campo: [MSG_DOCUMENTO]} if campo else MSG_DOCUMENTO
                    )
                largura, altura = imagem.size
                if largura * altura > MAX_PIXELS:
                    erro = 'A imagem tem resolução grande demais.'
                    raise serializers.ValidationError({campo: [erro]} if campo else erro)
                imagem.verify()
            arquivo.seek(0)
            with Image.open(arquivo) as imagem:
                imagem.load()
        except serializers.ValidationError:
            raise
        except (UnidentifiedImageError, OSError, ValueError, SyntaxError, Image.DecompressionBombError):
            erro = MSG_DOCUMENTO
            raise serializers.ValidationError({campo: [erro]} if campo else erro)
        finally:
            arquivo.seek(0)
    else:
        # PDF: exige assinatura e tamanho mínimo razoável
        if tamanho < 8:
            erro = MSG_DOCUMENTO
            raise serializers.ValidationError({campo: [erro]} if campo else erro)
        arquivo.seek(0)

    return {'extensao': extensao, 'tamanho_bytes': tamanho}


def validar_foto_vistoria(arquivo, *, campo: str | None = None):
    """Valida fotos de vistoria (somente JPG/PNG reais)."""
    tamanho = getattr(arquivo, 'size', 0) or 0
    if tamanho <= 0:
        erro = MSG_VAZIO
        raise serializers.ValidationError({campo: [erro]} if campo else erro)

    limite = _limite_vistoria_bytes()
    if tamanho > limite:
        erro = f'A foto deve ter no máximo {limite // (1024 * 1024)} MB.'
        raise serializers.ValidationError({campo: [erro]} if campo else erro)

    try:
        arquivo.seek(0)
        with Image.open(arquivo) as imagem:
            if imagem.format not in FORMATOS_IMAGEM:
                raise serializers.ValidationError(
                    {campo: [MSG_IMAGEM]} if campo else MSG_IMAGEM
                )
            largura, altura = imagem.size
            if largura * altura > MAX_PIXELS:
                erro = 'A imagem tem resolução grande demais.'
                raise serializers.ValidationError({campo: [erro]} if campo else erro)
            imagem.verify()
        arquivo.seek(0)
        with Image.open(arquivo) as imagem:
            imagem.load()
            formato = imagem.format
    except serializers.ValidationError:
        raise
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError, Image.DecompressionBombError):
        erro = MSG_IMAGEM
        raise serializers.ValidationError({campo: [erro]} if campo else erro)
    finally:
        arquivo.seek(0)

    return {
        'extensao': FORMATOS_IMAGEM[formato],
        'tamanho_bytes': tamanho,
    }


def nome_aleatorio(extensao: str) -> str:
    return f'{uuid.uuid4().hex}.{extensao}'
