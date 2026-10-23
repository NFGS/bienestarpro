#!/usr/bin/env python3
"""Configura los proveedores de IA en la nube de Open Notebook (ADR-0017).

Qué hace (idempotente; se puede ejecutar varias veces):

1. NVIDIA NIM (provider `openai_compatible`, https://integrate.api.nvidia.com/v1):
   crea o actualiza la credencial y registra los modelos de chat y de embeddings.
2. OpenCode Go (credencial existente `OpenCode Go`, provider `openai`), solo con
   `--with-opencode-go`: apunta la credencial a la pasarela local
   (`infra/open-notebook/gateway/`, que añade `x-opencode-session`) y registra
   los modelos vigentes.
3. Asigna los modelos por defecto (chat, transformación, contexto largo,
   herramientas y embeddings) a modelos de la nube; ninguno es local.
4. Con `--embeddings-via-gateway` (opcional, requiere la pasarela activa), crea la
   credencial `NVIDIA NIM (embeddings)` apuntando a la ruta `/nvidia/v1` de la
   pasarela, que añade `input_type` (query/passage), y asigna
   `nvidia/nemotron-3.5-embed-1b` como embeddings por defecto. Medido: 6/6
   consultas acertadas frente a 3/6 con el modelo sin `input_type` (ADR-0017).
5. Con `--rebuild-embeddings`, reconstruye los vectores existentes con el modelo
   de embeddings por defecto (obligatorio tras cambiar de modelo: los vectores
   de modelos distintos no son comparables).

Las claves se leen de las variables de entorno `NVIDIA_API_KEY` y
`OPENCODE_GO_API_KEY` o, si no existen, del almacén de credenciales de opencode
(`~/.local/share/opencode/auth.json`). Nunca se imprimen ni se guardan en el
repositorio: viajan a la API local de Open Notebook, que las cifra en su base.

Uso:
    python3 infra/scripts/open-notebook-providers.py --dry-run
    python3 infra/scripts/open-notebook-providers.py --apply
    python3 infra/scripts/open-notebook-providers.py --apply --with-opencode-go
    python3 infra/scripts/open-notebook-providers.py --apply --embeddings-via-gateway
    python3 infra/scripts/open-notebook-providers.py --rebuild-embeddings

Requiere OPEN_NOTEBOOK_URL (por defecto http://localhost:5055) y, si la API tiene
contraseña, OPEN_NOTEBOOK_PASSWORD.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
from typing import Any

API = os.environ.get("OPEN_NOTEBOOK_URL", "http://localhost:5055").rstrip("/")
PASSWORD = os.environ.get("OPEN_NOTEBOOK_PASSWORD", "")
AUTH_STORE = os.path.expanduser(
    os.environ.get("OPENCODE_AUTH_FILE", "~/.local/share/opencode/auth.json")
)

# --- NVIDIA NIM -------------------------------------------------------------
NVIDIA_CREDENTIAL = "NVIDIA NIM"
NVIDIA_BASE_URL = "https://integrate.api.nvidia.com/v1"
NVIDIA_PROVIDER = "openai_compatible"
# Verificados el 2026-10-21 con la cuenta del proyecto. Varios modelos que
# aparecen en /v1/models responden 404 ("Function ... Not found for account"):
# no se registran. El único embedding que acepta una petición OpenAI estándar
# (sin `input_type`) es nemotron-3-embed-1b (2048 dimensiones).
NVIDIA_CHAT_MODELS = [
    "nvidia/nemotron-3-ultra-550b-a55b",  # principal: ~100k tokens de contexto, herramientas
    "openai/gpt-oss-20b",  # rápido y barato para transformaciones
    "z-ai/glm-5.3",  # alternativa (más lento)
]
NVIDIA_EMBEDDING_MODEL = "nvidia/nemotron-3-embed-1b"

# Embeddings asimétricos de NVIDIA (exigen `input_type`): solo vía la pasarela.
GATEWAY_HEALTH_URL = "http://127.0.0.1:5098/health"
NVIDIA_GATEWAY_CREDENTIAL = "NVIDIA NIM (embeddings)"
NVIDIA_GATEWAY_URL = "http://127.0.0.1:5098/nvidia/v1"
NVIDIA_GATEWAY_EMBEDDING_MODEL = "nvidia/nemotron-3.5-embed-1b"  # 2048 dims

# --- OpenCode Go ------------------------------------------------------------
OPENCODE_CREDENTIAL = "OpenCode Go"
OPENCODE_GATEWAY_URL = "http://127.0.0.1:5098/v1"
# Modelos OpenAI-compatibles de https://opencode.ai/docs/go/ (2026-10-21).
OPENCODE_CHAT_MODELS = [
    "kimi-k3",
    "kimi-k2.7-code",
    "glm-5.3",
    "glm-5.3-flash",
    "glm-5.2",
    "deepseek-v4.1-flash",
    "deepseek-v4-pro",
    "mimo-v2.6-flash",
    "mimo-v2.6-pro",
    "mimo-v2.5-pro",
    "longcat-2.0",
    "hy3",
    "step-5-preview",
    # Gratuitos y temporales: siguen respondiendo aunque se agote el cupo mensual.
    "minimax-m3.1-flash-free",
    "longcat-2.5-preview-free",
    "beam-free",
]

DEFAULTS_BY_NAME = {
    "default_chat_model": ("nvidia/nemotron-3-ultra-550b-a55b", "language", NVIDIA_PROVIDER),
    "default_transformation_model": ("openai/gpt-oss-20b", "language", NVIDIA_PROVIDER),
    "large_context_model": ("nvidia/nemotron-3-ultra-550b-a55b", "language", NVIDIA_PROVIDER),
    "default_tools_model": ("nvidia/nemotron-3-ultra-550b-a55b", "language", NVIDIA_PROVIDER),
    "default_embedding_model": (NVIDIA_EMBEDDING_MODEL, "embedding", NVIDIA_PROVIDER),
}


def say(message: str) -> None:
    print(message, flush=True)


def call(method: str, path: str, body: Any = None, timeout: float = 120) -> Any:
    headers = {"Accept": "application/json"}
    if PASSWORD:
        headers["Authorization"] = "Bearer " + PASSWORD
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    request = urllib.request.Request(API + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            raw = response.read().decode("utf-8", "replace")
            return json.loads(raw) if raw.strip() else None
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", "replace")[:300]
        raise SystemExit(f"ERROR {method} {path} -> HTTP {exc.code}: {detail}") from None
    except urllib.error.URLError as exc:
        raise SystemExit(f"ERROR no se pudo contactar {API}: {exc.reason}") from None


def secret(env_name: str, store_key: str) -> str:
    value = os.environ.get(env_name)
    if value:
        return value
    try:
        with open(AUTH_STORE, encoding="utf-8") as handle:
            entry = json.load(handle)[store_key]
        return entry.get("key") or entry.get("access") or ""
    except (OSError, KeyError, ValueError):
        return ""


def find_credential(name: str) -> dict | None:
    return next((c for c in call("GET", "/api/credentials") if c["name"] == name), None)


def ensure_credential(name: str, provider: str, base_url: str, api_key: str,
                      modalities: list[str], dry_run: bool) -> str | None:
    existing = find_credential(name)
    if existing:
        say(f"  credencial '{name}' existe ({existing['id']}) -> se actualiza URL y clave")
        if dry_run:
            return existing["id"]
        body: dict[str, Any] = {"base_url": base_url, "modalities": modalities}
        if api_key:
            body["api_key"] = api_key
        call("PUT", f"/api/credentials/{existing['id']}", body)
        return existing["id"]
    say(f"  credencial '{name}' no existe -> se crea")
    if dry_run:
        return None
    created = call("POST", "/api/credentials", {
        "name": name, "provider": provider, "modalities": modalities,
        "api_key": api_key or None, "base_url": base_url,
    })
    return created["id"]


def register(credential_id: str | None, provider: str, names: list[str],
             model_type: str, dry_run: bool) -> None:
    say(f"  modelos {model_type}: {', '.join(names)}")
    if dry_run or not credential_id:
        return
    result = call("POST", f"/api/credentials/{credential_id}/register-models", {
        "models": [{"name": n, "provider": provider, "model_type": model_type} for n in names]
    })
    say(f"    -> creados: {result.get('created')} · ya existían: {result.get('existing')}")


def model_id(name: str, model_type: str, provider: str) -> str | None:
    for model in call("GET", "/api/models"):
        if (model["name"].lower() == name.lower() and model["type"] == model_type
                and model["provider"].lower() == provider.lower()):
            return model["id"]
    return None


def apply_defaults(dry_run: bool) -> None:
    payload: dict[str, str] = {}
    for field, (name, model_type, provider) in DEFAULTS_BY_NAME.items():
        found = model_id(name, model_type, provider)
        say(f"  {field:<30} -> {name} ({found or 'NO ENCONTRADO'})")
        if found:
            payload[field] = found
    if dry_run:
        return
    if len(payload) != len(DEFAULTS_BY_NAME):
        raise SystemExit("ERROR faltan modelos por registrar; no se cambian los valores por defecto")
    call("PUT", "/api/models/defaults", payload)
    say("  valores por defecto actualizados")


def require_gateway() -> None:
    """Aborta si la pasarela no responde (evita apuntar valores por defecto a una URL muerta)."""
    try:
        with urllib.request.urlopen(GATEWAY_HEALTH_URL, timeout=3) as response:
            if response.status == 200:
                return
    except (urllib.error.URLError, OSError):
        pass
    raise SystemExit(
        f"ERROR la pasarela no responde en {GATEWAY_HEALTH_URL}. Actívela primero "
        "(ver infra/open-notebook/docker-compose.gateway.yml) o ejecute el script sin esta opción."
    )


def rebuild_embeddings() -> None:
    say("Reconstruyendo embeddings existentes con el modelo por defecto...")
    started = call("POST", "/api/embeddings/rebuild", {
        "mode": "existing", "include_sources": True, "include_notes": True, "include_insights": True,
    })
    command_id = started.get("command_id") if isinstance(started, dict) else None
    say(f"  comando: {command_id} · total estimado: {started.get('total_items')}")
    if not command_id:
        return
    last = ""
    while True:
        status = call("GET", f"/api/embeddings/rebuild/{command_id}/status")
        line = json.dumps({k: status.get(k) for k in ("status", "progress", "stats", "error_message")
                           if k in status}, ensure_ascii=False)
        if line != last:
            say("  " + line)
            last = line
        if status.get("status") in ("completed", "failed", "error", "cancelled"):
            break
        time.sleep(15)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true", help="muestra lo que haría, sin cambiar nada (por defecto)")
    mode.add_argument("--apply", action="store_true", help="aplica los cambios")
    parser.add_argument("--with-opencode-go", action="store_true",
                        help="también apunta OpenCode Go a la pasarela local y registra sus modelos")
    parser.add_argument("--embeddings-via-gateway", action="store_true",
                        help="usa nemotron-3.5-embed-1b con input_type vía la pasarela (mejor recuperación)")
    parser.add_argument("--rebuild-embeddings", action="store_true",
                        help="reconstruye los vectores existentes (tras cambiar el modelo de embeddings)")
    args = parser.parse_args()

    # `--rebuild-embeddings` es una acción explícita: sola, solo reconstruye los
    # vectores (no toca credenciales ni valores por defecto).
    if args.rebuild_embeddings and not args.apply and not args.dry_run:
        say(f"Open Notebook: {API} · modo: SOLO RECONSTRUIR EMBEDDINGS")
        rebuild_embeddings()
        say("\nListo.")
        return

    dry_run = not args.apply
    say(f"Open Notebook: {API} · modo: {'SIMULACIÓN (usa --apply para aplicar)' if dry_run else 'APLICAR'}")
    if not dry_run and (args.with_opencode_go or args.embeddings_via_gateway):
        require_gateway()  # antes de tocar nada: nunca dejar una configuración a medias

    nvidia_key = secret("NVIDIA_API_KEY", "nvidia")
    say(f"\n[1] {NVIDIA_CREDENTIAL} · clave {'encontrada' if nvidia_key else 'NO encontrada'}")
    if not nvidia_key and not dry_run:
        raise SystemExit("ERROR defina NVIDIA_API_KEY o inicie sesión en opencode con el proveedor nvidia")
    credential_id = ensure_credential(NVIDIA_CREDENTIAL, NVIDIA_PROVIDER, NVIDIA_BASE_URL,
                                      nvidia_key, ["language", "embedding"], dry_run)
    register(credential_id, NVIDIA_PROVIDER, NVIDIA_CHAT_MODELS, "language", dry_run)
    register(credential_id, NVIDIA_PROVIDER, [NVIDIA_EMBEDDING_MODEL], "embedding", dry_run)

    if args.with_opencode_go:
        opencode_key = secret("OPENCODE_GO_API_KEY", "opencode-go")
        say(f"\n[2] {OPENCODE_CREDENTIAL} -> {OPENCODE_GATEWAY_URL} · clave "
            f"{'encontrada' if opencode_key else 'NO encontrada'}")
        existing = find_credential(OPENCODE_CREDENTIAL)
        provider = existing["provider"] if existing else "openai"
        go_id = ensure_credential(OPENCODE_CREDENTIAL, provider, OPENCODE_GATEWAY_URL,
                                  opencode_key, ["language"], dry_run)
        register(go_id, provider, OPENCODE_CHAT_MODELS, "language", dry_run)

    if args.embeddings_via_gateway:
        say(f"\n[2b] {NVIDIA_GATEWAY_CREDENTIAL} -> {NVIDIA_GATEWAY_URL}")
        gw_id = ensure_credential(NVIDIA_GATEWAY_CREDENTIAL, NVIDIA_PROVIDER, NVIDIA_GATEWAY_URL,
                                  nvidia_key, ["embedding"], dry_run)
        register(gw_id, NVIDIA_PROVIDER, [NVIDIA_GATEWAY_EMBEDDING_MODEL], "embedding", dry_run)
        DEFAULTS_BY_NAME["default_embedding_model"] = (
            NVIDIA_GATEWAY_EMBEDDING_MODEL, "embedding", NVIDIA_PROVIDER)

    say("\n[3] Modelos por defecto (todos en la nube; ninguno local)")
    apply_defaults(dry_run)

    if args.rebuild_embeddings:
        if dry_run:
            say("\n[4] (simulación) se reconstruirían los embeddings existentes")
        else:
            say("")
            rebuild_embeddings()

    say("\nListo." if not dry_run else "\nSimulación terminada: no se cambió nada.")


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(130)
