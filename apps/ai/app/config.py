"""Configuración del sidecar de IA Local, leída del entorno en cada solicitud."""

from __future__ import annotations

import os
from dataclasses import dataclass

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


def settings() -> Settings:
    """Valores vigentes; no se cachean para que las pruebas puedan cambiarlos."""
    return Settings(
        ollama_url=os.getenv("AI_OLLAMA_URL", DEFAULT_OLLAMA_URL).rstrip("/"),
        model=os.getenv("AI_MODEL", DEFAULT_MODEL),
        embed_model=os.getenv("AI_EMBED_MODEL", DEFAULT_EMBED_MODEL),
        timeout_seconds=float(os.getenv("AI_TIMEOUT_SECONDS", "300")),
        max_context_chars=int(os.getenv("AI_MAX_CONTEXT_CHARS", "12000")),
    )
