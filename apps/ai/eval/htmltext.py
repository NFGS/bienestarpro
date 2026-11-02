"""Extractor de texto de páginas HTML de normas (solo biblioteca estándar).

Las páginas del normograma del SENA mezclan el texto de la norma con menús,
tablas ocultas de «Notas de vigencia» y anotaciones de jurisprudencia
(``<span class="i_aj">``). Para un banco de recuperación solo interesa el texto
normativo; las anotaciones se descartan porque no son parte de la norma y
contaminarían el índice con citas de sentencias.
"""

from __future__ import annotations

import html
import re
from html.parser import HTMLParser

# Etiquetas sin cierre: no abren ámbito.
_VOID = frozenset({"br", "hr", "img", "input", "meta", "link", "area", "base", "col"})
# Etiquetas que separan líneas.
_BLOCK = frozenset(
    {
        "p", "div", "br", "li", "tr", "table", "ul", "ol", "blockquote", "pre",
        "section", "article", "h1", "h2", "h3", "h4", "h5", "h6", "hr", "td", "th",
    }
)  # fmt: skip
# Etiquetas cuyo contenido nunca es texto de la norma.
_SKIP_TAGS = frozenset(
    {"script", "style", "noscript", "head", "nav", "header", "footer", "form", "svg"}
)

# Clases del normograma del SENA que no son texto normativo.
CLASES_EXCLUIDAS_NORMOGRAMA: tuple[str, ...] = (
    "caja_vja_c",  # tablas ocultas de concordancias y doctrina
    "caja_vja_v",  # tablas ocultas de notas de vigencia
    "caja_vja_encabezado",  # enlaces «Notas de Vigencia», «Concordancias»…
    "i_aj",  # anotaciones de jurisprudencia
    "ir-arriba",  # botón «Ir al inicio»
    "contenedor-opcion-menu",
    "opcion-menu",
)


class _Extractor(HTMLParser):
    def __init__(self, clases_excluidas: tuple[str, ...]) -> None:
        super().__init__(convert_charrefs=True)
        self._excluidas = frozenset(clases_excluidas)
        # Pila de (etiqueta, descartando). ``descartando`` se hereda del padre.
        self._pila: list[tuple[str, bool]] = []
        self._partes: list[str] = []

    def _descartando(self) -> bool:
        return bool(self._pila) and self._pila[-1][1]

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in _BLOCK and not self._descartando():
            self._partes.append("\n")
        if tag in _VOID:
            return
        clases = set((dict(attrs).get("class") or "").split())
        omitir = (
            self._descartando() or tag in _SKIP_TAGS or bool(clases & self._excluidas)
        )
        self._pila.append((tag, omitir))

    def handle_endtag(self, tag: str) -> None:
        # Cierra hasta la última etiqueta abierta del mismo nombre (HTML laxo).
        for i in range(len(self._pila) - 1, -1, -1):
            if self._pila[i][0] == tag:
                del self._pila[i:]
                break
        if tag in _BLOCK and not self._descartando():
            self._partes.append("\n")

    def handle_data(self, data: str) -> None:
        if not self._descartando():
            self._partes.append(data)

    def texto(self) -> str:
        return "".join(self._partes)


def html_a_texto(
    contenido: str, clases_excluidas: tuple[str, ...] = CLASES_EXCLUIDAS_NORMOGRAMA
) -> str:
    """Convierte HTML en texto plano por líneas, sin menús ni anotaciones."""
    extractor = _Extractor(clases_excluidas)
    extractor.feed(contenido)
    extractor.close()
    return limpiar_texto(extractor.texto())


def limpiar_texto(texto: str) -> str:
    """Normaliza espacios y saltos de línea sin alterar las palabras."""
    texto = html.unescape(texto).replace("\xa0", " ").replace("\r", "")
    texto = texto.replace("\f", "\n\f\n")
    lineas = []
    for linea in texto.split("\n"):
        # Conserva la marca de página (\f) como línea propia.
        if linea == "\f":
            lineas.append("\f")
            continue
        limpia = re.sub(r"[ \t]+", " ", linea).strip()
        lineas.append(limpia)
    resultado = "\n".join(lineas)
    resultado = re.sub(r"\n{3,}", "\n\n", resultado)
    return resultado.strip() + "\n"


def recortar(texto: str, inicio: str | None, fin: str | None) -> str:
    """Recorta ``texto`` entre dos expresiones regulares (inicio incluido, fin excluido)."""
    if inicio:
        m = re.search(inicio, texto, flags=re.MULTILINE)
        if m:
            texto = texto[m.start() :]
    if fin:
        m = re.search(fin, texto, flags=re.MULTILINE)
        if m:
            texto = texto[: m.start()]
    return texto.strip() + "\n"
