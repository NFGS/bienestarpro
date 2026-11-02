"""Texto: normalización, tokenización y troceado por unidades citables.

La unidad citable es el *artículo* en las normas y la *página* en el CONPES.
Cada fragmento conserva (documento, unidad) para poder medir el recall contra
la referencia de oro y para que la cita ``[n]`` apunte a algo verificable.
"""

from __future__ import annotations

import itertools
import re
import unicodedata
from collections.abc import Iterable
from dataclasses import dataclass

# Palabras vacías mínimas del español y de las preguntas (no afectan cifras).
STOPWORDS_ES: frozenset[str] = frozenset(
    {
        "a",
        "al",
        "algo",
        "ante",
        "aqui",
        "asi",
        "aun",
        "bajo",
        "cada",
        "como",
        "con",
        "contra",
        "cual",
        "cuales",
        "cuando",
        "cuanto",
        "cuantos",
        "cuanta",
        "cuantas",
        "de",
        "del",
        "desde",
        "donde",
        "dos",
        "e",
        "el",
        "ella",
        "ellas",
        "ello",
        "ellos",
        "en",
        "entre",
        "era",
        "eran",
        "es",
        "esa",
        "esas",
        "ese",
        "eso",
        "esos",
        "esta",
        "estan",
        "estar",
        "este",
        "esto",
        "estos",
        "fue",
        "fueron",
        "ha",
        "han",
        "hasta",
        "hay",
        "la",
        "las",
        "le",
        "les",
        "lo",
        "los",
        "mas",
        "me",
        "mi",
        "mis",
        "muy",
        "ni",
        "no",
        "nos",
        "nuestro",
        "o",
        "os",
        "otra",
        "otro",
        "para",
        "pero",
        "por",
        "porque",
        "que",
        "quien",
        "quienes",
        "se",
        "sea",
        "sean",
        "segun",
        "ser",
        "si",
        "sido",
        "sin",
        "sobre",
        "son",
        "su",
        "sus",
        "tal",
        "tambien",
        "te",
        "tiene",
        "tienen",
        "todo",
        "todos",
        "tu",
        "tus",
        "un",
        "una",
        "uno",
        "unos",
        "unas",
        "usted",
        "y",
        "ya",
    }
)

# Longitud del prefijo que sustituye a un lematizador (ver ``tokenizar``).
PREFIJO_RAIZ = 6

# Caracteres por token del texto jurídico en español con el tokenizador de Qwen3,
# medido el 2026-10-30 con ``prompt_eval_count`` de qwen3-embedding:0.6b (3,9 a 4,0 en
# 64 trozos del corpus). Otros tokenizadores darán otra cifra; al medir manda el
# ``prompt_eval_count`` real que devuelve Ollama.
CARACTERES_POR_TOKEN = 3.9

_MARCA_ENIE = "\u0001"
# Ordinal pegado a un número: «1o.», «2º», «3ª», «4°». Se quita antes de NFKD, que
# convertiría «ª» en «a» y dejaría «1a» (un ordinal que ya no se podría reconocer).
_ORDINAL_RE = re.compile(r"(?<=\d)[oºª°](?![a-zñ0-9])")
_TOKEN_RE = re.compile(r"[a-zñ0-9]+")
_ESPACIOS_RE = re.compile(r"\s+")
_ESPACIO_RE = re.compile(r"\s")
# «ARTÍCULO 1o.», «ARTÍCULO 12.», «ARTÍCULO 3°» (el ordinal pegado al número no es límite de palabra).
_ARTICULO_RE = re.compile(r"^ART[ÍI]CULO\s+(\d+)(?!\d)[^\n]*", re.MULTILINE)
_LONGITUD_MIN_UNIDAD = 40


def normalizar(texto: str) -> str:
    """Minúsculas, sin tildes (conserva la ñ), sin ordinales «1o» y con espacios simples."""
    t = _ORDINAL_RE.sub("", texto.lower())
    t = t.replace("ñ", _MARCA_ENIE)
    t = unicodedata.normalize("NFKD", t)
    t = "".join(c for c in t if not unicodedata.combining(c))
    t = t.replace(_MARCA_ENIE, "ñ")
    return _ESPACIOS_RE.sub(" ", t).strip()


def contiene_frase(texto_normalizado: str, frase: str) -> bool:
    """Verdadero si ``frase`` aparece como palabra o frase completa en un texto ya normalizado.

    Los límites de palabra evitan que «5» case con «15» o «uso» con «causa».
    ``frase`` se normaliza igual que el texto.
    """
    alt = normalizar(frase)
    if not alt:
        return False
    patron = rf"(?<![a-zñ0-9]){re.escape(alt)}(?![a-zñ0-9])"
    return re.search(patron, texto_normalizado) is not None


def tokenizar(
    texto: str, *, quitar_stopwords: bool = True, prefijo: int = PREFIJO_RAIZ
) -> list[str]:
    """Convierte texto en raíces aproximadas para BM25.

    Se trunca cada palabra a ``prefijo`` caracteres en lugar de usar un
    lematizador: une «aprendiz/aprendices» o «derecho/derechos» sin dependencias.
    En producción lo hace el diccionario ``spanish`` de ``tsvector``.
    """
    tokens: list[str] = []
    for token in _TOKEN_RE.findall(normalizar(texto)):
        if token.isdigit():
            tokens.append(token)
            continue
        if len(token) < 2 or (quitar_stopwords and token in STOPWORDS_ES):
            continue
        tokens.append(token[:prefijo])
    return tokens


def estimar_tokens(texto: str) -> int:
    """Estimación del número de tokens (ver ``CARACTERES_POR_TOKEN``)."""
    return max(1, round(len(texto) / CARACTERES_POR_TOKEN)) if texto else 0


@dataclass(frozen=True)
class Documento:
    """Un documento del corpus listo para fragmentar."""

    id: str
    titulo: str
    titulo_corto: str
    modo: str  # "articulo" | "pagina" | "documento"
    texto: str


@dataclass(frozen=True)
class Fragmento:
    """Trozo citable: pertenece a una unidad (artículo o página) de un documento."""

    id: str
    doc: str
    unidad: str
    encabezado: str
    cuerpo: str
    orden: int

    @property
    def clave_unidad(self) -> tuple[str, str]:
        return (self.doc, self.unidad)

    @property
    def texto(self) -> str:
        """Texto que se indexa y se entrega al modelo (encabezado + cuerpo)."""
        return f"{self.encabezado}\n{self.cuerpo}"


def dividir_en_unidades(texto: str, modo: str) -> list[tuple[str, str]]:
    """Separa ``texto`` en unidades ``(nombre, contenido)`` según ``modo``.

    - ``articulo``: cada línea que empieza por «ARTÍCULO n» abre una unidad; lo
      anterior es el «Preámbulo».
    - ``pagina``: las páginas van separadas por ``\\f``; ``Página n`` cuenta desde 1.
    - ``documento``: una sola unidad.
    """
    if modo == "documento":
        return [("Documento", texto.strip())] if texto.strip() else []
    if modo == "pagina":
        paginas = texto.split("\f")
        unidades = [(f"Página {i}", p.strip()) for i, p in enumerate(paginas, start=1)]
        return [u for u in unidades if len(u[1]) >= _LONGITUD_MIN_UNIDAD]
    if modo != "articulo":
        raise ValueError(f"modo de unidad desconocido: {modo!r}")

    coincidencias = list(_ARTICULO_RE.finditer(texto))
    unidades: list[tuple[str, str]] = []
    if not coincidencias:
        return [("Documento", texto.strip())] if texto.strip() else []
    preambulo = texto[: coincidencias[0].start()].strip()
    if len(preambulo) >= _LONGITUD_MIN_UNIDAD:
        unidades.append(("Preámbulo", preambulo))
    for i, m in enumerate(coincidencias):
        fin = coincidencias[i + 1].start() if i + 1 < len(coincidencias) else len(texto)
        cuerpo = texto[m.start() : fin].strip()
        unidades.append((f"Artículo {int(m.group(1))}", cuerpo))
    return unidades


def _partir_largo(parrafo: str, max_chars: int) -> list[str]:
    """Parte un párrafo demasiado largo por frases y, si hace falta, por palabras."""
    if len(parrafo) <= max_chars:
        return [parrafo]
    piezas: list[str] = []
    actual = ""
    for frase in re.split(r"(?<=[.;:])\s+", parrafo):
        while len(frase) > max_chars:  # frase sin puntuación: cortar por palabras
            corte = frase.rfind(" ", 0, max_chars)
            corte = corte if corte > 0 else max_chars
            if actual:
                piezas.append(actual)
                actual = ""
            piezas.append(frase[:corte].strip())
            frase = frase[corte:].strip()
        candidato = f"{actual} {frase}".strip() if actual else frase
        if len(candidato) <= max_chars:
            actual = candidato
        else:
            if actual:
                piezas.append(actual)
            actual = frase
    if actual:
        piezas.append(actual)
    return [p for p in piezas if p]


def _cola_solape(previo: str, solape: int) -> str:
    """Últimos ``solape`` caracteres de ``previo``, empezando en límite de palabra.

    Si el trozo previo es más corto que el solape se devuelve completo. Si el
    corte cae dentro de una palabra, se descarta esa palabra parcial.
    """
    if len(previo) <= solape:
        return previo.strip()
    cola = previo[-solape:]
    if not previo[-solape - 1].isspace():  # el corte parte una palabra
        partes = _ESPACIO_RE.split(cola, maxsplit=1)
        if len(partes) == 2:
            cola = partes[1]
    return cola.strip()


def trocear(texto: str, max_chars: int = 1100, solape: int = 150) -> list[str]:
    """Agrupa párrafos hasta ``max_chars`` y antepone ``solape`` caracteres del trozo previo.

    Cada trozo mide como máximo ``max_chars + solape + 1`` caracteres (el ``+ 1``
    es el espacio que une el solape con el trozo). El solape se corta en límite
    de palabra para no dejar palabras partidas.
    """
    if max_chars < 100:
        raise ValueError("max_chars debe ser al menos 100")
    texto = texto.strip()
    if not texto:
        return []
    if len(texto) <= max_chars:
        return [texto]
    piezas: list[str] = []
    for linea in texto.split("\n"):
        linea = linea.strip()
        if linea:
            piezas.extend(_partir_largo(linea, max_chars))
    trozos: list[str] = []
    actual = ""
    for pieza in piezas:
        candidato = f"{actual}\n{pieza}" if actual else pieza
        if len(candidato) <= max_chars:
            actual = candidato
        else:
            if actual:
                trozos.append(actual)
            actual = pieza
    if actual:
        trozos.append(actual)
    if solape <= 0 or len(trozos) < 2:
        return trozos
    resultado = [trozos[0]]
    for previo, actual in itertools.pairwise(trozos):
        resultado.append(f"{_cola_solape(previo, solape)} {actual}".strip())
    return resultado


def _clave_unidad(unidad: str) -> str:
    """«Artículo 12» -> «a12»; «Página 7» -> «p7»; resto -> «u»."""
    m = re.match(r"^(Art[ií]culo|P[aá]gina)\s+(\d+)$", unidad)
    if m:
        return ("a" if m.group(1).lower().startswith("art") else "p") + m.group(2)
    return "u"


def construir_fragmentos(
    doc: Documento, max_chars: int = 1100, solape: int = 150
) -> list[Fragmento]:
    """Fragmenta un documento conservando la unidad citable de cada trozo."""
    fragmentos: list[Fragmento] = []
    for orden, (unidad, contenido) in enumerate(
        dividir_en_unidades(doc.texto, doc.modo)
    ):
        encabezado = (
            doc.titulo_corto
            if unidad == "Documento"
            else f"{doc.titulo_corto}, {unidad}"
        )
        for j, cuerpo in enumerate(trocear(contenido, max_chars, solape)):
            fragmentos.append(
                Fragmento(
                    id=f"{doc.id}#{_clave_unidad(unidad)}#{orden}.{j}",
                    doc=doc.id,
                    unidad=unidad,
                    encabezado=encabezado,
                    cuerpo=cuerpo,
                    orden=orden,
                )
            )
    return fragmentos


def construir_todos(
    docs: Iterable[Documento], max_chars: int = 1100, solape: int = 150
) -> list[Fragmento]:
    """Fragmenta varios documentos en un orden estable (el de ``docs``)."""
    resultado: list[Fragmento] = []
    for doc in docs:
        resultado.extend(construir_fragmentos(doc, max_chars, solape))
    return resultado
