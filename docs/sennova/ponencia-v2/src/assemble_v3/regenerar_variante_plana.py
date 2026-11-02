#!/usr/bin/env python3
"""Regenera la variante «sin animaciones» a partir de la variante con animaciones.

La variante plana **no se ensambla por separado**: se deriva de la principal
eliminando el árbol de tiempos (`p:timing`) de cada diapositiva, que es lo que
guarda las transiciones y la reproducción automática. Así las dos variantes
dicen exactamente lo mismo y el respaldo nunca queda desfasado respecto de la
presentación principal.

Este script hace solo ese paso, sin reensamblar: es determinista y no toca
vídeos, paneles, notas ni relaciones.

Comprobación: al terminar, las dos variantes deben tener el mismo texto en las
18 diapositivas. Si no coinciden, sale con código 1.

Uso:
    python3 docs/sennova/ponencia-v2/src/assemble_v3/regenerar_variante_plana.py
"""
from __future__ import annotations

import re
import shutil
import sys
import zipfile
from pathlib import Path

from lxml import etree

ROOT = Path(__file__).resolve().parents[5]  # docs/sennova/ponencia-v2/src/assemble_v3/ → raíz del repositorio
NOMBRE = "Ponencia - Encuentro de Investigación 2026 | BienestarPro (SENA GC-F-004 v4)"
MAIN = ROOT / f"{NOMBRE}.pptx"
PLANA = ROOT / f"{NOMBRE} (sin animaciones).pptx"
P = "{http://schemas.openxmlformats.org/presentationml/2006/main}"


def texto_slide(datos: bytes) -> str:
    return " ".join(re.findall(r"<a:t>([^<]*)</a:t>", datos.decode("utf8")))


def main() -> int:
    if not MAIN.exists():
        print(f"✗ no existe {MAIN.name}")
        return 1

    tmp = MAIN.with_suffix(".tmp-plana.pptx")
    quitadas = 0
    with zipfile.ZipFile(MAIN) as zin, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            datos = zin.read(item.filename)
            if re.match(r"ppt/slides/slide\d+\.xml$", item.filename):
                root = etree.fromstring(datos)
                for t in root.findall(P + "timing"):
                    root.remove(t)
                    quitadas += 1
                datos = etree.tostring(root, xml_declaration=True, encoding="UTF-8", standalone=True)
            zout.writestr(item, datos)

    shutil.move(str(tmp), str(PLANA))
    print(f"✓ variante plana regenerada: {PLANA.name} ({PLANA.stat().st_size // 1024 // 1024} MB)")
    print(f"  árboles de tiempos eliminados: {quitadas}")

    # ── comprobación: las dos variantes deben decir lo mismo
    print("\nComprobación de equivalencia de texto entre las dos variantes")
    za, zb = zipfile.ZipFile(MAIN), zipfile.ZipFile(PLANA)
    diferencias = []
    for i in range(1, 19):
        ta = texto_slide(za.read(f"ppt/slides/slide{i}.xml"))
        tb = texto_slide(zb.read(f"ppt/slides/slide{i}.xml"))
        if ta != tb:
            diferencias.append(i)
    if diferencias:
        print(f"  ✗ las diapositivas {diferencias} no coinciden entre las dos variantes")
        return 1
    print("  ✓ las 18 diapositivas tienen texto idéntico en las dos variantes")

    # nota: las notas del orador también deben coincidir
    dif_notas = []
    for i in range(1, 19):
        n = f"ppt/notesSlides/notesSlide{i}.xml"
        if n in za.namelist() and n in zb.namelist():
            if texto_slide(za.read(n)) != texto_slide(zb.read(n)):
                dif_notas.append(i)
    if dif_notas:
        print(f"  ✗ las notas de las diapositivas {dif_notas} no coinciden")
        return 1
    print("  ✓ las notas del orador coinciden en las dos variantes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
