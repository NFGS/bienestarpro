"""Configuración del sidecar de IA Local, leída del entorno en cada solicitud."""

from __future__ import annotations

import os
from dataclasses import dataclass
from ipaddress import ip_address
from urllib.parse import urlparse

DEFAULT_OLLAMA_URL = "http://127.0.0.1:11435"
DEFAULT_MODEL = "qwen3.5:2b"
DEFAULT_EMBED_MODEL = "qwen3-embedding:0.6b"


@dataclass(frozen=True)
class Settings:
    ollama_url: str
    model: str
    embed_model: str
    timeout_seconds: float
    max_context_chars: int


def _is_loopback(url: str) -> bool:
    """True si el host es loopback literal; no resuelve DNS para no depender de la red."""
    hostname = urlparse(url).hostname
    if hostname in {"localhost", "::1"}:
        return True
    if not hostname:
        return False
    try:
        return ip_address(hostname).is_loopback
    except ValueError:
        return False


def settings() -> Settings:
    """Valores vigentes; no se cachean para que las pruebas puedan cambiarlos."""
    ollama_url = os.getenv("AI_OLLAMA_URL", DEFAULT_OLLAMA_URL).rstrip("/")
    if not _is_loopback(ollama_url) and os.getenv("AI_ALLOW_REMOTE_OLLAMA") != "true":
        raise RuntimeError(
            "AI_OLLAMA_URL debe ser loopback (127.0.0.1/localhost/::1). "
            "Para un servidor remoto autorizado, define AI_ALLOW_REMOTE_OLLAMA=true."
        )
    return Settings(
        ollama_url=ollama_url,
        model=os.getenv("AI_MODEL", DEFAULT_MODEL),
        embed_model=os.getenv("AI_EMBED_MODEL", DEFAULT_EMBED_MODEL),
        timeout_seconds=float(os.getenv("AI_TIMEOUT_SECONDS", "300")),
        max_context_chars=int(os.getenv("AI_MAX_CONTEXT_CHARS", "12000")),
    )
