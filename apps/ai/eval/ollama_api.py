"""Cliente HTTP mínimo de Ollama (solo ``urllib``).

Se usa ``/api/chat`` y ``/api/embed`` sin streaming. Las duraciones (en
nanosegundos) que devuelve Ollama permiten calcular el tiempo hasta el primer
token (``load_duration + prompt_eval_duration``) y los tokens por segundo de la
generación (``eval_count / eval_duration``).
"""

from __future__ import annotations

import json
import re
import time
import urllib.error
import urllib.request
from collections.abc import Callable, Mapping, Sequence
from typing import Any

_THINK_RE = re.compile(r"<think>.*?</think>", re.DOTALL | re.IGNORECASE)

# Servidor aislado de usuario (Ollama 0.40.13, modelos en ~/.local/share/ollama-bench).
# El Ollama del sistema (puerto 11434, 0.24.0) no carga Qwen3.5 y no se toca.
HOST_USUARIO = "http://127.0.0.1:11435"
HOST_SISTEMA = "http://127.0.0.1:11434"
HOST_POR_DEFECTO = HOST_USUARIO
NS = 1e9


class ErrorOllama(RuntimeError):
    """Respuesta de error o fallo de conexión con el servidor de Ollama."""

    def __init__(
        self, mensaje: str, estado: int | None = None, cuerpo: str = ""
    ) -> None:
        super().__init__(mensaje)
        self.estado = estado
        self.cuerpo = cuerpo


def normalizar_host(host: str) -> str:
    """Acepta ``127.0.0.1:11435`` o una URL completa."""
    host = host.strip().rstrip("/")
    return host if host.startswith(("http://", "https://")) else f"http://{host}"


def texto_respuesta(r: Mapping[str, Any]) -> str:
    """Contenido de ``message`` sin bloques ``<think>…</think>`` residuales."""
    contenido = str((r.get("message") or {}).get("content") or "")
    return _THINK_RE.sub("", contenido).strip()


def tiempo_primer_token_s(r: Mapping[str, Any]) -> float:
    """``(load_duration + prompt_eval_duration)`` en segundos."""
    return (int(r.get("load_duration", 0)) + int(r.get("prompt_eval_duration", 0))) / NS


def tokens_por_segundo(r: Mapping[str, Any]) -> float | None:
    """Velocidad de generación; ``None`` si no hay datos suficientes."""
    dur = int(r.get("eval_duration", 0))
    cuenta = int(r.get("eval_count", 0))
    return cuenta / (dur / NS) if dur > 0 and cuenta > 0 else None


def velocidad_prefill(r: Mapping[str, Any]) -> float | None:
    """Tokens evaluados por segundo en el prefill; ``None`` si no hay datos."""
    dur = int(r.get("prompt_eval_duration", 0))
    cuenta = int(r.get("prompt_eval_count", 0))
    return cuenta / (dur / NS) if dur > 0 and cuenta > 0 else None


class ClienteOllama:
    def __init__(self, host: str = HOST_POR_DEFECTO, timeout_s: float = 3600.0) -> None:
        self.host = normalizar_host(host)
        self.timeout_s = timeout_s

    def _pedir(
        self,
        metodo: str,
        ruta: str,
        carga: Mapping[str, Any] | None = None,
        timeout_s: float | None = None,
    ) -> dict[str, Any]:
        datos = None if carga is None else json.dumps(carga).encode("utf-8")
        req = urllib.request.Request(
            f"{self.host}{ruta}",
            data=datos,
            method=metodo,
            headers={"Content-Type": "application/json"} if datos else {},
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout_s or self.timeout_s) as r:
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            cuerpo = exc.read().decode("utf-8", "replace")
            raise ErrorOllama(
                f"HTTP {exc.code} en {ruta}: {cuerpo[:300]}", exc.code, cuerpo
            ) from exc
        except (urllib.error.URLError, TimeoutError, ConnectionError) as exc:
            raise ErrorOllama(
                f"No se pudo contactar a Ollama en {self.host}: {exc}"
            ) from exc
        except json.JSONDecodeError as exc:
            raise ErrorOllama(f"Respuesta no JSON de {ruta}: {exc}") from exc

    # ---- consulta ------------------------------------------------------- #
    def version(self) -> str:
        return str(self._pedir("GET", "/api/version", timeout_s=15)["version"])

    def modelos(self) -> list[dict[str, Any]]:
        return list(self._pedir("GET", "/api/tags", timeout_s=30).get("models", []))

    def tam_modelo(self, nombre: str) -> int | None:
        """Tamaño en disco (bytes) de un modelo instalado, o ``None`` si no existe.

        ``qwen3-embedding`` se interpreta como ``qwen3-embedding:latest``.
        """
        nombre = nombre if ":" in nombre else f"{nombre}:latest"
        for m in self.modelos():
            if nombre in (m.get("name"), m.get("model")):
                return int(m["size"])
        return None

    def mostrar(self, nombre: str) -> dict[str, Any]:
        return self._pedir("POST", "/api/show", {"model": nombre}, timeout_s=60)

    def cargados(self) -> list[dict[str, Any]]:
        return list(self._pedir("GET", "/api/ps", timeout_s=15).get("models", []))

    # ---- inferencia ----------------------------------------------------- #
    def embed(
        self,
        modelo: str,
        textos: Sequence[str],
        *,
        opciones: Mapping[str, Any] | None = None,
        keep_alive: str | int = "10m",
    ) -> list[list[float]]:
        carga: dict[str, Any] = {
            "model": modelo,
            "input": list(textos),
            "truncate": True,
            "keep_alive": keep_alive,
        }
        if opciones:
            carga["options"] = dict(opciones)
        respuesta = self._pedir("POST", "/api/embed", carga)
        return [list(map(float, v)) for v in respuesta["embeddings"]]

    def chat(
        self,
        modelo: str,
        mensajes: Sequence[Mapping[str, str]],
        *,
        opciones: Mapping[str, Any],
        think: bool = False,
        formato: Mapping[str, Any] | str | None = None,
        keep_alive: str | int = "10m",
    ) -> dict[str, Any]:
        """Chat sin streaming. Si el modelo no admite ``think``, reintenta sin él."""
        carga: dict[str, Any] = {
            "model": modelo,
            "messages": [dict(m) for m in mensajes],
            "stream": False,
            "think": think,
            "options": dict(opciones),
            "keep_alive": keep_alive,
        }
        if formato is not None:
            carga["format"] = formato
        try:
            return self._pedir("POST", "/api/chat", carga)
        except ErrorOllama as exc:
            if exc.estado == 400 and "think" in exc.cuerpo.lower():
                carga.pop("think")
                respuesta = self._pedir("POST", "/api/chat", carga)
                respuesta["_think_omitido"] = True
                return respuesta
            raise

    def descargar(self, modelo: str) -> None:
        """Equivale a ``ollama stop``: libera el modelo de la memoria."""
        self._pedir(
            "POST", "/api/generate", {"model": modelo, "keep_alive": 0}, timeout_s=60
        )

    def descargar_todos(self) -> list[str]:
        """Descarga todos los modelos cargados; devuelve sus nombres."""
        nombres = [str(m.get("name") or m.get("model")) for m in self.cargados()]
        for nombre in nombres:
            self.descargar(nombre)
        return nombres

    def esperar_vacio(
        self,
        timeout_s: float = 90.0,
        pausa_s: float = 1.0,
        dormir: Callable[[float], None] = time.sleep,
    ) -> bool:
        """Espera a que ``/api/ps`` quede vacío; ``False`` si se agota el tiempo."""
        limite = time.monotonic() + timeout_s
        while True:
            if not self.cargados():
                return True
            if time.monotonic() >= limite:
                return False
            dormir(pausa_s)
