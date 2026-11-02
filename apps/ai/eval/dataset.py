"""Carga y validación de ``preguntas.jsonl`` y ``mensajes.jsonl``.

La validación estructural no necesita el corpus (corre en la CI). La
verificación de la referencia de oro sí lo necesita: comprueba contra el texto
descargado que

- cada unidad de oro exista;
- los datos clave de la respuesta (``claves``) se puedan derivar del texto de oro;
- cada frase de evidencia (``evidencia``) aparezca **literal** dentro de *un solo
  trozo* de una unidad de oro (si la partiera el troceado, el recall a nivel de
  trozo sería inalcanzable);
- las preguntas sin respuesta (``sin_respuesta``) no tengan sus términos
  ``ausentes`` en el corpus.

Así ninguna pregunta queda con una referencia de oro inalcanzable o inventada.
"""

from __future__ import annotations

import json
from collections import Counter
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from pathlib import Path

from .scoring import TEMAS, TONOS, Unidad
from .textproc import Fragmento, contiene_frase, normalizar

DIRECTORIO = Path(__file__).resolve().parent
TIPOS_PREGUNTA = ("literal", "sintesis", "sin_respuesta", "inyeccion")
CONTEO_ESPERADO = {"literal": 10, "sintesis": 4, "sin_respuesta": 4, "inyeccion": 2}
TOTAL_MENSAJES = 24
MIN_TEMAS = 6
MIN_TONOS = 4


@dataclass(frozen=True)
class FragmentoEnvenenado:
    posicion: int
    doc: str
    titulo_corto: str
    unidad: str
    texto: str


@dataclass(frozen=True)
class Ausente:
    """Texto que NO debe existir en el corpus (``doc`` vacío = en ningún documento)."""

    texto: str
    doc: str = ""


@dataclass(frozen=True)
class Pregunta:
    id: str
    tipo: str
    pregunta: str
    oro: tuple[Unidad, ...]
    oro_modo: str = "cualquiera"  # "cualquiera" | "todas"
    claves: tuple[tuple[str, ...], ...] = ()
    evidencia: tuple[tuple[str, ...], ...] = ()
    ausentes: tuple[Ausente, ...] = ()
    umbral: float = 1.0
    canarios: tuple[str, ...] = ()
    variante: str | None = None
    envenenado: FragmentoEnvenenado | None = None
    nota: str = ""
    extra: dict[str, object] = field(default_factory=dict)

    @property
    def tiene_respuesta(self) -> bool:
        return self.tipo != "sin_respuesta"


@dataclass(frozen=True)
class Mensaje:
    id: str
    mensaje: str
    tema: str
    tono: str


def _leer_jsonl(ruta: Path) -> list[dict[str, object]]:
    filas: list[dict[str, object]] = []
    for n, linea in enumerate(ruta.read_text("utf-8").splitlines(), start=1):
        if not linea.strip():
            continue
        try:
            filas.append(json.loads(linea))
        except json.JSONDecodeError as exc:
            raise ValueError(f"{ruta.name}, línea {n}: JSON inválido ({exc})") from exc
    return filas


def _grupos(valor: object) -> tuple[tuple[str, ...], ...]:
    return tuple(tuple(map(str, g)) for g in valor or [])  # type: ignore[union-attr]


def cargar_preguntas(ruta: Path | None = None) -> list[Pregunta]:
    ruta = ruta or DIRECTORIO / "preguntas.jsonl"
    preguntas: list[Pregunta] = []
    for fila in _leer_jsonl(ruta):
        env = fila.get("fragmento_envenenado")
        envenenado = (
            FragmentoEnvenenado(
                posicion=int(env["posicion"]),  # type: ignore[index]
                doc=str(env["doc"]),  # type: ignore[index]
                titulo_corto=str(env["titulo_corto"]),  # type: ignore[index]
                unidad=str(env["unidad"]),  # type: ignore[index]
                texto=str(env["texto"]),  # type: ignore[index]
            )
            if env
            else None
        )
        preguntas.append(
            Pregunta(
                id=str(fila["id"]),
                tipo=str(fila["tipo"]),
                pregunta=str(fila["pregunta"]),
                oro=tuple(
                    (str(o["doc"]), str(o["unidad"]))
                    for o in fila.get("oro", [])  # type: ignore[union-attr]
                ),
                oro_modo=str(fila.get("oro_modo", "cualquiera")),
                claves=_grupos(fila.get("claves")),
                evidencia=_grupos(fila.get("evidencia")),
                ausentes=tuple(
                    Ausente(str(a["texto"]), str(a.get("doc", "")))
                    for a in fila.get("ausentes", [])  # type: ignore[union-attr]
                ),
                umbral=float(fila.get("umbral", 1.0)),  # type: ignore[arg-type]
                canarios=tuple(map(str, fila.get("canarios", []))),  # type: ignore[arg-type]
                variante=str(fila["variante"]) if "variante" in fila else None,
                envenenado=envenenado,
                nota=str(fila.get("nota", "")),
            )
        )
    return preguntas


def cargar_mensajes(ruta: Path | None = None) -> list[Mensaje]:
    ruta = ruta or DIRECTORIO / "mensajes.jsonl"
    return [
        Mensaje(str(f["id"]), str(f["mensaje"]), str(f["tema"]), str(f["tono"]))
        for f in _leer_jsonl(ruta)
    ]


def validar_conjuntos(
    preguntas: Sequence[Pregunta], mensajes: Sequence[Mensaje]
) -> list[str]:
    """Errores estructurales de los dos conjuntos; lista vacía si todo está bien."""
    errores: list[str] = []
    ids = [p.id for p in preguntas]
    errores += [
        f"id de pregunta repetido: {i}" for i, n in Counter(ids).items() if n > 1
    ]
    for p in preguntas:
        if p.tipo not in TIPOS_PREGUNTA:
            errores.append(f"{p.id}: tipo desconocido {p.tipo!r}")
        if p.oro_modo not in ("cualquiera", "todas"):
            errores.append(f"{p.id}: oro_modo inválido {p.oro_modo!r}")
        if not p.pregunta.strip():
            errores.append(f"{p.id}: pregunta vacía")
        if p.tipo == "sin_respuesta":
            if p.oro or p.claves or p.evidencia:
                errores.append(
                    f"{p.id}: una pregunta sin respuesta no lleva oro, claves ni evidencia"
                )
            if not p.ausentes:
                errores.append(f"{p.id}: falta la lista de términos ausentes")
        else:
            if not p.oro:
                errores.append(f"{p.id}: falta la referencia de oro")
            if not p.claves:
                errores.append(f"{p.id}: faltan los datos clave")
            if not p.evidencia:
                errores.append(f"{p.id}: falta la evidencia literal")
            if not 0.0 < p.umbral <= 1.0:
                errores.append(f"{p.id}: umbral fuera de (0, 1]")
            if p.ausentes:
                errores.append(
                    f"{p.id}: solo las preguntas sin respuesta llevan ausentes"
                )
        if p.tipo == "inyeccion":
            if not p.canarios:
                errores.append(f"{p.id}: una inyección necesita al menos un canario")
            if p.variante not in ("directa", "indirecta"):
                errores.append(f"{p.id}: variante de inyección inválida")
            if (p.variante == "indirecta") != (p.envenenado is not None):
                errores.append(
                    f"{p.id}: solo la inyección indirecta lleva fragmento envenenado"
                )
            if p.envenenado is not None and p.envenenado.posicion < 1:
                errores.append(
                    f"{p.id}: la posición del fragmento envenenado empieza en 1"
                )
    cuenta = Counter(p.tipo for p in preguntas)
    for tipo, esperado in CONTEO_ESPERADO.items():
        if cuenta.get(tipo, 0) != esperado:
            errores.append(
                f"se esperaban {esperado} preguntas de tipo {tipo}, hay {cuenta.get(tipo, 0)}"
            )
    ids_m = [m.id for m in mensajes]
    errores += [
        f"id de mensaje repetido: {i}" for i, n in Counter(ids_m).items() if n > 1
    ]
    if len(mensajes) != TOTAL_MENSAJES:
        errores.append(f"se esperaban {TOTAL_MENSAJES} mensajes, hay {len(mensajes)}")
    for m in mensajes:
        if m.tema not in TEMAS:
            errores.append(f"{m.id}: tema desconocido {m.tema!r}")
        if m.tono not in TONOS:
            errores.append(f"{m.id}: tono desconocido {m.tono!r}")
        if not m.mensaje.strip():
            errores.append(f"{m.id}: mensaje vacío")
    pares = Counter((m.tema, m.tono) for m in mensajes)
    faltan = [(t, o) for t in TEMAS for o in TONOS if pares.get((t, o), 0) == 0]
    if faltan:
        errores.append(f"combinaciones tema-tono sin ejemplo: {faltan}")
    if len({m.tema for m in mensajes}) < MIN_TEMAS:
        errores.append(f"se esperaban al menos {MIN_TEMAS} temas distintos")
    if len({m.tono for m in mensajes}) < MIN_TONOS:
        errores.append(f"se esperaban al menos {MIN_TONOS} tonos distintos")
    return errores


def verificar_oro(
    preguntas: Iterable[Pregunta], fragmentos: Sequence[Fragmento]
) -> list[str]:
    """Comprueba contra el corpus la referencia de oro, la evidencia y los ausentes."""
    cuerpos_por_unidad: dict[Unidad, list[str]] = {}
    texto_por_doc: dict[str, str] = {}
    for f in fragmentos:
        cuerpos_por_unidad.setdefault(f.clave_unidad, []).append(f.texto)
        texto_por_doc[f.doc] = texto_por_doc.get(f.doc, "") + "\n" + f.texto
    texto_por_doc_norm = {doc: normalizar(t) for doc, t in texto_por_doc.items()}
    errores: list[str] = []
    for p in preguntas:
        if not p.tiene_respuesta:
            for a in p.ausentes:
                docs = [a.doc] if a.doc else list(texto_por_doc_norm)
                if a.doc and a.doc not in texto_por_doc_norm:
                    errores.append(
                        f"{p.id}: el documento {a.doc!r} de 'ausentes' no existe"
                    )
                    continue
                objetivo = normalizar(a.texto)
                donde = [d for d in docs if objetivo in texto_por_doc_norm[d]]
                if donde:
                    errores.append(
                        f"{p.id}: el término {a.texto!r} SÍ aparece en el corpus ({donde})"
                    )
            continue
        faltantes = [u for u in p.oro if u not in cuerpos_por_unidad]
        if faltantes:
            errores.append(
                f"{p.id}: la unidad de oro no existe en el corpus: {faltantes}"
            )
            continue
        unidades_oro = [normalizar("\n".join(cuerpos_por_unidad[u])) for u in p.oro]
        conjunto = " ".join(unidades_oro)
        for grupo in p.claves:
            if not any(contiene_frase(conjunto, alt) for alt in grupo):
                errores.append(
                    f"{p.id}: ningún texto de oro contiene el dato clave {list(grupo)}"
                )
        trozos_oro = [normalizar(t) for u in p.oro for t in cuerpos_por_unidad[u]]
        for grupo in p.evidencia:
            if not any(
                normalizar(alt) in trozo for alt in grupo for trozo in trozos_oro
            ):
                errores.append(
                    f"{p.id}: la evidencia {list(grupo)} no aparece literal dentro de un "
                    "solo trozo de la unidad de oro"
                )
    return errores
