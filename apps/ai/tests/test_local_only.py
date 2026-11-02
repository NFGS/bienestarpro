"""La configuración por defecto no sale del equipo (RF-45/RNF-06)."""

from __future__ import annotations

from urllib.parse import urlparse

from app.config import settings


def test_ollama_por_defecto_es_loopback(monkeypatch) -> None:
    monkeypatch.delenv("AI_OLLAMA_URL", raising=False)
    host = urlparse(settings().ollama_url).hostname
    assert host in {"127.0.0.1", "localhost", "::1"}


def test_rechaza_ollama_remoto_sin_autorizacion(monkeypatch) -> None:
    monkeypatch.setenv("AI_OLLAMA_URL", "http://192.0.2.10:11434")
    monkeypatch.delenv("AI_ALLOW_REMOTE_OLLAMA", raising=False)
    try:
        settings()
    except RuntimeError as error:
        assert "loopback" in str(error)
    else:
        raise AssertionError("se aceptó un Ollama remoto sin autorización")


def test_permite_remoto_con_bandera_explicita(monkeypatch) -> None:
    monkeypatch.setenv("AI_OLLAMA_URL", "http://192.0.2.10:11434")
    monkeypatch.setenv("AI_ALLOW_REMOTE_OLLAMA", "true")
    assert settings().ollama_url == "http://192.0.2.10:11434"
