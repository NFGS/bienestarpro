"""Lectura de memoria y del proceso de Ollama desde ``/proc`` (solo Linux, sin dependencias).

Regla del banco: antes de cargar un modelo debe haber ``MemAvailable`` >= tamaño
del modelo + 3,5 GiB. El margen cubre la caché KV a ``num_ctx`` 6144, los
búferes de cómputo y el resto de la pila de la aplicación.
"""

from __future__ import annotations

import os
import platform
import threading
import time
from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import Path

GIB = 1024**3
MARGEN_GIB_POR_DEFECTO = 3.5
PISO_CRITICO_GIB = 0.8  # por debajo de esto se detiene la ejecución


def parse_meminfo(texto: str) -> dict[str, int]:
    """Convierte ``/proc/meminfo`` en ``{clave: kB}``."""
    datos: dict[str, int] = {}
    for linea in texto.splitlines():
        clave, _, resto = linea.partition(":")
        partes = resto.split()
        if partes and partes[0].isdigit():
            datos[clave.strip()] = int(partes[0])
    return datos


def mem_disponible_gib(ruta: str = "/proc/meminfo") -> float:
    """``MemAvailable`` en GiB."""
    datos = parse_meminfo(Path(ruta).read_text("utf-8"))
    return datos["MemAvailable"] / 1048576.0


def requerido_gib(
    tam_modelo_bytes: int, margen_gib: float = MARGEN_GIB_POR_DEFECTO
) -> float:
    """Memoria libre exigida para cargar un modelo."""
    return tam_modelo_bytes / GIB + margen_gib


def evaluar_memoria(
    tam_modelo_bytes: int,
    disponible_gib: float,
    margen_gib: float = MARGEN_GIB_POR_DEFECTO,
) -> tuple[bool, float]:
    """``(alcanza, requerido_gib)``."""
    req = requerido_gib(tam_modelo_bytes, margen_gib)
    return disponible_gib >= req, req


def parse_status(texto: str) -> dict[str, str | int]:
    """Extrae nombre, pid, ppid, VmRSS y VmHWM (kB) de ``/proc/<pid>/status``."""
    out: dict[str, str | int] = {}
    for linea in texto.splitlines():
        clave, _, resto = linea.partition(":")
        valor = resto.strip()
        if clave == "Name":
            out["name"] = valor
        elif clave in ("Pid", "PPid"):
            out[clave.lower()] = int(valor)
        elif clave in ("VmRSS", "VmHWM"):
            out[clave.lower()] = int(valor.split()[0])
    return out


# Nombres de proceso (``comm``) del servidor de Ollama y de su motor de inferencia.
# Según la versión, el motor es ``ollama runner`` o ``llama-server`` (llama.cpp).
NOMBRES_OLLAMA = frozenset({"ollama", "llama-server"})


@dataclass(frozen=True)
class ProcesoOllama:
    pid: int
    ppid: int
    nombre: str
    es_servidor: bool  # ``ollama serve``
    es_runner: bool  # motor de inferencia: hijo de un servidor, o ``ollama runner``
    rss_kib: int
    hwm_kib: int


def procesos_ollama(raiz: str = "/proc") -> list[ProcesoOllama]:
    """Procesos del servidor de Ollama y de su motor, de cualquier instancia.

    Solo se leen ``status`` y ``cmdline`` (nunca el entorno del proceso).
    """
    crudos: list[tuple[dict[str, str | int], str]] = []
    for entrada in os.scandir(raiz):
        if not entrada.name.isdigit():
            continue
        try:
            estado = parse_status(
                Path(entrada.path, "status").read_text("utf-8", "replace")
            )
            if estado.get("name") not in NOMBRES_OLLAMA:
                continue
            cmd = (
                Path(entrada.path, "cmdline")
                .read_bytes()
                .replace(b"\0", b" ")
                .decode("utf-8", "replace")
            )
        except (OSError, ValueError):
            continue
        crudos.append((estado, cmd))
    servidores = {
        int(e.get("pid", 0))
        for e, cmd in crudos
        if e.get("name") == "ollama" and " serve" in f" {cmd}"
    }
    resultado: list[ProcesoOllama] = []
    for estado, cmd in crudos:
        pid, ppid = int(estado.get("pid", 0)), int(estado.get("ppid", 0))
        resultado.append(
            ProcesoOllama(
                pid=pid,
                ppid=ppid,
                nombre=str(estado.get("name", "")),
                es_servidor=pid in servidores,
                es_runner=ppid in servidores or " runner" in f" {cmd}",
                rss_kib=int(estado.get("vmrss", 0)),
                hwm_kib=int(estado.get("vmhwm", 0)),
            )
        )
    return resultado


def rss_ollama_mib(procesos: list[ProcesoOllama] | None = None) -> dict[str, float]:
    """RSS actual y pico (MiB) de los motores y de sus servidores padres.

    Se cuentan solo los servidores que tienen algún motor hijo, de modo que un
    segundo servidor ocioso (p. ej. el del sistema mientras se prueba el aislado)
    no suma. Si no hay motor, todo es 0.
    """
    procs = procesos if procesos is not None else procesos_ollama()
    runners = [p for p in procs if p.es_runner and not p.es_servidor]
    padres = {r.ppid for r in runners}
    servidores = [p for p in procs if p.pid in padres and p.es_servidor]

    def mib(valores: Iterable[int]) -> float:
        return sum(valores) / 1024.0

    return {
        "runner_rss_mib": mib(r.rss_kib for r in runners),
        "runner_pico_mib": mib(r.hwm_kib for r in runners),
        "servidor_rss_mib": mib(s.rss_kib for s in servidores),
        "total_rss_mib": mib(
            [r.rss_kib for r in runners] + [s.rss_kib for s in servidores]
        ),
        "total_pico_mib": mib(
            [r.hwm_kib for r in runners] + [s.hwm_kib for s in servidores]
        ),
    }


def top_procesos_rss(n: int = 6, raiz: str = "/proc") -> list[dict[str, str | float]]:
    """Los ``n`` procesos con más RSS (nombre y MiB): documenta las condiciones de la medición.

    Solo lee ``status`` (nombre y ``VmRSS``); no lee líneas de comando ni entorno.
    """
    consumo: dict[str, float] = {}
    for entrada in os.scandir(raiz):
        if not entrada.name.isdigit():
            continue
        try:
            estado = parse_status(
                Path(entrada.path, "status").read_text("utf-8", "replace")
            )
        except (OSError, ValueError):
            continue
        nombre = str(estado.get("name", "?"))
        consumo[nombre] = (
            consumo.get(nombre, 0.0) + int(estado.get("vmrss", 0)) / 1024.0
        )
    mayores = sorted(consumo.items(), key=lambda kv: (-kv[1], kv[0]))[:n]
    return [{"proceso": nombre, "rss_mib": round(mib, 1)} for nombre, mib in mayores]


class Muestreador:
    """Hilo que mide cada ``intervalo`` s la memoria libre y el RSS de Ollama.

    Uso::

        m = Muestreador(); m.iniciar()
        ...  # peticiones al modelo
        resumen = m.detener()
    """

    def __init__(self, intervalo: float = 1.0) -> None:
        self.intervalo = intervalo
        self.min_disponible_gib = float("inf")
        self.max_rss_total_mib = 0.0
        self.pico_hwm_total_mib = 0.0
        self.muestras = 0
        self.critico = False
        self._parar = threading.Event()
        self._hilo = threading.Thread(
            target=self._bucle, daemon=True, name="muestreador-memoria"
        )

    def iniciar(self) -> None:
        self._hilo.start()

    def _bucle(self) -> None:
        while not self._parar.is_set():
            try:
                disp = mem_disponible_gib()
                rss = rss_ollama_mib()
            except (OSError, KeyError):
                self._parar.wait(self.intervalo)
                continue
            self.muestras += 1
            self.min_disponible_gib = min(self.min_disponible_gib, disp)
            self.max_rss_total_mib = max(self.max_rss_total_mib, rss["total_rss_mib"])
            self.pico_hwm_total_mib = max(
                self.pico_hwm_total_mib, rss["total_pico_mib"]
            )
            if disp < PISO_CRITICO_GIB:
                self.critico = True
            self._parar.wait(self.intervalo)

    def detener(self) -> dict[str, float | int | bool]:
        self._parar.set()
        if self._hilo.is_alive():
            self._hilo.join(timeout=5)
        return {
            "min_mem_disponible_gib": round(self.min_disponible_gib, 2)
            if self.muestras
            else float("nan"),
            "rss_ollama_max_mib": round(self.max_rss_total_mib, 1),
            "rss_ollama_pico_hwm_mib": round(self.pico_hwm_total_mib, 1),
            "muestras": self.muestras,
            "memoria_critica": self.critico,
        }


def info_equipo() -> dict[str, object]:
    """Datos del equipo para reproducir la medición."""
    cpu = "desconocido"
    try:
        for linea in Path("/proc/cpuinfo").read_text("utf-8").splitlines():
            if linea.startswith("model name"):
                cpu = linea.partition(":")[2].strip()
                break
    except OSError:
        pass
    mem: dict[str, int] = {}
    try:
        mem = parse_meminfo(Path("/proc/meminfo").read_text("utf-8"))
    except OSError:
        pass
    cpufreq = "/sys/devices/system/cpu/cpu0/cpufreq"
    ca = [_leer(str(p)) for p in Path("/sys/class/power_supply").glob("A*/online")]
    return {
        "cpu": cpu,
        "hilos_logicos": os.cpu_count(),
        "mem_total_gib": round(mem.get("MemTotal", 0) / 1048576.0, 2),
        "mem_disponible_gib": round(mem.get("MemAvailable", 0) / 1048576.0, 2),
        "swap_usada_gib": round(
            (mem.get("SwapTotal", 0) - mem.get("SwapFree", 0)) / 1048576.0, 2
        ),
        "nucleo_linux": platform.release(),
        "python": platform.python_version(),
        "gobernador_cpu": _leer(f"{cpufreq}/scaling_governor"),
        "preferencia_energia_cpu": _leer(f"{cpufreq}/energy_performance_preference"),
        "controlador_cpu": _leer(f"{cpufreq}/scaling_driver"),
        "corriente_alterna_conectada": ("1" in ca) if ca else None,
        "procesos_con_mas_memoria": top_procesos_rss(),
        "marca_tiempo_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }


def _leer(ruta: str) -> str | None:
    try:
        return Path(ruta).read_text("utf-8").strip()
    except OSError:
        return None
