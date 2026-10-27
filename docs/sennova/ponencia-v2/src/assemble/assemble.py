#!/usr/bin/env python3
"""Ensamble final de la ponencia BienestarPro sobre la plantilla SENA GC-F-004.

    python3 docs/sennova/ponencia-v2/src/assemble/assemble.py                      # las dos variantes
    python3 docs/sennova/ponencia-v2/src/assemble/assemble.py --solo-completa
    python3 docs/sennova/ponencia-v2/src/assemble/assemble.py --solo-sin-animaciones

Etapas (orden de la skill pptx): 1) estructura con add_slide.py / clean.py; 2) contenido con python-pptx;
3) metadatos y retoques de docProps. No modifica la plantilla ni ningún .pptx existente.
Los paneles con capas se detectan solos (build/panels/<ID>/layers.json).
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import core as C
import slides as S
from pptx import Presentation


def postprocess(src: Path, dst: Path):
    """Actualiza docProps/custom.xml (nº de diapositivas) y escribe el .pptx final."""
    if dst.exists():
        dst.unlink()
    with zipfile.ZipFile(src) as zin, zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as zout:
        names = zin.namelist()
        names.sort(key=lambda n: (n != "[Content_Types].xml",))
        for name in names:
            data = zin.read(name)
            if name == "docProps/custom.xml":
                data = data.replace(b"<vt:i4>13</vt:i4>", b"<vt:i4>17</vt:i4>")
            zout.writestr(name, data)


def build(with_anim: bool, out: Path, struct: Path):
    C.LOG["textos"].clear()
    C.LOG["contrastes"].clear()
    prs = Presentation(str(struct))
    for n, slide in enumerate(prs.slides, 1):
        ctx = S.normalize(slide, n)
        if n == 4:
            S.set_bg_image(slide, S.extract_media("image4.png"))
        S.BUILDERS[n](slide, ctx)
        S.finalize(ctx, with_anim)
    cp = prs.core_properties
    cp.title = "BienestarPro — Ponencia (SENA GC-F-004 v2)"
    cp.author = "Nelson Fabián Gallego Sánchez"
    cp.last_modified_by = "Nelson Fabián Gallego Sánchez"
    cp.language = "es-CO"
    cp.subject = "Encuentro Departamental de Semilleros de Investigación 2026"
    cp.keywords = "BienestarPro; SENA; SENNOVA; PWA; IA Local"
    cp.comments = ""
    cp.created = dt.datetime(2026, 10, 26, 8, 0, 0)
    cp.modified = dt.datetime.now().replace(microsecond=0)
    cp.revision = 1
    tmp = C.WORK / ("tmp-completa.pptx" if with_anim else "tmp-sin-animaciones.pptx")
    prs.save(str(tmp))
    postprocess(tmp, out)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--solo-completa", action="store_true")
    ap.add_argument("--solo-sin-animaciones", action="store_true")
    a = ap.parse_args()
    C.WORK.mkdir(parents=True, exist_ok=True)
    C.RENDER.mkdir(parents=True, exist_ok=True)
    struct = C.build_structure()
    outs = []
    if not a.solo_sin_animaciones:
        outs.append(build(True, C.OUT_FULL, struct))
    if not a.solo_completa:
        outs.append(build(False, C.OUT_SAFE, struct))
    C.LOG["notas_segundos"] = C.total_notes_seconds()
    (C.RENDER / "ensamble-log.json").write_text(json.dumps(C.LOG, ensure_ascii=False, indent=1, default=str), encoding="utf-8")
    for o in outs:
        print(f"OK {o.name}  {o.stat().st_size / 1e6:.2f} MB")
    print("TODO:", C.LOG["todo"])
    print("AVISOS:", C.LOG["avisos"])


if __name__ == "__main__":
    main()
