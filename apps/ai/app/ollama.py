"""Cliente mínimo de Ollama para el sidecar (chat y embeddings)."""

from __future__ import annotations

from collections.abc import Sequence
from typing import Any

import httpx

from .config import Settings


class ErrorOllama(RuntimeError):
    """Fallo controlado de Ollama; la API responde 503 sin filtrar detalles internos."""


class ClienteOllama:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def _post(self, path: str, payload: dict[str, Any]) -> dict[str, Any]:
        try:
            with httpx.Client(timeout=self.settings.timeout_seconds) as client:
                response = client.post(
                    f"{self.settings.ollama_url}{path}", json=payload
                )
        except httpx.HTTPError as exc:
            raise ErrorOllama(f"No se pudo contactar a Ollama: {type(exc).__name__}") from exc
        if response.status_code >= 400:
            raise ErrorOllama(f"Ollama respondió {response.status_code}")
        try:
            return response.json()
        except ValueError as exc:
            raise ErrorOllama("Ollama devolvió una respuesta que no es JSON") from exc

    def embed(self, texts: Sequence[str], *, query: bool = False) -> list[list[float]]:
        entradas = [
            (
                "Instruct: Dada una pregunta sobre la normativa del SENA o sobre "
                "protección de datos personales, recupera los pasajes que la responden\n"
                f"Query: {text}"
            )
            if query
            else text
            for text in texts
        ]
        data = self._post(
            "/api/embed",
            {"model": self.settings.embed_model, "input": entradas},
        )
        vectors = data.get("embeddings")
        if not isinstance(vectors, list) or len(vectors) != len(texts):
            raise ErrorOllama("Ollama no devolvió un vector por texto")
        return vectors

    def chat(self, messages: list[dict[str, str]], *, format: object | None = None) -> str:
        payload: dict[str, Any] = {
            "model": self.settings.model,
            "messages": messages,
            "stream": False,
            "think": False,
            "options": {
                "temperature": 0.1,
                "num_ctx": 6144,
                "num_predict": 700,
                "presence_penalty": 0,
            },
        }
        if format is not None:
            payload["format"] = format
            payload["options"]["temperature"] = 0
        data = self._post("/api/chat", payload)
        contenido = (data.get("message") or {}).get("content")
        if not isinstance(contenido, str):
            raise ErrorOllama("Ollama no devolvió contenido")
        return contenido.strip()
