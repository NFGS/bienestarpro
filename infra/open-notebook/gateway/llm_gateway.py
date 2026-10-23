#!/usr/bin/env python3
"""Pasarela local de Open Notebook hacia proveedores que exigen lo que Esperanto no puede enviar.

Open Notebook (Esperanto) solo permite configurar `base_url` y `api_key` en una
credencial: no admite cabeceras ni parámetros adicionales. Dos proveedores del
proyecto los necesitan, así que este proceso (solo loopback) los añade:

  /v1/...          -> OpenCode Go (https://opencode.ai/inference/go)
      Exige la cabecera `x-opencode-session` ("Request is missing
      x-opencode-session and cannot be routed efficiently") y un `User-Agent`
      propio. Se añaden:
        - `x-opencode-session`: identificador estable por conversación (hash del
          modelo y del primer mensaje del usuario; igual en todos los turnos de
          la misma conversación). Sin cuerpo JSON, un identificador por proceso.
        - `User-Agent` propio (por defecto `open-notebook-bienestarpro/1.0`).

  /nvidia/v1/...   -> NVIDIA NIM (https://integrate.api.nvidia.com/v1)
      Los modelos de embeddings de mejor calidad (`nvidia/nemotron-3.5-embed-1b`
      y `-8b`) son asimétricos y rechazan la petición sin `input_type`. En
      `/embeddings` se añade `input_type` y `truncate=END`:
        - `query`   si el lote es UN solo texto corto (<= QUERY_MAX_CHARS, 400);
          es la forma en que Open Notebook embebe una consulta de búsqueda.
        - `passage` en cualquier otro caso (fragmentos de documentos, notas).
      Una prueba de 6 consultas en español acertó 6/6 con `input_type` frente a
      3/6 sin él (ADR-0017). El resto de rutas (chat) pasa sin cambios.

  /health          -> estado local.

La clave de API NO se guarda aquí: se reenvía la cabecera `Authorization` que
manda Open Notebook (la clave vive cifrada en su credencial). No se registran
cuerpos, claves ni contenido; solo método, ruta, estado y duración. Las
conexiones salientes prueban IPv4 antes que IPv6 (el host tiene IPv6 roto).

Variables de entorno (todas opcionales):
  GATEWAY_BIND          dirección de escucha            (127.0.0.1)
  GATEWAY_PORT          puerto de escucha               (5098)
  OPENCODE_HOST         host de OpenCode Go             (opencode.ai)
  OPENCODE_OPENAI_PATH  ruta base OpenAI-compatible     (/inference/go/openai/v1)
  OPENCODE_MODELS_PATH  ruta del listado de modelos     (/inference/go/v1/models)
  NVIDIA_HOST           host de NVIDIA NIM              (integrate.api.nvidia.com)
  NVIDIA_BASE_PATH      ruta base de NVIDIA NIM         (/v1)
  QUERY_MAX_CHARS       longitud máx. de una consulta   (400)
  GATEWAY_USER_AGENT    User-Agent enviado              (open-notebook-bienestarpro/1.0)
  GATEWAY_TIMEOUT_S     tiempo máx. por petición        (600)
  GATEWAY_CONNECT_TIMEOUT_S  timeout de conexión        (8)

Aviso de uso (OpenCode Go): está pensado para OpenCode y agentes de programación
(https://opencode.ai/docs/go/). Esta pasarela cumple los requisitos técnicos
(cabecera de sesión y User-Agent propio), pero el tráfico de Open Notebook es de
investigación, no de programación: úsela con criterio y bajo su propia
responsabilidad.
"""

from __future__ import annotations

import hashlib
import http.client
import json
import os
import socket
import ssl
import sys
import time
import uuid
from dataclasses import dataclass
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

BIND = os.environ.get("GATEWAY_BIND", "127.0.0.1")
PORT = int(os.environ.get("GATEWAY_PORT", "5098"))
OPENCODE_HOST = os.environ.get("OPENCODE_HOST", "opencode.ai")
OPENCODE_OPENAI_PATH = os.environ.get(
    "OPENCODE_OPENAI_PATH", "/inference/go/openai/v1"
).rstrip("/")
OPENCODE_MODELS_PATH = os.environ.get("OPENCODE_MODELS_PATH", "/inference/go/v1/models")
NVIDIA_HOST = os.environ.get("NVIDIA_HOST", "integrate.api.nvidia.com")
NVIDIA_BASE_PATH = os.environ.get("NVIDIA_BASE_PATH", "/v1").rstrip("/")
QUERY_MAX_CHARS = int(os.environ.get("QUERY_MAX_CHARS", "400"))
USER_AGENT = os.environ.get("GATEWAY_USER_AGENT", "open-notebook-bienestarpro/1.0")
TIMEOUT_S = float(os.environ.get("GATEWAY_TIMEOUT_S", "600"))
CONNECT_TIMEOUT_S = float(os.environ.get("GATEWAY_CONNECT_TIMEOUT_S", "8"))

PROCESS_SESSION = str(uuid.uuid4())
SSL_CONTEXT = ssl.create_default_context()

# Cabeceras que no se reenvían (por salto, o que se recalculan).
SKIP_REQUEST_HEADERS = {
    "host",
    "connection",
    "keep-alive",
    "proxy-authorization",
    "te",
    "trailers",
    "transfer-encoding",
    "upgrade",
    "content-length",
    "accept-encoding",
    "user-agent",
    "x-opencode-session",
}
SKIP_RESPONSE_HEADERS = {
    "connection",
    "keep-alive",
    "transfer-encoding",
    "content-length",
    "content-encoding",
}


def connect_ipv4_first(host: str, port: int) -> socket.socket:
    """Conecta probando IPv4 antes que IPv6, con timeout corto por dirección.

    En redes con IPv6 roto (ruta anunciada pero sin salida) `socket.create_connection`
    espera el timeout completo en cada dirección AAAA antes de pasar a IPv4, y la
    petición parece colgada. `curl` lo esquiva con "happy eyeballs"; esto lo imita.
    """
    infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    infos.sort(key=lambda info: 0 if info[0] == socket.AF_INET else 1)
    last_error: Exception | None = None
    for family, socktype, proto, _canon, address in infos:
        sock = socket.socket(family, socktype, proto)
        sock.settimeout(CONNECT_TIMEOUT_S)
        try:
            sock.connect(address)
            return sock
        except OSError as exc:
            last_error = exc
            sock.close()
    raise last_error or OSError(f"sin direcciones para {host}")


class UpstreamConnection(http.client.HTTPSConnection):
    """HTTPSConnection que usa `connect_ipv4_first` en lugar de create_connection."""

    def connect(self) -> None:
        raw = connect_ipv4_first(self.host, self.port)
        raw.settimeout(self.timeout)
        self.sock = self._context.wrap_socket(raw, server_hostname=self.host)


@dataclass(frozen=True)
class Route:
    host: str
    path: str  # ruta real en el proveedor
    kind: str  # "opencode" | "nvidia"


def resolve(path: str) -> Route | None:
    """Traduce la ruta que ve Open Notebook a la del proveedor."""
    base = path.split("?", 1)[0]
    if base == "/nvidia/v1" or base.startswith("/nvidia/v1/"):
        return Route(NVIDIA_HOST, NVIDIA_BASE_PATH + path[len("/nvidia/v1") :], "nvidia")
    if base.startswith("/v1/models"):
        return Route(OPENCODE_HOST, OPENCODE_MODELS_PATH + path[len("/v1/models") :], "opencode")
    if base.startswith("/v1/"):
        return Route(OPENCODE_HOST, OPENCODE_OPENAI_PATH + path[len("/v1") :], "opencode")
    return None


def session_id(body: bytes) -> str:
    """Identificador estable por conversación (UUID derivado del contenido)."""
    try:
        data = json.loads(body)
        messages = data.get("messages") or []
        first_user = next(
            (m for m in messages if m.get("role") == "user"),
            messages[0] if messages else None,
        )
        seed = json.dumps([data.get("model"), first_user], sort_keys=True, ensure_ascii=False)
        return str(uuid.UUID(hashlib.sha256(seed.encode("utf-8")).hexdigest()[:32]))
    except Exception:
        return PROCESS_SESSION


def nvidia_embeddings_body(body: bytes) -> bytes:
    """Añade `input_type` y `truncate` a una petición de embeddings de NVIDIA NIM."""
    try:
        data = json.loads(body)
    except ValueError:
        return body
    texts = data.get("input")
    if isinstance(texts, str):
        texts = [texts]
    is_query = (
        isinstance(texts, list)
        and len(texts) == 1
        and isinstance(texts[0], str)
        and len(texts[0]) <= QUERY_MAX_CHARS
    )
    data.setdefault("input_type", "query" if is_query else "passage")
    data.setdefault("truncate", "END")
    return json.dumps(data, ensure_ascii=False).encode("utf-8")


def log(message: str) -> None:
    print(f"[llm-gateway] {message}", file=sys.stderr, flush=True)


class Handler(BaseHTTPRequestHandler):
    # HTTP/1.0: la conexión se cierra al terminar, lo que simplifica el streaming SSE.
    protocol_version = "HTTP/1.0"
    server_version = "llm-gateway/1.1"

    def log_message(self, fmt: str, *args) -> None:  # silencia el log por defecto
        return

    def _send_json(self, status: int, payload: dict) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _proxy(self) -> None:
        started = time.monotonic()
        if self.path == "/health":
            self._send_json(200, {"status": "healthy", "routes": ["opencode-go", "nvidia"]})
            return

        route = resolve(self.path)
        if route is None:
            self._send_json(404, {"error": "ruta no soportada por la pasarela"})
            return

        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length) if length else b""
        if route.kind == "nvidia" and body and route.path.split("?", 1)[0].endswith("/embeddings"):
            body = nvidia_embeddings_body(body)

        headers = {
            name: value
            for name, value in self.headers.items()
            if name.lower() not in SKIP_REQUEST_HEADERS
        }
        headers["User-Agent"] = USER_AGENT
        if route.kind == "opencode":
            headers["x-opencode-session"] = session_id(body)
        headers["Accept-Encoding"] = "identity"
        if body:
            headers["Content-Length"] = str(len(body))

        status = 502
        try:
            conn = UpstreamConnection(route.host, timeout=TIMEOUT_S, context=SSL_CONTEXT)
            conn.request(self.command, route.path, body=body or None, headers=headers)
            response = conn.getresponse()
            status = response.status
            self.send_response(status)
            for name, value in response.getheaders():
                if name.lower() not in SKIP_RESPONSE_HEADERS:
                    self.send_header(name, value)
            self.end_headers()
            while True:
                chunk = response.read1(8192) if hasattr(response, "read1") else response.read(8192)
                if not chunk:
                    break
                self.wfile.write(chunk)
                self.wfile.flush()
            conn.close()
        except (BrokenPipeError, ConnectionResetError):
            log(f"{self.command} {self.path} cliente cerró la conexión")
        except Exception as exc:  # noqa: BLE001 - se informa y se devuelve 502
            log(f"{self.command} {self.path} error upstream: {type(exc).__name__}")
            try:
                self._send_json(502, {"error": f"pasarela: {type(exc).__name__}"})
            except Exception:  # noqa: BLE001
                pass
        finally:
            elapsed_ms = (time.monotonic() - started) * 1000
            log(f"{self.command} {self.path} -> {status} ({elapsed_ms:.0f} ms)")

    do_GET = _proxy
    do_POST = _proxy


def main() -> None:
    server = ThreadingHTTPServer((BIND, PORT), Handler)
    server.daemon_threads = True
    log(f"escuchando en http://{BIND}:{PORT} -> OpenCode Go (/v1) y NVIDIA NIM (/nvidia/v1)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
