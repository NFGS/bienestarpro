#!/usr/bin/env bash
# Banco de pruebas de la IA Local (M11) con guarda de memoria y selector de servidor.
#
# Comando único (desde la raíz del repositorio):
#
#   bash apps/ai/eval/run-bakeoff.sh --modelos qwen3.5:4b,gemma4:e4b
#
# Opciones propias del script (el resto se pasa tal cual a `python -m eval.run_bakeoff`):
#   --servidor usuario|sistema   usuario (por defecto) = Ollama 0.40.13 aislado en 127.0.0.1:11435;
#                                sistema = Ollama del sistema en 127.0.0.1:11434 (0.24.0: no carga Qwen3.5)
#   --host HOST:PUERTO           servidor propio (sustituye a --servidor)
#   --min-libre-gib N            piso de MemAvailable para empezar (por defecto 4.2 = embedder + 3.5 GiB)
#   --solo-comprobar             muestra la lista de verificación y el comando, y termina
#   --dejar-servidor             no detener el servidor de usuario que arrancó este script
#   --ayuda                      esta ayuda
#
# Códigos de salida: 0 medido; 2 datos/configuración; 3 nada medido (p. ej. RAM insuficiente);
# 4 servidor de Ollama no disponible; 130 interrumpido.

set -euo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AI_DIR="$(cd "${AQUI}/.." && pwd)"
CACHE="${BP_EVAL_CACHE:-${HOME}/.cache/bienestarpro-eval}"
OLLAMA_BIN_USUARIO="${BP_EVAL_OLLAMA_BIN:-${HOME}/.local/opt/ollama-0.40.13/bin/ollama}"
MODELOS_USUARIO="${BP_EVAL_MODELS_DIR:-${HOME}/.local/share/ollama-bench/models}"
HOST_USUARIO="127.0.0.1:11435"
HOST_SISTEMA="127.0.0.1:11434"
MIN_LIBRE_GIB="${BP_EVAL_MIN_LIBRE_GIB:-4.2}"

SERVIDOR="usuario"
HOST=""
SOLO_COMPROBAR=0
DEJAR_SERVIDOR=0
SALIDA=""
ACCION="medir"
PASAR=()

PY="${AI_DIR}/.venv/bin/python"
[[ -x "${PY}" ]] || PY="python3"

ayuda() { sed -n '2,19p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; }

while [[ $# -gt 0 ]]; do
  case "$1" in
    --servidor) SERVIDOR="$2"; shift 2 ;;
    --host) HOST="$2"; shift 2 ;;
    --min-libre-gib) MIN_LIBRE_GIB="$2"; shift 2 ;;
    --solo-comprobar) SOLO_COMPROBAR=1; shift ;;
    --dejar-servidor) DEJAR_SERVIDOR=1; shift ;;
    --salida) SALIDA="$2"; shift 2 ;;
    --accion) ACCION="$2"; PASAR+=("$1" "$2"); shift 2 ;;
    --ayuda|-h|--help) ayuda; exit 0 ;;
    *) PASAR+=("$1"); shift ;;
  esac
done

case "${SERVIDOR}" in
  usuario) [[ -n "${HOST}" ]] || HOST="${HOST_USUARIO}"; OTRO="${HOST_SISTEMA}" ;;
  sistema) [[ -n "${HOST}" ]] || HOST="${HOST_SISTEMA}"; OTRO="${HOST_USUARIO}" ;;
  *) echo "ERROR: --servidor debe ser 'usuario' o 'sistema'." >&2; exit 2 ;;
esac

[[ -n "${SALIDA}" ]] || SALIDA="${CACHE}/resultados/$(date +%Y%m%d-%H%M%S)"

# --------------------------------------------------------------------------- #
# Utilidades
# --------------------------------------------------------------------------- #
mem_libre_gib() { awk '/MemAvailable/{printf "%.2f", $2/1048576}' /proc/meminfo; }
swap_usada_gib() { awk '/SwapTotal/{t=$2} /SwapFree/{f=$2} END{printf "%.2f", (t-f)/1048576}' /proc/meminfo; }
menor_que() { awk -v a="$1" -v b="$2" 'BEGIN{exit !(a < b)}'; }

responde() {  # responde HOST:PUERTO -> 0 si /api/version contesta
  "${PY}" - "$1" <<'PYEOF' 2>/dev/null
import sys, urllib.request
urllib.request.urlopen(f"http://{sys.argv[1]}/api/version", timeout=3).read()
PYEOF
}

INICIADO_POR_MI=0
PID_SERVIDOR=""

detener_servidor() {
  if [[ "${INICIADO_POR_MI}" == "1" && "${DEJAR_SERVIDOR}" == "0" && -n "${PID_SERVIDOR}" ]]; then
    echo "Deteniendo el servidor de usuario que arrancó este script (PID ${PID_SERVIDOR})..."
    kill "${PID_SERVIDOR}" 2>/dev/null || true
  fi
}
trap detener_servidor EXIT

# --------------------------------------------------------------------------- #
# Lista de verificación previa
# --------------------------------------------------------------------------- #
LIBRE="$(mem_libre_gib)"
echo "== Lista de verificación previa =="
echo "  Servidor elegido ........ ${SERVIDOR} (${HOST})"
echo "  Memoria disponible ...... ${LIBRE} GiB (piso para empezar: ${MIN_LIBRE_GIB} GiB)"
echo "  Swap usada .............. $(swap_usada_gib) GiB"
AC="desconocido"
for f in /sys/class/power_supply/A*/online; do
  [[ -r "${f}" ]] && { [[ "$(cat "${f}")" == "1" ]] && AC="conectado" || AC="DESCONECTADO"; }
done
echo "  Cargador ................ ${AC}"
echo "  Gobernador de CPU ....... $(cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_governor 2>/dev/null || echo '?') / EPP $(cat /sys/devices/system/cpu/cpu0/cpufreq/energy_performance_preference 2>/dev/null || echo '?')"
[[ "${AC}" == "DESCONECTADO" ]] && echo "  AVISO: conecte el cargador; con batería la CPU se limita y los tiempos salen peores." >&2
pgrep -x chrome >/dev/null 2>&1 && echo "  AVISO: Chrome está abierto (suele ocupar varios GiB); ciérrelo para liberar RAM." >&2
pgrep -f soffice.bin >/dev/null 2>&1 && echo "  AVISO: LibreOffice está abierto; ciérrelo para liberar RAM." >&2
if menor_que "$(swap_usada_gib)" 1.0; then :; else
  echo "  AVISO: hay swap en uso; cierre aplicaciones hasta que baje, o los tiempos se inflan." >&2
fi

if [[ "${ACCION}" == "medir" ]] && menor_que "${LIBRE}" "${MIN_LIBRE_GIB}"; then
  echo "" >&2
  echo "PENDIENTE: RAM insuficiente (${LIBRE} GiB libres; se necesitan al menos ${MIN_LIBRE_GIB} GiB)." >&2
  echo "Cierre Chrome y LibreOffice, deje el cargador conectado y repita este comando:" >&2
  echo "  bash apps/ai/eval/run-bakeoff.sh ${PASAR[*]:-}" >&2
  exit 3
fi

COMANDO=("${PY}" -u -m eval.run_bakeoff --host "${HOST}" --otros-hosts "${OTRO}" --salida "${SALIDA}" "${PASAR[@]}")
if [[ "${SOLO_COMPROBAR}" == "1" ]]; then
  echo ""
  echo "Comando que se ejecutaría (desde ${AI_DIR}):"
  printf '  %q' "${COMANDO[@]}"; echo
  exit 0
fi

# --------------------------------------------------------------------------- #
# Acciones que no cargan modelos
# --------------------------------------------------------------------------- #
if [[ "${ACCION}" == "verificar" ]]; then   # no necesita Ollama
  cd "${AI_DIR}"
  exec "${PY}" -u -m eval.run_bakeoff "${PASAR[@]}"
fi
if [[ "${ACCION}" == "descargar-todo" ]]; then
  responde "${HOST}" || { echo "No hay Ollama en ${HOST}: nada que descargar."; exit 0; }
  cd "${AI_DIR}"
  exec "${PY}" -u -m eval.run_bakeoff --host "${HOST}" "${PASAR[@]}"
fi

# --------------------------------------------------------------------------- #
# Servidor
# --------------------------------------------------------------------------- #
if ! responde "${HOST}"; then
  if [[ "${SERVIDOR}" == "usuario" && "${HOST}" == "${HOST_USUARIO}" ]]; then
    [[ -x "${OLLAMA_BIN_USUARIO}" ]] || { echo "ERROR: no existe ${OLLAMA_BIN_USUARIO}" >&2; exit 4; }
    mkdir -p "${CACHE}/logs"
    echo "Arrancando el servidor de usuario en ${HOST} (modelos en ${MODELOS_USUARIO})..."
    OLLAMA_HOST="${HOST}" OLLAMA_MODELS="${MODELOS_USUARIO}" OLLAMA_NO_CLOUD=1 \
      OLLAMA_NUM_PARALLEL=1 OLLAMA_MAX_LOADED_MODELS=1 OLLAMA_KEEP_ALIVE=10m OLLAMA_VULKAN=0 \
      nohup "${OLLAMA_BIN_USUARIO}" serve >"${CACHE}/logs/ollama-usuario-serve.log" 2>&1 &
    PID_SERVIDOR=$!
    INICIADO_POR_MI=1
    for _ in $(seq 1 60); do responde "${HOST}" && break || sleep 1; done
    responde "${HOST}" || { echo "ERROR: el servidor no respondió en 60 s (ver ${CACHE}/logs/ollama-usuario-serve.log)" >&2; exit 4; }
  else
    echo "ERROR: no hay un Ollama respondiendo en ${HOST}. Este script no arranca el servidor del sistema." >&2
    exit 4
  fi
fi
[[ "${SERVIDOR}" == "sistema" ]] && echo "AVISO: el Ollama del sistema (0.24.0) no carga Qwen3.5; use --modelos con modelos que ya tenga instalados." >&2

# --------------------------------------------------------------------------- #
# Ejecución
# --------------------------------------------------------------------------- #
mkdir -p "${SALIDA}"
cd "${AI_DIR}"
echo ""
echo "== Ejecutando (resultados en ${SALIDA}) =="
set +e
"${COMANDO[@]}" 2>&1 | tee -a "${SALIDA}/run.log"
CODIGO=${PIPESTATUS[0]}
set -e
exit "${CODIGO}"
