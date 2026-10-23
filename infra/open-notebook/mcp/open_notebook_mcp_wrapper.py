#!/usr/bin/env python3
"""Envoltorio de `open-notebook-mcp` 0.3.0 que corrige tres defectos del paquete.

No modifica el entorno de pipx (que ya se parchó a mano una vez y se perdió:
ver ADR-0015): importa el servidor original, ajusta lo necesario en memoria y lo
ejecuta. Se versiona aquí y se invoca con el Python del propio venv de pipx.

Defectos corregidos (diagnosticados el 2026-10-21):

1. Timeout fijo de 30 s para toda petición (`DEFAULT_TIMEOUT_S = 30.0`). La
   cadena de `ask_question`/`ask_simple` (estrategia -> búsqueda -> respuesta ->
   síntesis) tarda 30 s o más y fallaba siempre. Ahora el límite es configurable
   con `OPEN_NOTEBOOK_TIMEOUT` (segundos; 300 por defecto).
2. Mensaje de error vacío en un timeout: el paquete devolvía solo
   "API request failed: " (el `str()` de `httpx.ReadTimeout` es vacío). Ahora el
   error dice qué ruta, cuánto esperó y qué variable ajustar.
3. `ask_question` y `ask_simple` exigían tres IDs de modelo
   (`strategy_model`, `answer_model`, `final_answer_model`) y devolvían un error
   de validación a quien no los conociera. Ahora son opcionales: si faltan se usan
   los modelos por defecto de la instancia (`GET /api/models/defaults`).

Uso (opencode.jsonc, bloque `mcp.open-notebook`):

    "command": [
      "/home/fabian/.local/share/pipx/venvs/open-notebook-mcp/bin/python",
      "/home/fabian/open-notebook/open_notebook_mcp_wrapper.py"
    ],
    "environment": {
      "OPEN_NOTEBOOK_URL": "{env:OPEN_NOTEBOOK_URL}",
      "OPEN_NOTEBOOK_PASSWORD": "{env:OPEN_NOTEBOOK_PASSWORD}",
      "OPEN_NOTEBOOK_TIMEOUT": "300"
    }
"""

from __future__ import annotations

import dataclasses
import os
from typing import Any, Optional

from open_notebook_mcp import server

TIMEOUT_S = float(os.getenv("OPEN_NOTEBOOK_TIMEOUT", "300"))

# (1) Timeout configurable: el cliente httpx lee la constante en cada petición.
server.DEFAULT_TIMEOUT_S = TIMEOUT_S

_original_make_request = server.make_request


async def _make_request(
    method: str,
    endpoint: str,
    *,
    json_data: Optional[dict[str, Any]] = None,
    params: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    try:
        return await _original_make_request(
            method, endpoint, json_data=json_data, params=params
        )
    except Exception as exc:
        # (2) Error vacío del paquete original => timeout o conexión rechazada.
        if str(exc).strip() == "API request failed:":
            raise Exception(
                f"API request failed: sin respuesta de {server.get_base_url()}{endpoint} "
                f"en {TIMEOUT_S:.0f} s (timeout o conexión rechazada). "
                "Si la operación es legítimamente larga, sube OPEN_NOTEBOOK_TIMEOUT."
            ) from exc
        raise


# Las herramientas buscan `make_request` por nombre global del módulo en cada llamada.
server.make_request = _make_request


async def _resolve_models(
    strategy_model: Optional[str],
    answer_model: Optional[str],
    final_answer_model: Optional[str],
) -> tuple[str, str, str]:
    """Completa los modelos que falten con los valores por defecto de la instancia."""
    if strategy_model and answer_model and final_answer_model:
        return strategy_model, answer_model, final_answer_model
    defaults = await server.make_request("GET", "/api/models/defaults")
    chat = defaults.get("default_chat_model")
    strategy = strategy_model or defaults.get("default_tools_model") or chat
    answer = answer_model or chat
    final = final_answer_model or defaults.get("large_context_model") or chat
    if not (strategy and answer and final):
        raise Exception(
            "Open Notebook no tiene modelos por defecto configurados; "
            "pasa strategy_model, answer_model y final_answer_model explícitamente."
        )
    return strategy, answer, final


async def _ask(
    endpoint: str,
    question: str,
    strategy_model: Optional[str],
    answer_model: Optional[str],
    final_answer_model: Optional[str],
    notebook_id: Optional[str],
) -> dict[str, Any]:
    strategy, answer, final = await _resolve_models(
        strategy_model, answer_model, final_answer_model
    )
    data: dict[str, Any] = {
        "question": question,
        "strategy_model": strategy,
        "answer_model": answer,
        "final_answer_model": final,
    }
    if notebook_id is not None:
        data["notebook_id"] = notebook_id
    result = await server.make_request("POST", endpoint, json_data=data)
    return {"request_id": server.generate_request_id(), "result": result}


# (3) Se reemplazan las dos herramientas con parámetros de modelo opcionales.
server.mcp.remove_tool("ask_question")
server.mcp.remove_tool("ask_simple")


@server.mcp.tool()
async def ask_question(
    question: str,
    strategy_model: Optional[str] = None,
    answer_model: Optional[str] = None,
    final_answer_model: Optional[str] = None,
    notebook_id: Optional[str] = None,
) -> dict[str, Any]:
    """Ask a question about your content with detailed control (answer with citations).

    Args:
        question: Question to ask
        strategy_model: Optional model ID for strategy generation (default: instance tools model)
        answer_model: Optional model ID for answering (default: instance chat model)
        final_answer_model: Optional model ID for final synthesis (default: instance large-context model)
        notebook_id: Optional notebook ID to limit context

    Returns:
        Answer with sources and reasoning. May take 30-120 s.
    """
    return await _ask(
        "/api/search/ask", question, strategy_model, answer_model, final_answer_model, notebook_id
    )


@server.mcp.tool()
async def ask_simple(
    question: str,
    strategy_model: Optional[str] = None,
    answer_model: Optional[str] = None,
    final_answer_model: Optional[str] = None,
    notebook_id: Optional[str] = None,
) -> dict[str, Any]:
    """Ask a question about your content with a simplified answer (with citations).

    Args:
        question: Question to ask
        strategy_model: Optional model ID for strategy generation (default: instance tools model)
        answer_model: Optional model ID for answering (default: instance chat model)
        final_answer_model: Optional model ID for final synthesis (default: instance large-context model)
        notebook_id: Optional notebook ID to limit context

    Returns:
        Simple answer. May take 30-120 s.
    """
    return await _ask(
        "/api/search/ask/simple", question, strategy_model, answer_model, final_answer_model, notebook_id
    )


def _patch_capabilities() -> tuple:
    """Actualiza el índice de `search_capabilities` para las dos herramientas."""
    patched = []
    for capability in server.CAPABILITIES:
        if capability.name in ("ask_question", "ask_simple"):
            capability = dataclasses.replace(
                capability,
                args={
                    "question": "str",
                    "strategy_model": "str | None",
                    "answer_model": "str | None",
                    "final_answer_model": "str | None",
                    "notebook_id": "str | None",
                },
                example={"question": "¿Qué dice la guía de PI SENNOVA sobre el software?",
                         "notebook_id": "notebook:abc"},
            )
        patched.append(capability)
    return tuple(patched)


server.CAPABILITIES = _patch_capabilities()

if __name__ == "__main__":
    server.main()
