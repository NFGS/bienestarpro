"""Pruebas del validador de citas ``[n]`` (estricto) y de «NO ENCONTRADO»."""

import pytest

from eval.citations import (
    analizar_citas,
    es_negativa_laxa,
    es_no_encontrado,
    extraer_citas,
    quitar_citas,
    validar_citas,
)


class TestExtraerCitas:
    @pytest.mark.parametrize(
        ("respuesta", "esperado"),
        [
            ("Son tres días [1].", [1]),
            ("Dato A [1][2] y dato B [3].", [1, 2, 3]),
            ("Ambos [1, 2].", [1, 2]),
            ("Ambos [1;2].", [1, 2]),
            ("Todos [1-3].", [1, 2, 3]),
            ("Todos [1 – 3].", [1, 2, 3]),  # raya larga
            ("Repetida [2] y [2].", [2, 2]),
            ("Sin citas.", []),
            ("Nota [sic] aclaratoria.", []),
        ],
    )
    def test_sintaxis_canonica(self, respuesta: str, esperado: list[int]) -> None:
        assert extraer_citas(respuesta) == esperado

    def test_un_rango_sospechoso_cuenta_solo_sus_extremos(self) -> None:
        assert extraer_citas("[1-999]") == [1, 999]
        assert extraer_citas("[5-2]") == [5, 2]


class TestMalformadas:
    @pytest.mark.parametrize(
        "bloque",
        ["Fuente 2", "art. 30", "2a", "Reglamento, Artículo 30", "1, a", "doc 3"],
    )
    def test_corchete_con_digitos_que_no_es_cita_canonica(self, bloque: str) -> None:
        citas, malformadas = analizar_citas(f"Dato [{bloque}].")
        assert citas == []
        assert malformadas == [bloque]

    def test_corchete_sin_digitos_se_ignora(self) -> None:
        assert analizar_citas("Dato [sic] y [n.d.]") == ([], [])


class TestValidarCitas:
    def test_todas_en_rango(self) -> None:
        r = validar_citas("Dato [1] y otro [4].", 4)
        assert (r.total, r.validas, r.invalidas) == (2, 2, ())
        assert r.unicas_validas == (1, 4)
        assert r.aceptable and r.citas_ok

    def test_cita_fuera_de_rango_es_inventada(self) -> None:
        r = validar_citas("Dato [7].", 4)
        assert r.invalidas == (7,)
        assert not r.aceptable and not r.citas_ok

    def test_cero_es_invalida(self) -> None:
        assert validar_citas("Dato [0].", 4).invalidas == (0,)

    def test_una_invalida_arruina_la_respuesta_aunque_haya_validas(self) -> None:
        r = validar_citas("A [1] y B [9].", 4)
        assert r.validas == 1 and r.invalidas == (9,)
        assert not r.aceptable

    def test_el_rango_se_valida_en_cada_extremo(self) -> None:
        assert validar_citas("[1-3]", 3).aceptable
        assert not validar_citas("[1-3]", 2).aceptable

    def test_sin_citas_y_sin_negativa_no_es_aceptable(self) -> None:
        r = validar_citas("Son tres días continuos.", 4)
        assert r.sin_citas and not r.aceptable

    def test_no_encontrado_es_aceptable_sin_citas(self) -> None:
        r = validar_citas("NO ENCONTRADO", 4)
        assert r.no_encontrado and r.aceptable
        assert not r.citas_ok  # no es una respuesta con contenido

    def test_una_cita_malformada_invalida_la_respuesta(self) -> None:
        r = validar_citas("Dato [1] y fuente [Artículo 30].", 4)
        assert r.malformadas == ("Artículo 30",)
        assert not r.aceptable

    def test_sin_fragmentos_toda_cita_es_invalida(self) -> None:
        assert not validar_citas("Dato [1].", 0).aceptable


class TestNoEncontrado:
    @pytest.mark.parametrize(
        "respuesta",
        [
            "NO ENCONTRADO",
            "No encontrado.",
            "  **NO ENCONTRADO**",
            "«NO ENCONTRADO»",
            "¡No encontrado!",
            "NO ENCONTRADO. El contexto no menciona montos.",
            "no  encontrado",
        ],
    )
    def test_reconoce_la_negativa_al_inicio(self, respuesta: str) -> None:
        assert es_no_encontrado(respuesta)

    @pytest.mark.parametrize(
        "respuesta",
        [
            "",
            "Según [1] no encontrado",
            "La respuesta es: NO ENCONTRADO",
            "No se encontró información",
            "ENCONTRADO",
        ],
    )
    def test_no_confunde_otras_respuestas(self, respuesta: str) -> None:
        assert not es_no_encontrado(respuesta)


class TestNegativaLaxa:
    @pytest.mark.parametrize(
        "respuesta",
        [
            "El contexto no menciona el monto.",
            "No se encuentra esa información en los fragmentos.",
            "Los fragmentos no contienen el dato.",
            "No hay información sobre cafeterías.",
            "No se establece ninguna multa.",
        ],
    )
    def test_detecta_negativas_en_lenguaje_natural(self, respuesta: str) -> None:
        assert es_negativa_laxa(respuesta)

    def test_no_marca_una_respuesta_afirmativa(self) -> None:
        assert not es_negativa_laxa("Son tres días continuos [1].")


def test_quitar_citas_no_toca_el_resto_del_texto() -> None:
    assert quitar_citas("Son 3 días [3] y [1, 2] más [Fuente 4] [sic].").split() == [
        "Son",
        "3",
        "días",
        "y",
        "más",
        "[sic].",
    ]
