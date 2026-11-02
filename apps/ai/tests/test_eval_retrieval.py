"""Pruebas de la recuperación híbrida: BM25, coseno, RRF, índice y caché de embeddings."""

import math
from pathlib import Path
from typing import ClassVar

import pytest

from eval.indice import (
    CacheEmbeddings,
    IndiceHibrido,
    huella_texto,
    prefijo_consulta,
)
from eval.retrieval import (
    IndiceBM25,
    fusion_rrf,
    mejores_densos,
    norma,
    similitud_coseno,
)
from eval.textproc import Fragmento


class TestBM25:
    DOCS: ClassVar = [
        ["datos", "personales", "tratamiento"],
        ["aprendiz", "deserción", "inasistencia"],
        ["datos", "sensibles", "salud"],
        ["traslado", "aprendiz"],
    ]

    def test_el_termino_raro_pesa_mas_que_el_comun(self) -> None:
        indice = IndiceBM25(self.DOCS)
        assert indice.idf("salud") > indice.idf("datos")

    def test_idf_nunca_es_negativo(self) -> None:
        docs = [["a"], ["a"], ["a"]]
        assert IndiceBM25(docs).idf("a") > 0

    def test_ordena_por_relevancia(self) -> None:
        indice = IndiceBM25(self.DOCS)
        mejores = indice.mejores(["datos", "salud"], 3)
        assert [i for i, _ in mejores] == [2, 0]  # el 2 trae ambos términos

    def test_excluye_documentos_sin_coincidencia(self) -> None:
        assert IndiceBM25(self.DOCS).mejores(["inexistente"], 5) == []

    def test_desempate_por_indice(self) -> None:
        indice = IndiceBM25([["x", "y"], ["x", "y"], ["z"]])
        assert [i for i, _ in indice.mejores(["x"], 5)] == [0, 1]

    def test_un_termino_repetido_en_la_consulta_cuenta_una_vez(self) -> None:
        indice = IndiceBM25(self.DOCS)
        assert indice.puntuar(["salud", "salud"]) == indice.puntuar(["salud"])

    def test_normaliza_por_longitud(self) -> None:
        indice = IndiceBM25([["clave"], ["clave"] + ["relleno"] * 30])
        corto, largo = indice.puntuar(["clave"])
        assert corto > largo

    def test_indice_vacio(self) -> None:
        assert IndiceBM25([]).puntuar(["a"]) == []


class TestCoseno:
    def test_identico_ortogonal_y_opuesto(self) -> None:
        assert similitud_coseno([1, 2], [2, 4]) == pytest.approx(1.0)
        assert similitud_coseno([1, 0], [0, 1]) == pytest.approx(0.0)
        assert similitud_coseno([1, 0], [-1, 0]) == pytest.approx(-1.0)

    def test_vector_nulo(self) -> None:
        assert similitud_coseno([0, 0], [1, 1]) == 0.0

    def test_dimensiones_distintas(self) -> None:
        with pytest.raises(ValueError, match="dimensiones"):
            similitud_coseno([1], [1, 2])

    def test_norma(self) -> None:
        assert norma([3, 4]) == pytest.approx(5.0)

    def test_mejores_densos(self) -> None:
        matriz = [[1, 0], [0, 1], [1, 1], [0, 0]]
        mejores = mejores_densos([1, 0.1], matriz, 2)
        assert [i for i, _ in mejores] == [0, 2]
        assert mejores_densos([0, 0], matriz, 2) == []


class TestRRF:
    def test_suma_reciprocos_de_la_posicion(self) -> None:
        # a: 1/(60+1) + 1/(60+2); b: 1/(60+2) + 1/(60+1); c: 1/(60+3)
        res = dict(fusion_rrf([[0, 1, 2], [1, 0]]))
        assert res[0] == pytest.approx(1 / 61 + 1 / 62)
        assert res[1] == pytest.approx(1 / 62 + 1 / 61)
        assert res[2] == pytest.approx(1 / 63)

    def test_lo_que_aparece_en_ambos_rankings_gana(self) -> None:
        orden = [i for i, _ in fusion_rrf([[7, 1, 2], [9, 1, 3]])]
        assert orden[0] == 1

    def test_desempate_por_mejor_posicion_y_luego_indice(self) -> None:
        # 5 y 6 empatan en puntaje (1/61 cada uno); gana el de menor índice.
        assert [i for i, _ in fusion_rrf([[6], [5]])] == [5, 6]

    def test_un_duplicado_no_suma_dos_veces(self) -> None:
        res = dict(fusion_rrf([[0, 0, 0]]))
        assert res[0] == pytest.approx(1 / 61)

    def test_tope(self) -> None:
        assert len(fusion_rrf([[0, 1, 2, 3]], tope=2)) == 2

    def test_k_negativo(self) -> None:
        with pytest.raises(ValueError, match="k debe ser"):
            fusion_rrf([[0]], k=-1)

    def test_sin_rankings(self) -> None:
        assert fusion_rrf([]) == []


def _fragmentos() -> list[Fragmento]:
    textos = [
        ("a", "Artículo 1", "datos personales tratamiento responsable titular"),
        ("a", "Artículo 2", "deserción inasistencia aprendiz comité evaluación"),
        ("a", "Artículo 3", "traslado jornada programa formación solicitud"),
    ]
    return [
        Fragmento(f"{d}#{i}", d, u, f"{d}, {u}", t, i)
        for i, (d, u, t) in enumerate(textos)
    ]


class TestIndiceHibrido:
    def test_solo_lexico_sin_vector_de_consulta(self) -> None:
        indice = IndiceHibrido(_fragmentos(), None)
        res = indice.buscar("inasistencia del aprendiz", None, k=2)
        assert res[0].indice == 1
        assert res[0].rango_lexico == 1
        assert res[0].rango_denso is None

    def test_la_fusion_recupera_lo_que_el_lexico_no_ve(self) -> None:
        frs = _fragmentos()
        vectores = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]]
        indice = IndiceHibrido(frs, vectores)
        # Sin palabras en común con ningún trozo; solo el vector apunta al tercero.
        res = indice.buscar("xyz", [0.0, 0.1, 1.0], k=3)
        assert res[0].indice == 2
        assert res[0].rango_lexico is None
        assert res[0].rango_denso == 1

    def test_un_vector_por_fragmento(self) -> None:
        with pytest.raises(ValueError, match="un vector por fragmento"):
            IndiceHibrido(_fragmentos(), [[1.0]])


def test_prefijo_de_instruccion_para_la_consulta() -> None:
    texto = prefijo_consulta("  ¿Cuántos días?  ")
    assert texto.startswith("Instruct: ")
    assert texto.endswith("\nQuery: ¿Cuántos días?")


class TestCacheEmbeddings:
    def _calcular(self, llamadas: list[list[str]]):
        def calcular(tanda: list[str]) -> list[list[float]]:
            llamadas.append(list(tanda))
            return [[float(len(t)), 1.0] for t in tanda]

        return calcular

    def test_calcula_por_lotes_y_solo_lo_que_falta(self, tmp_path: Path) -> None:
        llamadas: list[list[str]] = []
        cache = CacheEmbeddings(tmp_path, "modelo:1b")
        textos = ["uno", "dos", "tres", "cuatro", "cinco"]
        vectores = cache.obtener(textos, self._calcular(llamadas), lote=2)
        assert [len(ll) for ll in llamadas] == [2, 2, 1]
        assert vectores[0] == [3.0, 1.0]
        llamadas.clear()
        cache.obtener(textos + ["seis"], self._calcular(llamadas), lote=2)
        assert llamadas == [["seis"]]

    def test_persiste_entre_instancias(self, tmp_path: Path) -> None:
        llamadas: list[list[str]] = []
        CacheEmbeddings(tmp_path, "modelo:1b").obtener(
            ["a", "b"], self._calcular(llamadas)
        )
        otra = CacheEmbeddings(tmp_path, "modelo:1b")
        assert len(otra) == 2
        assert otra.faltantes(["a", "c"]) == ["c"]

    def test_la_huella_depende_del_modelo(self, tmp_path: Path) -> None:
        assert huella_texto("m1", "x") != huella_texto("m2", "x")
        CacheEmbeddings(tmp_path, "m1").obtener(["x"], self._calcular([]))
        assert CacheEmbeddings(tmp_path, "m2").faltantes(["x"]) == ["x"]

    def test_un_texto_repetido_se_calcula_una_vez(self, tmp_path: Path) -> None:
        llamadas: list[list[str]] = []
        CacheEmbeddings(tmp_path, "m").obtener(
            ["x", "x", "y"], self._calcular(llamadas)
        )
        assert llamadas == [["x", "y"]]

    def test_guarda_tras_cada_lote_aunque_falle_uno_posterior(
        self, tmp_path: Path
    ) -> None:
        def calcular(tanda: list[str]) -> list[list[float]]:
            if "malo" in tanda:
                raise RuntimeError("se cayó Ollama")
            return [[1.0] for _ in tanda]

        cache = CacheEmbeddings(tmp_path, "m")
        with pytest.raises(RuntimeError):
            cache.obtener(["a", "b", "malo", "c"], calcular, lote=2)
        assert len(CacheEmbeddings(tmp_path, "m")) == 2

    def test_lote_con_cantidad_incorrecta_de_vectores(self, tmp_path: Path) -> None:
        with pytest.raises(ValueError, match="devolvió 1 vectores"):
            CacheEmbeddings(tmp_path, "m").obtener(["a", "b"], lambda t: [[1.0]])

    def test_redondea_a_seis_decimales(self, tmp_path: Path) -> None:
        cache = CacheEmbeddings(tmp_path, "m")
        (vec,) = cache.obtener(["a"], lambda t: [[math.pi]])
        assert vec == [3.141593]

    def test_progreso(self, tmp_path: Path) -> None:
        avances: list[tuple[int, int]] = []
        CacheEmbeddings(tmp_path, "m").obtener(
            ["a", "b", "c"],
            lambda t: [[1.0] for _ in t],
            lote=2,
            progreso=lambda hecho, total: avances.append((hecho, total)),
        )
        assert avances == [(2, 3), (3, 3)]
