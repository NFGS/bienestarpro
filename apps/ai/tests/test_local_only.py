"""La configuración por defecto no sale del equipo (RF-45/RNF-06)."""

from __future__ import annotations

from urllib.parse import urlparse

from app.config import settings


def test_ollama_por_defecto_es_loopback(monkeypatch) -> None:
    monkeypatch.delenv("AI_OLLAMA_URL", raising=False)
    host = urlparse(settings().ollama_url).hostname
    assert host in {"127.0.0.1", "localhost", "::1"}
