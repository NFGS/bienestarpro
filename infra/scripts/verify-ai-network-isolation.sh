#!/usr/bin/env bash
# Prueba real de aislamiento: un contenedor sin red debe conservar loopback y no tener egreso.
# Es la misma política que exige el sidecar de IA Local: Ollama en 127.0.0.1 y datos sin salir.
set -euo pipefail

IMAGE="${AI_ISOLATION_IMAGE:-python:3.13-slim}"

docker run --rm --network none "$IMAGE" python - <<'PY'
import socket

# Loopback debe seguir disponible para hablar con Ollama/sidecar en el mismo host.
server = socket.socket()
server.bind(("127.0.0.1", 0))
server.listen(1)
port = server.getsockname()[1]
client = socket.create_connection(("127.0.0.1", port), 1)
print(f"loopback-ok {port}")
client.close()
server.close()

# Cualquier destino externo debe fallar: no hay ruta ni DNS.
try:
    socket.create_connection(("1.1.1.1", 80), 1)
except OSError:
    print("egress-blocked")
else:
    raise SystemExit("egress-open: el contenedor tiene salida a Internet")
PY

echo "Aislamiento de red IA: OK (loopback conservado, egreso bloqueado)"
