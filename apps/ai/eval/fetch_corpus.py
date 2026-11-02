"""Descarga y extrae a texto los documentos públicos del corpus del banco de pruebas.

Uso (desde ``apps/ai``)::

    python3 -m eval.fetch_corpus                 # descarga todo
    python3 -m eval.fetch_corpus --only ley-1581-2012,decreto-1377-2013
    python3 -m eval.fetch_corpus --lista         # muestra las fuentes y sale

Reglas:

- Solo documentos públicos, sin datos personales (ver ``corpus/fuentes.md``).
- Los textos se guardan **fuera del repositorio** (por defecto en
  ``~/.cache/bienestarpro-eval/corpus``) y no se versionan; el script se niega a
  escribir dentro del árbol del repositorio.
- La verificación TLS nunca se desactiva. El servidor del DNP envía una cadena
  incompleta (falta el certificado intermedio de GlobalSign); se completa con el
  intermedio oficial descargado de su URL AIA y verificado por huella SHA-256.
- ``pdftotext`` (paquete ``poppler-utils``) se usa solo para el PDF del CONPES.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import ssl
import subprocess
import sys
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from .htmltext import html_a_texto, limpiar_texto, recortar
from .textproc import Documento, dividir_en_unidades

DESTINO_POR_DEFECTO = Path.home() / ".cache" / "bienestarpro-eval" / "corpus"
USER_AGENT = "BienestarPro-eval/1.0 (banco de pruebas de IA local; contacto: Semillero E-QUID, SENA)"
PAUSA_ENTRE_DESCARGAS_S = 1.0

# Certificado intermedio «GlobalSign RSA OV SSL CA 2018» (emisor de *.dnp.gov.co).
INTERMEDIO_GLOBALSIGN_URL = "http://secure.globalsign.com/cacert/gsrsaovsslca2018.crt"
INTERMEDIO_GLOBALSIGN_SHA256 = (
    "b676ffa3179e8812093a1b5eafee876ae7a6aaf231078dad1bfb21cd2893764a"
)

_NORMOGRAMA = "https://normograma.sena.edu.co/compilacion/docs"
_PIE_NORMOGRAMA = r"^Compilación Jurídica del SENA"


@dataclass(frozen=True)
class Fuente:
    """Definición de un documento del corpus."""

    id: str
    titulo: str
    titulo_corto: str
    url: str
    formato: str  # "html" | "pdf"
    modo: str  # unidad citable: "articulo" | "pagina" | "documento"
    inicio: str | None = None  # regex: el texto empieza aquí
    fin: str | None = None  # regex: el texto termina aquí (excluido)
    paginas: tuple[int, int] | None = (
        None  # solo PDF: primera y última página (1-based)
    )
    intermedio_tls: bool = False
    emisor: str = ""
    verificado: str = "2026-10-30"


FUENTES: tuple[Fuente, ...] = (
    Fuente(
        id="reglamento-aprendiz",
        titulo="Reglamento del Aprendiz SENA (anexo del Acuerdo 9 de 2024)",
        titulo_corto="Reglamento del Aprendiz SENA",
        url=f"{_NORMOGRAMA}/acuerdo_sena_0009_2024.htm",
        formato="html",
        modo="articulo",
        inicio=r"^CAPÍTULO I\.\s*$",
        fin=_PIE_NORMOGRAMA,
        emisor="SENA, Consejo Directivo Nacional (Diario Oficial 52.947 del 21-nov-2024)",
    ),
    Fuente(
        id="acuerdo-009-2024",
        titulo="Acuerdo 9 de 2024 del SENA (parte resolutiva que adopta el Reglamento)",
        titulo_corto="Acuerdo 9 de 2024 (parte resolutiva)",
        url=f"{_NORMOGRAMA}/acuerdo_sena_0009_2024.htm",
        formato="html",
        modo="articulo",
        inicio=r"^ACUERDO 9 DE 2024",
        fin=r"^REGLAMENTO DEL APRENDIZ DEL SERVICIO NACIONAL DE APRENDIZAJE",
        emisor="SENA, Consejo Directivo Nacional",
    ),
    Fuente(
        id="circular-285-2024",
        titulo="Circular 285 de 2024 del SENA (comunicación del Acuerdo 9 de 2024)",
        titulo_corto="Circular 285 de 2024 del SENA",
        url=f"{_NORMOGRAMA}/circular_sena_0285_2024.htm",
        formato="html",
        modo="documento",
        inicio=r"^CIRCULAR 285 DE 2024",
        fin=_PIE_NORMOGRAMA,
        emisor="SENA, Dirección de Formación Profesional",
    ),
    Fuente(
        id="ley-1581-2012",
        titulo="Ley Estatutaria 1581 de 2012 (protección de datos personales)",
        titulo_corto="Ley 1581 de 2012",
        url=f"{_NORMOGRAMA}/ley_1581_2012.htm",
        formato="html",
        modo="articulo",
        inicio=r"^LEY ESTATUTARIA 1581 DE 2012",
        fin=r"^SENTENCIA C-748-11",
        emisor="Congreso de la República (Diario Oficial 48.587)",
    ),
    Fuente(
        id="decreto-1377-2013",
        titulo="Decreto 1377 de 2013 (reglamenta parcialmente la Ley 1581 de 2012)",
        titulo_corto="Decreto 1377 de 2013",
        url=f"{_NORMOGRAMA}/decreto_1377_2013.htm",
        formato="html",
        modo="articulo",
        inicio=r"^DECRETO 1377 DE 2013",
        fin=_PIE_NORMOGRAMA,
        emisor="Presidencia de la República (Diario Oficial 48.834)",
    ),
    Fuente(
        id="ley-1618-2013",
        titulo="Ley Estatutaria 1618 de 2013 (derechos de las personas con discapacidad)",
        titulo_corto="Ley 1618 de 2013",
        url=f"{_NORMOGRAMA}/ley_1618_2013.htm",
        formato="html",
        modo="articulo",
        inicio=r"^LEY ESTATUTARIA 1618 DE 2013|^LEY 1618 DE 2013",
        fin=_PIE_NORMOGRAMA,
        emisor="Congreso de la República (Diario Oficial 48.717)",
    ),
    Fuente(
        id="conpes-4144-2025",
        titulo="CONPES 4144 de 2025 (Política Nacional de Inteligencia Artificial)",
        titulo_corto="CONPES 4144 de 2025",
        url="https://colaboracion.dnp.gov.co/CDT/Conpes/Econ%C3%B3micos/4144.pdf",
        formato="pdf",
        modo="pagina",
        paginas=(
            12,
            113,
        ),  # de la Introducción a las recomendaciones; sin anexos ni bibliografía
        intermedio_tls=True,
        emisor="Consejo Nacional de Política Económica y Social / DNP",
    ),
)


def _repo_root() -> Path:
    return Path(__file__).resolve().parents[3]


def dentro_del_repo(ruta: Path) -> bool:
    """Verdadero si ``ruta`` queda dentro del árbol del repositorio."""
    try:
        ruta.resolve().relative_to(_repo_root())
    except ValueError:
        return False
    return True


def _contexto_ssl(con_intermedio: bool) -> ssl.SSLContext:
    ctx = ssl.create_default_context()
    if not con_intermedio:
        return ctx
    req = urllib.request.Request(
        INTERMEDIO_GLOBALSIGN_URL, headers={"User-Agent": USER_AGENT}
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        der = r.read()
    huella = hashlib.sha256(der).hexdigest()
    if huella != INTERMEDIO_GLOBALSIGN_SHA256:
        raise RuntimeError(
            f"El certificado intermedio no coincide con la huella esperada ({huella})."
        )
    ctx.load_verify_locations(cadata=ssl.DER_cert_to_PEM_cert(der))
    return ctx


def descargar(url: str, *, con_intermedio: bool = False, reintentos: int = 3) -> bytes:
    """GET con reintentos y verificación TLS completa."""
    ctx = _contexto_ssl(con_intermedio)
    espera = 2.0
    ultimo: Exception | None = None
    for intento in range(1, reintentos + 1):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=120, context=ctx) as r:
                return r.read()
        except (urllib.error.URLError, TimeoutError, ConnectionError) as exc:
            ultimo = exc
            if intento < reintentos:
                time.sleep(espera)
                espera *= 2
    raise RuntimeError(f"No se pudo descargar {url}: {ultimo}")


def decodificar_html(datos: bytes) -> str:
    """Decodifica HTML: usa el ``charset`` declarado o UTF-8 y, si falla, cp1252."""
    m = re.search(rb"charset=[\"']?([A-Za-z0-9_\-]+)", datos[:4096])
    candidatas = [m.group(1).decode("ascii")] if m else []
    candidatas += ["utf-8", "cp1252"]
    for cod in candidatas:
        try:
            return datos.decode(cod)
        except (UnicodeDecodeError, LookupError):
            continue
    return datos.decode("utf-8", errors="replace")


def pdf_a_texto(ruta_pdf: Path) -> str:
    """Extrae el texto con ``pdftotext`` conservando el salto de página ``\\f``."""
    if shutil.which("pdftotext") is None:
        raise RuntimeError(
            "Falta 'pdftotext' (instale poppler-utils) para extraer el PDF."
        )
    salida = subprocess.run(
        ["pdftotext", "-enc", "UTF-8", str(ruta_pdf), "-"],
        check=True,
        capture_output=True,
    )
    return salida.stdout.decode("utf-8", errors="replace")


def _aplicar_paginas(texto: str, paginas: tuple[int, int]) -> str:
    """Vacía las páginas fuera de rango sin renumerar (la «Página N» sigue siendo la del PDF)."""
    lo, hi = paginas
    partes = texto.split("\f")
    return "\f".join(p if lo <= i <= hi else "" for i, p in enumerate(partes, start=1))


def extraer_texto(fuente: Fuente, datos: bytes, directorio_crudo: Path) -> str:
    """Convierte los bytes descargados en el texto de la fuente (ya recortado)."""
    if fuente.formato == "html":
        texto = html_a_texto(decodificar_html(datos))
        return recortar(texto, fuente.inicio, fuente.fin)
    if fuente.formato == "pdf":
        ruta = directorio_crudo / f"{fuente.id}.pdf"
        ruta.write_bytes(datos)
        texto = limpiar_texto(pdf_a_texto(ruta))
        return _aplicar_paginas(texto, fuente.paginas) if fuente.paginas else texto
    raise ValueError(f"formato desconocido: {fuente.formato}")


def descargar_fuentes(
    destino: Path, solo: set[str] | None = None, forzar: bool = False
) -> list[dict[str, object]]:
    """Descarga y extrae las fuentes; escribe ``<id>.txt`` y ``manifest.json``."""
    if dentro_del_repo(destino):
        raise SystemExit(
            f"Destino dentro del repositorio ({destino}): los textos del corpus no se versionan."
        )
    destino.mkdir(parents=True, exist_ok=True)
    crudo = destino / "crudo"
    crudo.mkdir(exist_ok=True)
    cache_bytes: dict[str, bytes] = {}
    momentos: dict[
        str, datetime
    ] = {}  # cuándo se descargó cada URL (no cuándo se extrajo)
    entradas: list[dict[str, object]] = []
    for fuente in FUENTES:
        if solo and fuente.id not in solo:
            continue
        ruta_txt = destino / f"{fuente.id}.txt"
        ruta_crudo = crudo / f"{fuente.id}.{fuente.formato}"
        if fuente.url in cache_bytes:
            datos = cache_bytes[fuente.url]
        elif ruta_crudo.exists() and not forzar:
            datos = ruta_crudo.read_bytes()
            momentos[fuente.url] = datetime.fromtimestamp(
                ruta_crudo.stat().st_mtime, UTC
            )
        else:
            print(f"  descargando {fuente.url}", flush=True)
            datos = descargar(fuente.url, con_intermedio=fuente.intermedio_tls)
            ruta_crudo.write_bytes(datos)
            momentos[fuente.url] = datetime.now(UTC)
            time.sleep(PAUSA_ENTRE_DESCARGAS_S)
        cache_bytes[fuente.url] = datos
        texto = extraer_texto(fuente, datos, crudo)
        ruta_txt.write_text(texto, encoding="utf-8")
        unidades = dividir_en_unidades(texto, fuente.modo)
        entrada = {
            "id": fuente.id,
            "titulo": fuente.titulo,
            "url": fuente.url,
            "formato": fuente.formato,
            "modo": fuente.modo,
            "descargado_utc": momentos[fuente.url].isoformat(timespec="seconds"),
            "bytes_origen": len(datos),
            "sha256_origen": hashlib.sha256(datos).hexdigest(),
            "caracteres": len(texto),
            "sha256_texto": hashlib.sha256(texto.encode("utf-8")).hexdigest(),
            "unidades": len(unidades),
        }
        entradas.append(entrada)
        print(
            f"  {fuente.id}: {len(texto):,} caracteres, {len(unidades)} unidades ({fuente.modo})",
            flush=True,
        )
    ruta_manifest = destino / "manifest.json"
    previo: dict[str, dict[str, object]] = {}
    if ruta_manifest.exists():
        previo = {
            e["id"]: e
            for e in json.loads(ruta_manifest.read_text("utf-8"))["documentos"]
        }  # type: ignore[index]
    previo.update({str(e["id"]): e for e in entradas})
    ordenados = [previo[f.id] for f in FUENTES if f.id in previo]
    ruta_manifest.write_text(
        json.dumps({"documentos": ordenados}, ensure_ascii=False, indent=2) + "\n",
        "utf-8",
    )
    return entradas


def cargar_documentos(destino: Path = DESTINO_POR_DEFECTO) -> list[Documento]:
    """Lee los textos ya descargados, en el orden de ``FUENTES``."""
    documentos: list[Documento] = []
    faltan: list[str] = []
    for fuente in FUENTES:
        ruta = destino / f"{fuente.id}.txt"
        if not ruta.exists():
            faltan.append(fuente.id)
            continue
        documentos.append(
            Documento(
                id=fuente.id,
                titulo=fuente.titulo,
                titulo_corto=fuente.titulo_corto,
                modo=fuente.modo,
                texto=ruta.read_text("utf-8"),
            )
        )
    if faltan:
        raise FileNotFoundError(
            f"Faltan textos del corpus en {destino}: {', '.join(faltan)}. "
            "Ejecute: python3 -m eval.fetch_corpus"
        )
    return documentos


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawTextHelpFormatter
    )
    ap.add_argument(
        "--dest", type=Path, default=DESTINO_POR_DEFECTO, help="carpeta de destino"
    )
    ap.add_argument("--only", default="", help="ids separados por comas")
    ap.add_argument("--force", action="store_true", help="volver a descargar")
    ap.add_argument("--lista", action="store_true", help="solo listar las fuentes")
    args = ap.parse_args(argv)
    if args.lista:
        for f in FUENTES:
            print(f"{f.id:<22} {f.formato:<5} {f.modo:<10} {f.url}")
        return 0
    solo = {s.strip() for s in args.only.split(",") if s.strip()} or None
    desconocidos = (solo or set()) - {f.id for f in FUENTES}
    if desconocidos:
        print(
            f"Fuentes desconocidas: {', '.join(sorted(desconocidos))}", file=sys.stderr
        )
        return 2
    print(f"Destino: {args.dest}")
    descargar_fuentes(args.dest.expanduser(), solo, args.force)
    print("Listo. Los textos NO se versionan (están fuera del repositorio).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
