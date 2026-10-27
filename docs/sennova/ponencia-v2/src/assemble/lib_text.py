"""Medición de texto con la métrica real de DM Sans / Work Sans (Pillow) y contraste WCAG.

Se usa para (a) dimensionar cuadros de texto y (b) la puerta de calidad de desbordes.
"""
from __future__ import annotations

import functools
import os
import re
from dataclasses import dataclass, field
from PIL import ImageFont

FONT_DIRS = {
    "DM Sans": os.path.expanduser("~/.local/share/fonts/dmsans/DMSans[opsz,wght].ttf"),
    "Work Sans": os.path.expanduser("~/.local/share/fonts/worksans/WorkSans-Variable.ttf"),
}
SCALE = 20  # px por pt al medir (precisión sub-píxel)


@functools.lru_cache(maxsize=None)
def _font(face: str, bold: bool, size_pt: float) -> ImageFont.FreeTypeFont:
    f = ImageFont.truetype(FONT_DIRS[face], int(round(size_pt * SCALE)))
    if face == "DM Sans":
        f.set_variation_by_axes([9, 700 if bold else 400])  # opsz 9 = el más ancho (conservador)
    else:
        f.set_variation_by_axes([700 if bold else 400])
    return f


def text_width_in(text: str, face: str, bold: bool, size_pt: float) -> float:
    return _font(face, bold, size_pt).getlength(text) / SCALE / 72.0


def line_height_in(face: str, bold: bool, size_pt: float) -> float:
    asc, desc = _font(face, bold, size_pt).getmetrics()
    return (asc + desc) / SCALE / 72.0


@dataclass
class Run:
    text: str
    size: float = 16
    bold: bool = False
    italic: bool = False
    color: str = "202A19"
    face: str = "Work Sans"


@dataclass
class Para:
    runs: list[Run]
    align: str = "l"          # l | ctr | r
    after: float = 0.0        # pt tras el párrafo
    indent_in: float = 0.0    # sangría izquierda
    hanging_in: float = 0.0   # sangría francesa (primera línea hacia la izquierda)
    line: float = 1.0         # múltiplo de interlineado


def measure_ext(paras: list[Para], width_in: float) -> tuple[float, int, float]:
    """Devuelve (alto necesario in, nº de líneas, ancho de la línea más larga in) con corte voraz por palabras."""
    total = 0.0
    nlines = 0
    maxw = 0.0
    for p in paras:
        avail = width_in - p.indent_in
        tokens: list[tuple[str, Run]] = []
        for r in p.runs:
            for part in re.findall(r"\S+\s*|\s+", r.text):
                tokens.append((part, r))
        lines = 1
        cur = 0.0
        lh = max((line_height_in(r.face, r.bold, r.size) for r in p.runs), default=0.2)
        for tok, r in tokens:
            w = text_width_in(tok.rstrip(), r.face, r.bold, r.size)
            wfull = text_width_in(tok, r.face, r.bold, r.size)
            if cur + w > avail + 1e-6 and cur > 0:
                maxw = max(maxw, cur + p.indent_in)
                lines += 1
                cur = 0.0
            cur += wfull
        maxw = max(maxw, cur + p.indent_in)
        nlines += lines
        total += lines * lh * p.line + p.after / 72.0
    return total, nlines, min(maxw, width_in)


def measure(paras: list[Para], width_in: float) -> tuple[float, int]:
    """Devuelve (alto necesario en pulgadas, nº de líneas)."""
    h, n, _ = measure_ext(paras, width_in)
    return h, n


def _lin(c: int) -> float:
    c = c / 255.0
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4


def luminance(hexcolor: str) -> float:
    h = hexcolor.lstrip("#")
    r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    return 0.2126 * _lin(r) + 0.7152 * _lin(g) + 0.0722 * _lin(b)


def contrast(fg: str, bg: str) -> float:
    a, b = luminance(fg), luminance(bg)
    hi, lo = max(a, b), min(a, b)
    return (hi + 0.05) / (lo + 0.05)
