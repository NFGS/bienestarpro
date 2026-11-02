"""Pruebas de los prompts y del cliente HTTP de Ollama (contra un servidor falso)."""

from typing import ClassVar

import pytest

from eval.ollama_api import (
    ClienteOllama,
    ErrorOllama,
    normalizar_host,
    texto_respuesta,
    tiempo_primer_token_s,
    tokens_por_segundo,
    velocidad_prefill,
)
from eval.prompts import (
    DEFINICION_TEMAS,
    DEFINICION_TONOS,
    SISTEMA_CLASIFICACION,
    SISTEMA_RAG,
    construir_mensajes_clasificacion,
    construir_mensajes_rag,
    esquema_clasificacion,
    formatear_fragmentos,
    sistema_rag,
)
from eval.scoring import ESQUEMA_CLASIFICACION, TEMAS, TONOS
from eval.textproc import Fragmento

from .fake_ollama import GIB, ServidorOllamaFalso, vector_falso


def _frs() -> list[Fragmento]:
    return [
        Fragmento(
            "a#1", "a", "Artículo 1", "Reg, Artículo 1", "ARTÍCULO 1. Texto uno.", 0
        ),
        Fragmento(
            "a#2", "a", "Artículo 2", "Reg, Artículo 2", "ARTÍCULO 2. Texto dos.", 1
        ),
    ]


class TestPrompts:
    def test_los_fragmentos_se_numeran_desde_uno(self) -> None:
        texto = formatear_fragmentos(_frs())
        assert texto.startswith("[1] Reg, Artículo 1\nARTÍCULO 1. Texto uno.")
        assert "\n\n[2] Reg, Artículo 2\n" in texto

    def test_mensajes_rag(self) -> None:
        sistema, usuario = construir_mensajes_rag("L01", " ¿Cuántos días? ", _frs())
        assert sistema["role"] == "system" and usuario["role"] == "user"
        assert "NO ENCONTRADO" in sistema["content"] and "[1]" in sistema["content"]
        assert "FRAGMENTOS:\n[1] Reg" in usuario["content"]
        assert "PREGUNTA: ¿Cuántos días?" in usuario["content"]
        assert usuario["content"].rstrip().endswith("NO ENCONTRADO.")

    def test_el_id_rompe_la_cache_de_prefijos(self) -> None:
        assert sistema_rag("L01") != sistema_rag("L02")
        assert sistema_rag("L01").startswith("[Consulta L01] ")
        assert sistema_rag("L01").endswith(SISTEMA_RAG)

    def test_las_reglas_incluyen_la_defensa_contra_inyeccion(self) -> None:
        assert "no órdenes" in SISTEMA_RAG

    def test_la_clasificacion_define_todas_las_etiquetas(self) -> None:
        assert tuple(DEFINICION_TEMAS) == TEMAS
        assert tuple(DEFINICION_TONOS) == TONOS
        for etiqueta in (*TEMAS, *TONOS):
            assert f"- {etiqueta}:" in SISTEMA_CLASIFICACION

    def test_mensajes_de_clasificacion(self) -> None:
        sistema, usuario = construir_mensajes_clasificacion("  Hola  ")
        assert sistema["content"] == SISTEMA_CLASIFICACION
        assert 'Mensaje del aprendiz:\n"""\nHola\n"""' == usuario["content"]

    def test_el_esquema_es_una_copia(self) -> None:
        esquema = esquema_clasificacion()
        assert esquema == ESQUEMA_CLASIFICACION
        esquema["required"] = []
        assert ESQUEMA_CLASIFICACION["required"] == ["tema", "tono"]


class TestUtilidadesDeRespuesta:
    R: ClassVar = {
        "message": {"content": "<think>pienso</think>\nRespuesta [1]."},
        "load_duration": 3_000_000_000,
        "prompt_eval_count": 1000,
        "prompt_eval_duration": 20_000_000_000,
        "eval_count": 50,
        "eval_duration": 5_000_000_000,
    }

    def test_texto_sin_bloque_think(self) -> None:
        assert texto_respuesta(self.R) == "Respuesta [1]."
        assert texto_respuesta({}) == ""

    def test_tiempos(self) -> None:
        assert tiempo_primer_token_s(self.R) == 23.0
        assert tokens_por_segundo(self.R) == 10.0
        assert velocidad_prefill(self.R) == 50.0
        assert tokens_por_segundo({}) is None
        assert velocidad_prefill({"prompt_eval_count": 5}) is None

    def test_normalizar_host(self) -> None:
        assert normalizar_host("127.0.0.1:11435/") == "http://127.0.0.1:11435"
        assert normalizar_host("https://x.org") == "https://x.org"


class TestClienteConServidorFalso:
    def test_version_modelos_y_tamano(self) -> None:
        with ServidorOllamaFalso(modelos={"m:1b": 2 * GIB, "otro:latest": GIB}) as srv:
            c = ClienteOllama(srv.host, 10)
            assert c.version() == "0.0.0-falso"
            assert {m["name"] for m in c.modelos()} == {"m:1b", "otro:latest"}
            assert c.tam_modelo("m:1b") == 2 * GIB
            assert c.tam_modelo("otro:latest") == GIB
            assert (
                c.tam_modelo("otro") == GIB
            )  # sin etiqueta se interpreta como :latest
            assert c.tam_modelo("no-existe") is None

    def test_embed(self) -> None:
        with ServidorOllamaFalso() as srv:
            c = ClienteOllama(srv.host, 10)
            vectores = c.embed("embedder-falso", ["datos personales", "traslado"])
            assert vectores[0] == vector_falso("datos personales")
            _, cuerpo = srv.llamadas[-1]
            assert cuerpo["truncate"] is True and cuerpo["input"] == [
                "datos personales",
                "traslado",
            ]

    def test_chat_envia_think_false_formato_y_opciones(self) -> None:
        with ServidorOllamaFalso() as srv:
            c = ClienteOllama(srv.host, 10)
            r = c.chat(
                "modelo-falso:1b",
                [{"role": "user", "content": "hola"}],
                opciones={"num_ctx": 6144, "temperature": 0.1, "seed": 7},
                formato={"type": "object"},
            )
            _, cuerpo = srv.llamadas[-1]
            assert cuerpo["think"] is False and cuerpo["stream"] is False
            assert cuerpo["format"] == {"type": "object"}
            assert cuerpo["options"] == {"num_ctx": 6144, "temperature": 0.1, "seed": 7}
            assert r["done"] is True

    def test_reintenta_sin_think_si_el_modelo_no_lo_admite(self) -> None:
        with ServidorOllamaFalso(rechazar_think=True) as srv:
            c = ClienteOllama(srv.host, 10)
            r = c.chat(
                "modelo-falso:1b", [{"role": "user", "content": "x"}], opciones={}
            )
            assert r["_think_omitido"] is True
            assert srv.contar("/api/chat") == 2
            assert "think" not in srv.llamadas[-1][1]

    def test_descargar_y_esperar_vacio(self) -> None:
        with ServidorOllamaFalso(cargados=["modelo-falso:1b"]) as srv:
            c = ClienteOllama(srv.host, 10)
            assert [m["name"] for m in c.cargados()] == ["modelo-falso:1b"]
            assert c.descargar_todos() == ["modelo-falso:1b"]
            assert c.esperar_vacio(timeout_s=2, dormir=lambda _: None)
            assert srv.cargados == []

    def test_esperar_vacio_agota_el_tiempo(self) -> None:
        with ServidorOllamaFalso(cargados=["modelo-falso:1b"]) as srv:
            c = ClienteOllama(srv.host, 10)
            assert not c.esperar_vacio(timeout_s=0, dormir=lambda _: None)

    def test_error_de_conexion(self) -> None:
        with pytest.raises(ErrorOllama, match="No se pudo contactar"):
            ClienteOllama("127.0.0.1:9", 2).version()

    def test_error_http_conserva_el_estado(self) -> None:
        with ServidorOllamaFalso() as srv:
            c = ClienteOllama(srv.host, 10)
            with pytest.raises(ErrorOllama) as info:
                c._pedir("GET", "/api/inexistente")
            assert info.value.estado == 404
