"""Pruebas de ``eval.textproc``: normalización, tokenización y troceado por unidades."""

import re

import pytest

from eval.textproc import (
    Documento,
    construir_fragmentos,
    construir_todos,
    contiene_frase,
    dividir_en_unidades,
    estimar_tokens,
    normalizar,
    tokenizar,
    trocear,
)


class TestNormalizar:
    def test_minusculas_sin_tildes_y_conserva_la_enie(self) -> None:
        assert normalizar("ARTÍCULO Señalización") == "articulo señalizacion"

    @pytest.mark.parametrize(
        ("entrada", "esperado"),
        [
            ("ARTÍCULO 1o.", "articulo 1."),
            ("Artículo 2º", "articulo 2"),
            (
                "Artículo 3ª",
                "articulo 3",
            ),  # NFKD convierte «ª» en «a»: debe quitarse antes
            ("Artículo 4°", "articulo 4"),
            (
                "2do trimestre",
                "2do trimestre",
            ),  # un ordinal seguido de letras no se toca
        ],
    )
    def test_quita_ordinales_pegados_al_numero(
        self, entrada: str, esperado: str
    ) -> None:
        assert normalizar(entrada) == esperado

    def test_espacios_simples(self) -> None:
        assert normalizar("  a \n\t b  ") == "a b"


class TestContieneFrase:
    def test_respeta_limites_de_palabra(self) -> None:
        assert contiene_frase(normalizar("quince (15) dias"), "15")
        assert not contiene_frase(normalizar("quince (15) dias"), "5")
        assert not contiene_frase(normalizar("la causa"), "uso")

    def test_frase_con_tildes_y_mayusculas(self) -> None:
        assert contiene_frase(
            normalizar("El Comité de Evaluación"), "comite de evaluacion"
        )

    def test_frase_vacia_no_coincide(self) -> None:
        assert not contiene_frase("texto", "  ")


class TestTokenizar:
    def test_quita_stopwords_y_une_singular_y_plural(self) -> None:
        assert tokenizar("el aprendiz y los aprendices") == ["aprend", "aprend"]

    def test_conserva_numeros_completos(self) -> None:
        assert "1581" in tokenizar("Ley 1581 de 2012")
        assert "2012" in tokenizar("Ley 1581 de 2012")

    def test_sin_quitar_stopwords(self) -> None:
        assert "de" in tokenizar("ley de datos", quitar_stopwords=False)

    def test_ignora_letras_sueltas(self) -> None:
        assert tokenizar("a b c datos") == ["datos"]


def test_estimar_tokens() -> None:
    assert estimar_tokens("") == 0
    assert estimar_tokens("a" * 390) == 100
    assert estimar_tokens("a") == 1


class TestDividirEnUnidades:
    LEY = (
        "LEY 1 DE 2000. Por la cual se regula algo importante para todos los ciudadanos.\n\n"
        "ARTÍCULO 1o. OBJETO. Esta ley regula el objeto de la misma.\n\n"
        "ARTÍCULO 2. ÁMBITO. Se aplica a todos los centros de formación del país.\n"
        "PARÁGRAFO. Texto del parágrafo que sigue al artículo segundo.\n\n"
        "ARTÍCULO 12. VIGENCIA. Rige desde su publicación en el diario oficial.\n"
    )

    def test_articulos_con_preambulo_y_numeros_enteros(self) -> None:
        nombres = [n for n, _ in dividir_en_unidades(self.LEY, "articulo")]
        assert nombres == ["Preámbulo", "Artículo 1", "Artículo 2", "Artículo 12"]

    def test_cada_articulo_incluye_su_parrafo(self) -> None:
        unidades = dict(dividir_en_unidades(self.LEY, "articulo"))
        assert "PARÁGRAFO" in unidades["Artículo 2"]
        assert unidades["Artículo 1"].startswith("ARTÍCULO 1o. OBJETO.")

    def test_preambulo_corto_se_descarta(self) -> None:
        texto = "LEY 1\n\nARTÍCULO 1. Algo que tiene longitud suficiente para ser una unidad."
        assert [n for n, _ in dividir_en_unidades(texto, "articulo")] == ["Artículo 1"]

    def test_sin_articulos_devuelve_un_documento(self) -> None:
        assert dividir_en_unidades("texto libre", "articulo") == [
            ("Documento", "texto libre")
        ]

    def test_modo_documento(self) -> None:
        assert dividir_en_unidades("  hola  ", "documento") == [("Documento", "hola")]
        assert dividir_en_unidades("   ", "documento") == []

    def test_paginas_conservan_su_numero_original(self) -> None:
        pagina_larga = "x" * 60
        texto = f"\f{pagina_larga}\fcorta\f{pagina_larga}"
        nombres = [n for n, _ in dividir_en_unidades(texto, "pagina")]
        assert nombres == [
            "Página 2",
            "Página 4",
        ]  # la 1 está vacía y la 3 es demasiado corta

    def test_modo_desconocido(self) -> None:
        with pytest.raises(ValueError, match="modo de unidad"):
            dividir_en_unidades("x", "capitulo")


class TestTrocear:
    PARRAFO = "Esta es una oración de prueba con varias palabras para llenar espacio. "

    def _texto(self, n: int) -> str:
        return "\n".join(f"{i}. {self.PARRAFO * 3}".strip() for i in range(n))

    def test_texto_corto_es_un_solo_trozo(self) -> None:
        assert trocear("hola mundo", 200) == ["hola mundo"]

    def test_texto_vacio(self) -> None:
        assert trocear("   ") == []

    def test_max_chars_minimo(self) -> None:
        with pytest.raises(ValueError, match="al menos 100"):
            trocear("x", 50)

    def test_ningun_trozo_supera_el_limite_con_solape(self) -> None:
        trozos = trocear(self._texto(12), max_chars=400, solape=100)
        assert len(trozos) > 3
        assert all(len(t) <= 400 + 100 + 1 for t in trozos)

    def test_sin_solape_los_trozos_no_se_repiten(self) -> None:
        texto = self._texto(12)
        trozos = trocear(texto, max_chars=400, solape=0)
        assert "\n".join(trozos) == texto

    def test_el_solape_empieza_en_limite_de_palabra(self) -> None:
        trozos = trocear(self._texto(12), max_chars=400, solape=100)
        palabras = set(re.findall(r"\S+", self._texto(12)))
        for t in trozos:
            assert set(re.findall(r"\S+", t)) <= palabras  # ninguna palabra partida

    def test_el_solape_copia_el_final_del_trozo_previo(self) -> None:
        trozos = trocear(self._texto(12), max_chars=400, solape=100)
        previo, siguiente = trozos[0], trozos[1]
        cola = " ".join(previo.split()[-4:])
        assert cola in siguiente

    def test_trozo_previo_mas_corto_que_el_solape_se_copia_completo(self) -> None:
        # Regresión: antes se descartaba la primera palabra aunque no hubiera corte.
        corto = "Hola mundo. " * 5  # 60 caracteres < solape
        largo = ("palabra " * 160).strip()
        trozos = trocear(f"{corto.strip()}\n{largo}", max_chars=300, solape=150)
        assert trozos[1].startswith(corto.strip())

    def test_no_pierde_texto(self) -> None:
        texto = self._texto(12)
        trozos = trocear(texto, max_chars=400, solape=0)
        assert re.sub(r"\s+", " ", " ".join(trozos)) == re.sub(r"\s+", " ", texto)

    def test_frase_larga_sin_puntuacion_se_parte_por_palabras(self) -> None:
        trozos = trocear("palabra " * 200, max_chars=300, solape=0)
        assert len(trozos) >= 5
        assert all(len(t) <= 300 for t in trozos)


class TestFragmentos:
    def _doc(self) -> Documento:
        texto = (
            "ARTÍCULO 1o. PRIMERO. " + "Texto del primer artículo. " * 5 + "\n"
            "ARTÍCULO 2. SEGUNDO. " + "Texto del segundo artículo, más largo. " * 40
        )
        return Documento("doc-a", "Documento A completo", "Doc A", "articulo", texto)

    def test_cada_fragmento_conserva_su_unidad(self) -> None:
        frs = construir_fragmentos(self._doc(), max_chars=300, solape=50)
        assert {f.unidad for f in frs} == {"Artículo 1", "Artículo 2"}
        assert len([f for f in frs if f.unidad == "Artículo 2"]) > 1
        assert all(f.clave_unidad == ("doc-a", f.unidad) for f in frs)

    def test_ids_unicos_y_encabezado(self) -> None:
        frs = construir_fragmentos(self._doc(), max_chars=300, solape=50)
        assert len({f.id for f in frs}) == len(frs)
        assert frs[0].encabezado == "Doc A, Artículo 1"
        assert frs[0].texto.startswith("Doc A, Artículo 1\nARTÍCULO 1o.")

    def test_documento_sin_unidades_usa_el_titulo_corto(self) -> None:
        doc = Documento(
            "c", "Circular", "Circular 1", "documento", "Texto de la circular."
        )
        (f,) = construir_fragmentos(doc)
        assert f.encabezado == "Circular 1"
        assert f.id == "c#u#0.0"

    def test_construir_todos_mantiene_el_orden(self) -> None:
        a = Documento("a", "A", "A", "documento", "uno")
        b = Documento("b", "B", "B", "documento", "dos")
        assert [f.doc for f in construir_todos([b, a])] == ["b", "a"]
