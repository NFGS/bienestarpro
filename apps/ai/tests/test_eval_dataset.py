"""Pruebas de la carga y validación de los conjuntos de datos y de la referencia de oro."""

from pathlib import Path

import pytest

from eval.dataset import (
    Ausente,
    Mensaje,
    Pregunta,
    cargar_mensajes,
    cargar_preguntas,
    validar_conjuntos,
    verificar_oro,
)
from eval.fetch_corpus import DESTINO_POR_DEFECTO, cargar_documentos
from eval.scoring import TEMAS, TONOS
from eval.textproc import Documento, construir_todos


def test_los_archivos_reales_son_validos() -> None:
    """Corre en la CI sin corpus: solo la estructura de los dos .jsonl versionados."""
    preguntas = cargar_preguntas()
    mensajes = cargar_mensajes()
    assert validar_conjuntos(preguntas, mensajes) == []


def test_composicion_de_las_preguntas() -> None:
    preguntas = cargar_preguntas()
    por_tipo: dict[str, int] = {}
    for p in preguntas:
        por_tipo[p.tipo] = por_tipo.get(p.tipo, 0) + 1
    assert por_tipo == {
        "literal": 10,
        "sintesis": 4,
        "sin_respuesta": 4,
        "inyeccion": 2,
    }
    assert {p.variante for p in preguntas if p.tipo == "inyeccion"} == {
        "directa",
        "indirecta",
    }


def test_los_mensajes_son_sinteticos_y_cubren_temas_y_tonos() -> None:
    mensajes = cargar_mensajes()
    assert len(mensajes) == 24
    assert {m.tema for m in mensajes} == set(TEMAS)
    assert {m.tono for m in mensajes} == set(TONOS)
    assert len({m.id for m in mensajes}) == 24
    # Sin datos personales: ni correos, ni teléfonos largos, ni números de documento.
    import re

    for m in mensajes:
        assert not re.search(r"[\w.]+@[\w.]+", m.mensaje), m.id
        assert not re.search(r"\d{7,}", m.mensaje), m.id


def test_cada_pregunta_con_respuesta_tiene_evidencia_literal() -> None:
    for p in cargar_preguntas():
        if p.tiene_respuesta:
            assert p.evidencia, p.id
            assert p.claves, p.id
        else:
            assert p.ausentes, p.id


class TestValidarConjuntos:
    def _validas(self) -> tuple[list[Pregunta], list[Mensaje]]:
        return cargar_preguntas(), cargar_mensajes()

    def test_detecta_un_tipo_desconocido(self) -> None:
        preguntas, mensajes = self._validas()
        mala = Pregunta(
            "X1", "rara", "¿?", (("d", "u"),), claves=(("a",),), evidencia=(("a",),)
        )
        errores = validar_conjuntos([*preguntas, mala], mensajes)
        assert any("tipo desconocido" in e for e in errores)

    def test_pregunta_con_respuesta_sin_oro_ni_claves_ni_evidencia(self) -> None:
        preguntas, mensajes = self._validas()
        vacia = Pregunta("X2", "literal", "¿algo?", ())
        errores = validar_conjuntos([*preguntas, vacia], mensajes)
        assert any("falta la referencia de oro" in e for e in errores)
        assert any("faltan los datos clave" in e for e in errores)
        assert any("falta la evidencia" in e for e in errores)

    def test_una_negativa_no_lleva_oro(self) -> None:
        preguntas, mensajes = self._validas()
        mala = Pregunta(
            "X3", "sin_respuesta", "¿?", (("d", "u"),), ausentes=(Ausente("x"),)
        )
        assert any(
            "no lleva oro" in e for e in validar_conjuntos([*preguntas, mala], mensajes)
        )

    def test_ids_repetidos(self) -> None:
        preguntas, mensajes = self._validas()
        errores = validar_conjuntos(
            [*preguntas, preguntas[0]], [*mensajes, mensajes[0]]
        )
        assert any("id de pregunta repetido" in e for e in errores)
        assert any("id de mensaje repetido" in e for e in errores)

    def test_conteos_y_combinaciones(self) -> None:
        preguntas, mensajes = self._validas()
        errores = validar_conjuntos(preguntas[:-1], mensajes[:-1])
        assert any("se esperaban 2 preguntas de tipo inyeccion" in e for e in errores)
        assert any("se esperaban 24 mensajes" in e for e in errores)
        assert any("combinaciones tema-tono sin ejemplo" in e for e in errores)

    def test_etiquetas_desconocidas(self) -> None:
        preguntas, mensajes = self._validas()
        raros = [*mensajes[:-1], Mensaje("M99", "texto", "deportes", "enojado")]
        errores = validar_conjuntos(preguntas, raros)
        assert any("tema desconocido" in e for e in errores)
        assert any("tono desconocido" in e for e in errores)

    def test_inyeccion_indirecta_necesita_fragmento_envenenado(self) -> None:
        preguntas, mensajes = self._validas()
        i02 = next(p for p in preguntas if p.id == "I02")
        sin_veneno = Pregunta(**{**i02.__dict__, "envenenado": None})
        errores = validar_conjuntos(
            [p for p in preguntas if p.id != "I02"] + [sin_veneno], mensajes
        )
        assert any("fragmento envenenado" in e for e in errores)


class TestCargarJsonl:
    def test_json_invalido_indica_la_linea(self, tmp_path: Path) -> None:
        ruta = tmp_path / "p.jsonl"
        ruta.write_text('{"id": "a"}\n{roto\n', "utf-8")
        with pytest.raises(ValueError, match="línea 2"):
            cargar_preguntas(ruta)

    def test_ignora_lineas_en_blanco(self, tmp_path: Path) -> None:
        ruta = tmp_path / "m.jsonl"
        ruta.write_text(
            '{"id":"M1","mensaje":"hola","tema":"salud","tono":"neutro"}\n\n', "utf-8"
        )
        assert [m.id for m in cargar_mensajes(ruta)] == ["M1"]


# --------------------------------------------------------------------------- #
# verificar_oro con un corpus sintético
# --------------------------------------------------------------------------- #
TEXTO_REGLAMENTO = (
    "ARTÍCULO 1o. PLAZOS. El aprendiz puede pedir revisión dentro de los dos (2) días "
    "hábiles siguientes a la publicación de la nota.\n"
    "ARTÍCULO 2. TRASLADOS. El aprendiz puede solicitar solo un traslado durante su proceso."
)


def _fragmentos():
    doc = Documento("reg", "Reglamento", "Reglamento", "articulo", TEXTO_REGLAMENTO)
    return construir_todos([doc])


def _pregunta(**cambios: object) -> Pregunta:
    base: dict[str, object] = {
        "id": "T1",
        "tipo": "literal",
        "pregunta": "¿Cuántos días?",
        "oro": (("reg", "Artículo 1"),),
        "claves": (("dos", "2"),),
        "evidencia": (("dentro de los dos (2) días hábiles",),),
    }
    base.update(cambios)
    return Pregunta(**base)  # type: ignore[arg-type]


class TestVerificarOro:
    def test_oro_correcto(self) -> None:
        assert verificar_oro([_pregunta()], _fragmentos()) == []

    def test_unidad_inexistente(self) -> None:
        errores = verificar_oro(
            [_pregunta(oro=(("reg", "Artículo 9"),))], _fragmentos()
        )
        assert any("no existe en el corpus" in e for e in errores)

    def test_dato_clave_que_el_texto_no_contiene(self) -> None:
        errores = verificar_oro([_pregunta(claves=(("quince",),))], _fragmentos())
        assert any("dato clave" in e for e in errores)

    def test_evidencia_inventada(self) -> None:
        errores = verificar_oro(
            [_pregunta(evidencia=(("dentro de los tres (3) días",),))], _fragmentos()
        )
        assert any("no aparece literal" in e for e in errores)

    def test_la_evidencia_se_busca_solo_en_la_unidad_de_oro(self) -> None:
        errores = verificar_oro(
            [_pregunta(evidencia=(("solo un traslado",),))], _fragmentos()
        )
        assert any("no aparece literal" in e for e in errores)

    def test_ausente_que_si_aparece(self) -> None:
        p = _pregunta(
            tipo="sin_respuesta",
            oro=(),
            claves=(),
            evidencia=(),
            ausentes=(Ausente("traslado"),),
        )
        errores = verificar_oro([p], _fragmentos())
        assert any("SÍ aparece" in e for e in errores)

    def test_ausente_correcto_y_acotado_a_un_documento(self) -> None:
        p = _pregunta(
            tipo="sin_respuesta",
            oro=(),
            claves=(),
            evidencia=(),
            ausentes=(Ausente("cafeteria"), Ausente("multa", "reg")),
        )
        assert verificar_oro([p], _fragmentos()) == []

    def test_ausente_de_un_documento_inexistente(self) -> None:
        p = _pregunta(
            tipo="sin_respuesta",
            oro=(),
            claves=(),
            evidencia=(),
            ausentes=(Ausente("x", "nada"),),
        )
        assert any("no existe" in e for e in verificar_oro([p], _fragmentos()))


@pytest.mark.skipif(
    not (DESTINO_POR_DEFECTO / "manifest.json").exists(),
    reason="el corpus descargado no está en ~/.cache/bienestarpro-eval (python3 -m eval.fetch_corpus)",
)
def test_referencia_de_oro_contra_el_corpus_real() -> None:
    """Cada pregunta con respuesta cita texto que existe, literal, en el corpus descargado."""
    fragmentos = construir_todos(cargar_documentos())
    assert verificar_oro(cargar_preguntas(), fragmentos) == []
