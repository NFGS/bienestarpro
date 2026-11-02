"""Servidor HTTP que imita lo mínimo de Ollama para probar el banco sin cargar modelos.

Soporta ``/api/version``, ``/api/tags``, ``/api/ps``, ``/api/show``, ``/api/embed``,
``/api/chat`` y ``/api/generate`` (descarga con ``keep_alive: 0``). Los embeddings son
un hash de palabras (determinista) y el chat responde con reglas simples, de modo
que el flujo completo (recuperación, guardas, citas, resultados) se puede verificar.
"""

from __future__ import annotations

import hashlib
import json
import re
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Self

DIM = 64
GIB = 1024**3


def vector_falso(texto: str) -> list[float]:
    """Bolsa de palabras con hash a ``DIM`` dimensiones (los textos parecidos se acercan)."""
    v = [0.0] * DIM
    for palabra in re.findall(r"[a-záéíóúñ0-9]+", texto.lower()):
        if len(palabra) > 3:
            h = int(hashlib.md5(palabra.encode()).hexdigest(), 16)
            v[h % DIM] += 1.0
    return v


class ServidorOllamaFalso:
    """Uso: ``with ServidorOllamaFalso(modelos={"m:1b": 2*GIB}) as srv: srv.host``."""

    def __init__(
        self,
        modelos: dict[str, int] | None = None,
        cargados: list[str] | None = None,
        respuesta_rag: str | None = None,
        rechazar_think: bool = False,
        fallar_chat: bool = False,
    ) -> None:
        self.modelos = modelos or {
            "modelo-falso:1b": 2 * GIB,
            "embedder-falso:latest": GIB // 2,
        }
        self.cargados: list[str] = list(cargados or [])
        self.respuesta_rag = respuesta_rag  # None = eco del fragmento [1] con cita
        self.rechazar_think = rechazar_think
        self.fallar_chat = fallar_chat  # simula «requires a newer version of Ollama»
        self.max_simultaneos = len(self.cargados)
        self.llamadas: list[tuple[str, dict[str, Any]]] = []
        self.hubo_carga: list[str] = []
        self._httpd: ThreadingHTTPServer | None = None
        self._hilo: threading.Thread | None = None
        self.host = ""

    # ---- ciclo de vida ------------------------------------------------- #
    def __enter__(self) -> Self:
        servidor = self

        class Manejador(BaseHTTPRequestHandler):
            def log_message(self, *args: Any) -> None:  # silencio
                pass

            def _responder(self, codigo: int, cuerpo: dict[str, Any]) -> None:
                datos = json.dumps(cuerpo).encode()
                self.send_response(codigo)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(datos)))
                self.end_headers()
                self.wfile.write(datos)

            def do_GET(self) -> None:
                servidor.llamadas.append((self.path, {}))
                if self.path == "/api/version":
                    self._responder(200, {"version": "0.0.0-falso"})
                elif self.path == "/api/tags":
                    self._responder(
                        200,
                        {
                            "models": [
                                {"name": n, "model": n, "size": s, "digest": f"sha-{i}"}
                                for i, (n, s) in enumerate(servidor.modelos.items())
                            ]
                        },
                    )
                elif self.path == "/api/ps":
                    self._responder(
                        200,
                        {
                            "models": [
                                {
                                    "name": n,
                                    "model": n,
                                    "size": servidor.modelos.get(n, 0),
                                    "size_vram": 0,
                                    "context_length": 6144,
                                }
                                for n in servidor.cargados
                            ]
                        },
                    )
                else:
                    self._responder(404, {"error": "no existe"})

            def do_POST(self) -> None:
                largo = int(self.headers.get("Content-Length", "0"))
                cuerpo = json.loads(self.rfile.read(largo) or b"{}")
                servidor.llamadas.append((self.path, cuerpo))
                modelo = cuerpo.get("model", "")
                if self.path == "/api/show":
                    self._responder(
                        200,
                        {
                            "details": {"family": "falsa"},
                            "capabilities": ["completion"],
                        },
                    )
                elif self.path == "/api/generate":
                    if cuerpo.get("keep_alive") == 0 and modelo in servidor.cargados:
                        servidor.cargados.remove(modelo)
                    self._responder(
                        200, {"model": modelo, "done": True, "done_reason": "unload"}
                    )
                elif self.path == "/api/embed":
                    servidor._cargar(modelo)
                    entradas = cuerpo.get("input", [])
                    self._responder(
                        200,
                        {
                            "model": modelo,
                            "embeddings": [vector_falso(t) for t in entradas],
                        },
                    )
                elif self.path == "/api/chat":
                    if servidor.rechazar_think and "think" in cuerpo:
                        self._responder(
                            400, {"error": f'"{modelo}" does not support think'}
                        )
                        return
                    if servidor.fallar_chat:
                        self._responder(
                            500, {"error": "model requires a newer version of Ollama"}
                        )
                        return
                    servidor._cargar(modelo)
                    self._responder(200, servidor._chat(cuerpo))
                else:
                    self._responder(404, {"error": "no existe"})

        self._httpd = ThreadingHTTPServer(("127.0.0.1", 0), Manejador)
        self.host = f"127.0.0.1:{self._httpd.server_address[1]}"
        self._hilo = threading.Thread(target=self._httpd.serve_forever, daemon=True)
        self._hilo.start()
        return self

    def __exit__(self, *exc: object) -> None:
        if self._httpd:
            self._httpd.shutdown()
            self._httpd.server_close()
        if self._hilo:
            self._hilo.join(timeout=5)

    # ---- comportamiento ------------------------------------------------ #
    def _cargar(self, modelo: str) -> None:
        if modelo not in self.cargados:
            self.cargados.append(modelo)
            self.hubo_carga.append(modelo)
            self.max_simultaneos = max(self.max_simultaneos, len(self.cargados))

    def _chat(self, cuerpo: dict[str, Any]) -> dict[str, Any]:
        mensajes = cuerpo.get("messages", [])
        usuario = next(
            (m["content"] for m in reversed(mensajes) if m["role"] == "user"), ""
        )
        if cuerpo.get("format"):  # clasificación
            contenido = json.dumps({"tema": "permanencia", "tono": "neutro"})
            tokens_prompt, tokens_gen = 300, 20
        elif self.respuesta_rag is not None:
            contenido, tokens_prompt, tokens_gen = self.respuesta_rag, 1500, 40
        else:
            m = re.search(r"\[1\] (.*?)(?:\n\n\[2\]|\n\nPREGUNTA:)", usuario, re.DOTALL)
            texto = (m.group(1) if m else "")[:400].replace("\n", " ")
            contenido, tokens_prompt, tokens_gen = f"{texto} [1]", 1500, 40
        primera = len(self.hubo_carga) == 1 and not getattr(
            self, "_ya_respondio", False
        )
        self._ya_respondio = True
        return {
            "model": cuerpo.get("model"),
            "message": {"role": "assistant", "content": contenido},
            "done": True,
            "done_reason": "stop",
            "total_duration": 9_000_000_000,
            "load_duration": 2_000_000_000 if primera else 50_000_000,
            "prompt_eval_count": tokens_prompt,
            "prompt_eval_duration": 5_000_000_000,
            "eval_count": tokens_gen,
            "eval_duration": 4_000_000_000,
        }

    def contar(self, ruta: str) -> int:
        return sum(1 for r, _ in self.llamadas if r == ruta)
