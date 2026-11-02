"""Utilidades de texto para la base documental local (sin dependencias externas)."""

from __future__ import annotations

import re
from html import unescape

_ESPACIOS = re.compile(r"[ \t]+")
_SALTOS = re.compile(r"\n{3,}")


def normalizar(texto: str) -> str:
    """Normaliza espacios sin perder los saltos de párrafo."""
    texto = texto.replace("\r\n", "\n").replace("\r", "\n")
    lineas = [_ESPACIOS.sub(" ", linea).strip() for linea in texto.split("\n")]
    return _SALTOS.sub("\n\n", "\n".join(lineas)).strip()


def quitar_html(texto: str) -> str:
    """Extrae texto legible de HTML (suficiente para manuales y páginas institucionales)."""
    texto = re.sub(r"(?is)<(script|style).*?</\1>", " ", texto)
    texto = re.sub(r"(?i)<br\s*/?>", "\n", texto)
    texto = re.sub(r"(?i)</p\s*>", "\n\n", texto)
    texto = re.sub(r"(?s)<[^>]+>", " ", texto)
    return normalizar(unescape(texto))


def _cortar(oracion: str, max_chars: int) -> list[str]:
    """Parte una oración demasiado larga por palabras."""
    partes: list[str] = []
    actual: list[str] = []
    for palabra in oracion.split():
        if actual and len(" ".join(actual + [palabra])) > max_chars:
            partes.append(" ".join(actual))
            actual = []
        actual.append(palabra)
    if actual:
        partes.append(" ".join(actual))
    return partes


def trocear(texto: str, max_chars: int = 1100, overlap: int = 150) -> list[str]:
    """Trocea por párrafos/oraciones con solape, sin cortar palabras.

    Es el mismo tamaño que usa el banco de evaluación (4 trozos ≈ 1.100 caracteres con 150 de
    solape): suficiente contexto para citar y pequeño para un modelo de 2B en CPU.
    """
    if max_chars < 200:
        raise ValueError("max_chars debe ser >= 200")
    if overlap < 0 or overlap >= max_chars:
        raise ValueError("overlap debe estar entre 0 y max_chars-1")
    limpio = normalizar(texto)
    if not limpio:
        return []
    unidades: list[str] = []
    for parrafo in limpio.split("\n\n"):
        for oracion in re.split(r"(?<=[.!?;:])\s+", parrafo):
            if len(oracion) <= max_chars:
                unidades.append(oracion.strip())
            else:
                unidades.extend(_cortar(oracion, max_chars))
    trozos: list[str] = []
    actual = ""
    for unidad in unidades:
        if not unidad:
            continue
        candidato = f"{actual}\n\n{unidad}".strip() if actual else unidad
        if len(candidato) <= max_chars:
            actual = candidato
            continue
        if actual:
            trozos.append(actual)
            cola = actual[-overlap:] if overlap else ""
            actual = f"{cola}\n\n{unidad}".strip()
        else:
            trozos.append(unidad[:max_chars])
            actual = unidad[max_chars:]
        while len(actual) > max_chars:
            trozos.append(actual[:max_chars])
            actual = actual[max_chars - overlap :] if overlap else actual[max_chars:]
    if actual.strip():
        trozos.append(actual.strip())
    return [t for t in trozos if t]


def tokens_aproximados(texto: str) -> int:
    """Estimación conservadora para métricas; no se usa para límites del modelo."""
    return max(1, len(texto) // 4)
