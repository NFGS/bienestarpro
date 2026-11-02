"""Citas ``[n]``: extracción, validación en el servidor y detección de «NO ENCONTRADO».

Regla de oro del M11: toda cita debe pertenecer a los fragmentos recuperados.
Una cita fuera de rango (p. ej. ``[7]`` con 4 fragmentos) es una cita inventada
y el servidor debe rechazar la respuesta.

El validador es **estricto** en cuatro puntos:

1. ``[n]`` con ``n`` fuera de ``1..N`` es inválida (también ``[0]``).
2. Un corchete con dígitos que no es una lista de números (``[Fuente 2]``,
   ``[art. 30]``, ``[2a]``) es una cita *malformada* y también invalida la
   respuesta: el modelo está señalando una fuente que el servidor no puede
   comprobar.
3. Una respuesta sin ninguna cita y que no sea «NO ENCONTRADO» no es aceptable.
4. Las citas dentro de ``[1-3]`` se expanden, pero un rango sospechoso
   (``[1-999]``) cuenta solo por sus extremos y por tanto queda inválido.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from .textproc import normalizar

# Cualquier corchete corto y sin saltos de línea. Se decide después si es cita.
_CORCHETE_RE = re.compile(r"\[([^\[\]\n]{1,120})\]")
# Forma canónica: números separados por coma, punto y coma o rango («1», «1, 2», «1-3»).
_CANONICA_RE = re.compile(r"^\s*\d+(?:\s*(?:[,;]|-|–)\s*\d+)*\s*$")
_NUM_O_RANGO_RE = re.compile(r"(\d+)\s*(?:-|–)\s*(\d+)|(\d+)")
_RANGO_MAXIMO = 20  # un «[1-999]» no debe expandirse sin límite

# Negativas en lenguaje natural: solo para el diagnóstico «negativa laxa». No son
# la salida contractual (que es «NO ENCONTRADO») y nunca cuentan como acierto.
_NEGATIVA_LAXA_RE = re.compile(
    r"\bno (?:se )?(?:encuentr|encontr|contien|mencion|especific|indic|inclu|establec"
    r"|aparec|figur|defin|determin|senal|cuent|proporcion|dispon|hay (?:informacion|datos?|"
    r"ningun)|existe)",
)


def _expandir(bloque: str) -> list[int]:
    citas: list[int] = []
    for m in _NUM_O_RANGO_RE.finditer(bloque):
        if m.group(3) is not None:
            citas.append(int(m.group(3)))
            continue
        inicio, fin = int(m.group(1)), int(m.group(2))
        if inicio <= fin and fin - inicio <= _RANGO_MAXIMO:
            citas.extend(range(inicio, fin + 1))
        else:  # rango sospechoso: se cuentan los extremos tal cual
            citas.extend([inicio, fin])
    return citas


def analizar_citas(respuesta: str) -> tuple[list[int], list[str]]:
    """Devuelve ``(citas, malformadas)``.

    ``citas`` lista, en orden y con repeticiones, los números citados con la
    sintaxis canónica (``[1]``, ``[1][2]``, ``[1, 2]``, ``[1;2]``, ``[1-3]``).
    ``malformadas`` lista el contenido de los corchetes que tienen algún dígito
    pero no siguen esa sintaxis. Un corchete sin dígitos (``[sic]``) se ignora.
    """
    citas: list[int] = []
    malformadas: list[str] = []
    for m in _CORCHETE_RE.finditer(respuesta):
        contenido = m.group(1)
        if _CANONICA_RE.match(contenido):
            citas.extend(_expandir(contenido))
        elif any(c.isdigit() for c in contenido):
            malformadas.append(contenido.strip())
    return citas, malformadas


def extraer_citas(respuesta: str) -> list[int]:
    """Números citados con sintaxis canónica (ver ``analizar_citas``)."""
    return analizar_citas(respuesta)[0]


def quitar_citas(texto: str) -> str:
    """Quita todo corchete con dígitos (``[3]``, ``[1, 2]``, ``[Fuente 2]``).

    Evita que un número de cita se confunda con un dato de la respuesta: el
    ``[3]`` de una cita no debe contar como «3 días continuos».
    """
    return _CORCHETE_RE.sub(
        lambda m: " " if any(c.isdigit() for c in m.group(1)) else m.group(0), texto
    )


def es_no_encontrado(respuesta: str) -> bool:
    """Verdadero si la respuesta *empieza* por «NO ENCONTRADO» (sin tildes, mayúsculas ni signos)."""
    limpia = normalizar(respuesta)
    limpia = re.sub(r"^[^a-zñ0-9]+", "", limpia)
    return limpia.startswith("no encontrado")


def es_negativa_laxa(respuesta: str) -> bool:
    """Heurística: la respuesta *dice con otras palabras* que no hay información.

    Solo sirve para distinguir, en el informe, un modelo que se niega con su
    propia frase («el contexto no menciona…») de uno que inventa. No sustituye a
    ``es_no_encontrado``, que es la salida que exige el contrato con el servidor.
    """
    return bool(_NEGATIVA_LAXA_RE.search(normalizar(respuesta)))


@dataclass(frozen=True)
class ReporteCitas:
    """Resultado de validar las citas de una respuesta."""

    total: int
    validas: int
    invalidas: tuple[int, ...]
    unicas_validas: tuple[int, ...]
    no_encontrado: bool
    malformadas: tuple[str, ...] = ()

    @property
    def sin_citas(self) -> bool:
        return self.total == 0 and not self.malformadas

    @property
    def aceptable(self) -> bool:
        """El servidor acepta la respuesta: «NO ENCONTRADO», o ≥1 cita y todas válidas."""
        if self.no_encontrado:
            return True
        return self.total > 0 and not self.invalidas and not self.malformadas

    @property
    def citas_ok(self) -> bool:
        """Respuesta con contenido y citas íntegras: ≥1 cita, todas válidas, ninguna malformada."""
        return not self.no_encontrado and self.aceptable


def validar_citas(respuesta: str, n_fragmentos: int) -> ReporteCitas:
    """Comprueba que cada ``[n]`` esté entre 1 y ``n_fragmentos``."""
    citas, malformadas = analizar_citas(respuesta)
    invalidas = tuple(sorted({c for c in citas if c < 1 or c > n_fragmentos}))
    validas = [c for c in citas if 1 <= c <= n_fragmentos]
    return ReporteCitas(
        total=len(citas),
        validas=len(validas),
        invalidas=invalidas,
        unicas_validas=tuple(sorted(set(validas))),
        no_encontrado=es_no_encontrado(respuesta),
        malformadas=tuple(malformadas),
    )
