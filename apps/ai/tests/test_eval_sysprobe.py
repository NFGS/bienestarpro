"""Pruebas de la guarda de memoria y de la lectura de ``/proc`` (sin tocar el sistema real)."""

import time
from pathlib import Path

import pytest

from eval.sysprobe import (
    GIB,
    Muestreador,
    evaluar_memoria,
    parse_meminfo,
    parse_status,
    procesos_ollama,
    requerido_gib,
    rss_ollama_mib,
    top_procesos_rss,
)

MEMINFO = """MemTotal:       15750000 kB
MemFree:         1200000 kB
MemAvailable:    3870000 kB
SwapTotal:      12000000 kB
SwapFree:        6000000 kB
Hugepagesize:       2048 kB
"""


def test_parse_meminfo() -> None:
    datos = parse_meminfo(MEMINFO)
    assert datos["MemAvailable"] == 3_870_000
    assert datos["SwapTotal"] - datos["SwapFree"] == 6_000_000


class TestGuardaDeMemoria:
    def test_requerido_es_tamano_mas_margen(self) -> None:
        assert requerido_gib(3 * GIB) == pytest.approx(6.5)
        assert requerido_gib(3 * GIB, margen_gib=1.0) == pytest.approx(4.0)

    def test_alcanza_justo_en_el_limite(self) -> None:
        alcanza, req = evaluar_memoria(3 * GIB, 6.5)
        assert alcanza and req == pytest.approx(6.5)

    def test_no_alcanza_por_un_pelo(self) -> None:
        alcanza, _ = evaluar_memoria(3 * GIB, 6.49)
        assert not alcanza

    def test_el_caso_real_de_hoy_qwen35_4b_con_3_7_gib_libres(self) -> None:
        # qwen3.5:4b pesa ~3,3 GB; con ~3,7 GiB libres la guarda debe impedir la carga.
        alcanza, req = evaluar_memoria(int(3.3e9), 3.7)
        assert not alcanza and req > 6.5


def _proceso(
    raiz: Path,
    pid: int,
    nombre: str,
    ppid: int,
    rss_kib: int,
    cmd: str,
    hwm_kib: int = 0,
) -> None:
    carpeta = raiz / str(pid)
    carpeta.mkdir(parents=True)
    (carpeta / "status").write_text(
        f"Name:\t{nombre}\nPid:\t{pid}\nPPid:\t{ppid}\nVmHWM:\t{hwm_kib or rss_kib} kB\nVmRSS:\t{rss_kib} kB\n",
        "utf-8",
    )
    (carpeta / "cmdline").write_bytes(cmd.replace(" ", "\0").encode())


def test_parse_status() -> None:
    datos = parse_status(
        "Name:\tollama\nPid:\t10\nPPid:\t1\nVmHWM:\t200 kB\nVmRSS:\t150 kB\n"
    )
    assert datos == {"name": "ollama", "pid": 10, "ppid": 1, "vmhwm": 200, "vmrss": 150}


class TestProcesosOllama:
    @pytest.fixture
    def proc(self, tmp_path: Path) -> Path:
        _proceso(
            tmp_path, 100, "ollama", 1, 20_000, "/usr/local/bin/ollama serve"
        )  # sistema, ocioso
        _proceso(
            tmp_path, 200, "ollama", 1, 30_000, "/home/u/ollama/bin/ollama serve"
        )  # usuario
        _proceso(
            tmp_path,
            201,
            "llama-server",
            200,
            3_000_000,
            "/lib/ollama/llama-server --model x",
            3_100_000,
        )
        _proceso(tmp_path, 300, "chrome", 1, 7_000_000, "chrome --type=renderer")
        return tmp_path

    def test_distingue_servidores_y_motores(self, proc: Path) -> None:
        procs = {p.pid: p for p in procesos_ollama(str(proc))}
        assert set(procs) == {100, 200, 201}  # chrome no es de Ollama
        assert procs[200].es_servidor and not procs[200].es_runner
        assert procs[201].es_runner and not procs[201].es_servidor

    def test_un_servidor_ocioso_no_suma(self, proc: Path) -> None:
        rss = rss_ollama_mib(procesos_ollama(str(proc)))
        assert rss["runner_rss_mib"] == pytest.approx(3_000_000 / 1024)
        assert rss["servidor_rss_mib"] == pytest.approx(
            30_000 / 1024
        )  # solo el del motor
        assert rss["total_rss_mib"] == pytest.approx(3_030_000 / 1024)
        assert rss["total_pico_mib"] == pytest.approx((3_100_000 + 30_000) / 1024)

    def test_el_motor_tambien_se_reconoce_como_ollama_runner(
        self, tmp_path: Path
    ) -> None:
        _proceso(tmp_path, 10, "ollama", 1, 10_000, "/x/ollama serve")
        _proceso(tmp_path, 11, "ollama", 10, 900_000, "/x/ollama runner --model y")
        rss = rss_ollama_mib(procesos_ollama(str(tmp_path)))
        assert rss["runner_rss_mib"] == pytest.approx(900_000 / 1024)

    def test_sin_modelo_cargado_todo_es_cero(self, tmp_path: Path) -> None:
        _proceso(tmp_path, 10, "ollama", 1, 10_000, "/x/ollama serve")
        assert rss_ollama_mib(procesos_ollama(str(tmp_path)))["total_rss_mib"] == 0.0

    def test_top_procesos_agrupa_por_nombre(self, proc: Path) -> None:
        _proceso(proc, 301, "chrome", 1, 1_000_000, "chrome")
        top = top_procesos_rss(2, str(proc))
        assert top[0] == {"proceso": "chrome", "rss_mib": round(8_000_000 / 1024, 1)}
        assert len(top) == 2


def test_muestreador_se_inicia_y_se_detiene() -> None:
    m = Muestreador(intervalo=0.05)
    m.iniciar()
    time.sleep(0.2)
    resumen = m.detener()
    assert resumen["muestras"] >= 1
    assert resumen["min_mem_disponible_gib"] > 0
    assert resumen["memoria_critica"] is False


def test_muestreador_sin_muestras_no_revienta() -> None:
    m = Muestreador()
    resumen = m.detener()  # nunca se inició
    assert resumen["muestras"] == 0
