"""Pruebas de la extracción de texto del corpus (HTML y PDF) sin acceso a la red."""

from pathlib import Path

import pytest

from eval.fetch_corpus import (
    FUENTES,
    _aplicar_paginas,
    decodificar_html,
    dentro_del_repo,
    descargar_fuentes,
    extraer_texto,
)
from eval.htmltext import html_a_texto, limpiar_texto, recortar

HTML = """
<html><head><title>Norma</title><style>p{color:red}</style></head><body>
<nav>Inicio | Menú</nav>
<div class="contenedor-opcion-menu">Ir al inicio</div>
<h1>LEY 1 DE 2000</h1>
<p>ARTÍCULO 1o. OBJETO. Esta ley regula&nbsp;algo.
<span class="i_aj">Jurisprudencia: sentencia C-748 de 2011.</span></p>
<table class="caja_vja_v"><tr><td>Nota de vigencia oculta</td></tr></table>
<p>ARTÍCULO 2. ÁMBITO. Se aplica a todos &amp; todas.<br>Segunda línea.</p>
<script>var x = 1;</script>
<footer>Compilación Jurídica del SENA</footer>
</body></html>
"""


class TestHtmlATexto:
    def test_conserva_la_norma_y_descarta_menus_notas_y_jurisprudencia(self) -> None:
        texto = html_a_texto(HTML)
        assert "ARTÍCULO 1o. OBJETO. Esta ley regula algo." in texto
        for ajeno in (
            "Menú",
            "Ir al inicio",
            "Jurisprudencia",
            "Nota de vigencia",
            "var x",
            "color:red",
        ):
            assert ajeno not in texto

    def test_las_etiquetas_de_bloque_separan_lineas(self) -> None:
        lineas = html_a_texto(HTML).splitlines()
        assert "LEY 1 DE 2000" in lineas
        assert "ARTÍCULO 2. ÁMBITO. Se aplica a todos & todas." in lineas
        assert "Segunda línea." in lineas  # el <br> parte la línea

    def test_html_laxo_sin_cierres(self) -> None:
        texto = html_a_texto("<p>uno<p>dos<ul><li>tres<li>cuatro</ul>")
        assert texto.split() == ["uno", "dos", "tres", "cuatro"]

    def test_una_clase_excluida_se_hereda_a_los_hijos(self) -> None:
        texto = html_a_texto(
            '<div class="i_aj"><p>oculto <b>también</b></p></div><p>visible</p>'
        )
        assert texto.strip() == "visible"


class TestLimpiarYRecortar:
    def test_colapsa_espacios_y_lineas_vacias(self) -> None:
        assert limpiar_texto("a   b\t c\n\n\n\n\nd  \n") == "a b c\n\nd\n"

    def test_conserva_el_salto_de_pagina(self) -> None:
        assert limpiar_texto("uno\n\x0cdos").split("\n").count("\x0c") == 1

    def test_recorta_entre_dos_expresiones(self) -> None:
        texto = "portada\nCAPÍTULO I.\ncontenido\nCompilación Jurídica del SENA\npie"
        assert (
            recortar(texto, r"^CAPÍTULO I\.", r"^Compilación Jurídica del SENA")
            == "CAPÍTULO I.\ncontenido\n"
        )

    def test_si_no_encuentra_el_inicio_no_recorta(self) -> None:
        assert recortar("todo el texto", r"^NO EXISTE", None) == "todo el texto\n"


class TestFetchCorpus:
    def test_decodifica_con_el_charset_declarado_o_cp1252(self) -> None:
        assert decodificar_html(
            '<meta charset="iso-8859-1">año'.encode("latin-1")
        ).endswith("año")
        assert decodificar_html("año".encode("cp1252") + b"\x92").startswith(
            "año"
        )  # no es UTF-8 válido
        assert decodificar_html("ñandú".encode()) == "ñandú"

    def test_aplicar_paginas_conserva_la_numeracion_original(self) -> None:
        texto = "\f".join(f"p{i}" for i in range(1, 7))
        assert _aplicar_paginas(texto, (2, 3)).split("\f") == [
            "",
            "p2",
            "p3",
            "",
            "",
            "",
        ]

    def test_el_destino_no_puede_estar_dentro_del_repositorio(
        self, tmp_path: Path
    ) -> None:
        raiz = Path(__file__).resolve().parents[3]
        assert dentro_del_repo(raiz / "apps" / "ai" / "corpus")
        assert not dentro_del_repo(tmp_path)
        with pytest.raises(SystemExit, match="no se versionan"):
            descargar_fuentes(raiz / "docs" / "corpus-prohibido")

    def test_extrae_una_fuente_html_con_sus_cortes(self, tmp_path: Path) -> None:
        fuente = next(f for f in FUENTES if f.id == "reglamento-aprendiz")
        html = (
            "<p>Portada</p><p>CAPÍTULO I.</p><p>ARTÍCULO 1o. DEFINICIONES.</p><p>Texto.</p>"
            "<p>Compilación Jurídica del SENA</p>"
        )
        texto = extraer_texto(fuente, html.encode(), tmp_path)
        assert texto.startswith("CAPÍTULO I.") and "Portada" not in texto
        assert "Compilación Jurídica" not in texto

    def test_las_fuentes_estan_bien_definidas(self) -> None:
        assert len({f.id for f in FUENTES}) == len(FUENTES) == 7
        assert {f.modo for f in FUENTES} == {"articulo", "documento", "pagina"}
        assert all(f.url.startswith("https://") for f in FUENTES)
        assert [f.id for f in FUENTES if f.intermedio_tls] == ["conpes-4144-2025"]
