#!/usr/bin/env python3
"""Simula la carga de un .pptx como lo haría un visor (PowerPoint included).

Comprueba, sobre el paquete real:
  1. cada relación apunta a una parte que existe;
  2. cada r:embed / r:id / r:link de cada diapositiva tiene relación;
  3. cada tipo de relación es el que corresponde al elemento que la usa;
  4. no hay identificadores de forma duplicados dentro de una diapositiva;
  5. cada medio referenciado existe y es legible;
  6. cada video tiene su relación de medio y su póster;
  7. la lista de diapositivas de presentation.xml apunta a partes válidas y no repite;
  8. cada diapositiva con notas tiene su parte de notas.

Es la comprobación más cercana a «PowerPoint lo abre sin quejarse» que se puede hacer
sin PowerPoint: cubre exactamente las causas habituales del diálogo de reparación.
"""
from __future__ import annotations

import re
import sys
import zipfile
from pathlib import Path

from lxml import etree

NS = {
    "p": "http://schemas.openxmlformats.org/presentationml/2006/main",
    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "p14": "http://schemas.microsoft.com/office/powerpoint/2010/main",
    "rel": "http://schemas.openxmlformats.org/package/2006/relationships",
    "ct": "http://schemas.openxmlformats.org/package/2006/content-types",
}
R = "{%s}" % NS["r"]
fails: list[str] = []


def fail(m):
    fails.append(m)
    print("  ✗", m)


def ok(m):
    print("  ✓", m)


def audit(deck: Path) -> None:
    z = zipfile.ZipFile(deck)
    names = set(z.namelist())
    print(f"\n== {deck.name} ({len(names)} partes, {deck.stat().st_size // 1024 // 1024} MB) ==")

    # 1) relaciones de cada parte: el destino existe
    print("\n[1] Destinos de las relaciones")
    rotas = 0
    total_rel = 0
    for n in names:
        if not n.endswith(".rels"):
            continue
        # la base de las relaciones es la carpeta de la parte salvo en el .rels raíz,
        # donde la base es la raíz del paquete
        if n == "_rels/.rels":
            base = ""
        else:
            base = n.replace("_rels/", "").rsplit("/", 1)[0] if "/" in n else ""
        for rel in etree.fromstring(z.read(n)):
            total_rel += 1
            if rel.get("TargetMode") == "External":
                continue
            tgt = rel.get("Target")
            if tgt.startswith("/"):
                destino = tgt.lstrip("/")
            elif base == "":
                destino = tgt
            else:
                destino = str(Path(base) / tgt).replace("\\", "/")
                partes = []
                for seg in destino.split("/"):
                    if seg == "..":
                        partes.pop()
                    elif seg not in (".", ""):
                        partes.append(seg)
                destino = "/".join(partes)
            if destino not in names:
                fail(f"relación rota en {n}: {rel.get('Id')} → {tgt} (no existe {destino})")
                rotas += 1
    if not rotas:
        ok(f"{total_rel} relaciones, todas resuelven")

    # 2) y 3) cada r:embed/r:id/r:link tiene relación del tipo correcto
    print("\n[2] Referencias a relaciones dentro de cada diapositiva")
    TIPOS = {
        "blip": "image", "videoFile": "video", "media": "media",
        "hlinkClick": "hyperlink", "oleObj": "oleObject", "audioFile": "audio",
    }
    for n in sorted(x for x in names if re.match(r"ppt/slides/slide\d+\.xml$", x)):
        rels = {r.get("Id"): r for r in etree.fromstring(z.read(n.replace("slides/", "slides/_rels/") + ".rels"))}
        root = etree.fromstring(z.read(n))
        for el in root.iter():
            tag = el.tag.split("}")[-1]
            if tag not in TIPOS:
                continue
            for attr in (R + "embed", R + "id", R + "link"):
                rid = el.get(attr)
                if not rid:
                    continue
                if rid not in rels:
                    fail(f"{n}: <{tag}> usa {rid} y no hay relación con ese id")
                else:
                    tipo = rels[rid].get("Type", "").rsplit("/", 1)[-1]
                    if tipo != TIPOS[tag] and not (tag == "media" and tipo in ("media", "video")):
                        fail(f"{n}: <{tag}> usa {rid} de tipo «{tipo}» (se esperaba «{TIPOS[tag]}»)")
    if not fails:
        ok("todas las referencias a medios y enlaces tienen relación y del tipo correcto")

    # 4) identificadores de forma únicos por diapositiva
    print("\n[3] Identificadores de forma únicos")
    for n in sorted(x for x in names if re.match(r"ppt/(slides|notesSlides)/\w+\d+\.xml$", x)):
        root = etree.fromstring(z.read(n))
        tag_cnvpr = "{%s}cNvPr" % NS["p"]
        ids = [c.get("id") for c in root.iter(tag_cnvpr)]
        dup = {i for i in ids if ids.count(i) > 1}
        if dup:
            fail(f"{n}: identificadores duplicados {sorted(dup)}")
    if not fails:
        ok("sin identificadores de forma duplicados")

    # 5) medios referenciados legibles
    print("\n[4] Medios legibles")
    for n in sorted(x for x in names if x.startswith("ppt/media/")):
        data = z.read(n)
        if not data:
            fail(f"medio vacío: {n}")
        if n.endswith((".png", ".jpg", ".jpeg")) and not data.startswith(b"\x89PNG") and not data.startswith(b"\xff\xd8"):
            fail(f"medio con formato inesperado: {n}")
    if not fails:
        ok(f"{len([x for x in names if x.startswith('ppt/media/')])} medios íntegros")

    # 6) videos con medio y póster
    print("\n[5] Videos: medio, póster y relación")
    for n in sorted(x for x in names if re.match(r"ppt/slides/slide\d+\.xml$", x)):
        rels = {r.get("Id"): r for r in etree.fromstring(z.read(n.replace("slides/", "slides/_rels/") + ".rels"))}
        root = etree.fromstring(z.read(n))
        for pic in root.iter("{%s}pic" % NS["p"]):
            if pic.find(".//{%s}videoFile" % NS["p"]) is None:
                continue
            v = pic.find(".//{%s}videoFile" % NS["p"])
            m = pic.find(".//{%s}media" % NS["p14"])
            b = pic.find(".//{%s}blip" % NS["a"])
            for el, etiqueta in ((v, "videoFile"), (m, "p14:media"), (b, "blip/póster")):
                rid = el.get(R + ("link" if el is v else "embed"))
                if not rid or rid not in rels:
                    fail(f"{n}: el video no tiene relación de {etiqueta}")
    if not fails:
        ok("cada video tiene su medio, su póster y sus relaciones")

    # 7) lista de diapositivas
    print("\n[6] Lista de diapositivas de presentation.xml")
    pres = etree.fromstring(z.read("ppt/presentation.xml"))
    prels = {r.get("Id"): r for r in etree.fromstring(z.read("ppt/_rels/presentation.xml.rels"))}
    vistos = []
    for s in pres.iter("{%s}sldId" % NS["p"]):
        rid = s.get(R + "id")
        if rid not in prels:
            fail(f"presentation.xml: sldId con relación inexistente {rid}")
            continue
        vistos.append(prels[rid].get("Target"))
    if len(vistos) != len(set(vistos)):
        fail("presentation.xml repite diapositiva")
    for t in vistos:
        destino = "ppt/" + t.replace("../", "")
        if destino not in names:
            fail(f"presentation.xml apunta a {destino}, que no existe")
    if not fails:
        ok(f"{len(vistos)} diapositivas, todas válidas y sin repetir")

    # 8) notas
    print("\n[7] Notas del orador")
    for n in sorted(x for x in names if re.match(r"ppt/slides/slide\d+\.xml$", x)):
        rels = [r for r in etree.fromstring(z.read(n.replace("slides/", "slides/_rels/") + ".rels"))]
        if not any(r.get("Type", "").endswith("/notesSlide") for r in rels):
            fail(f"{n}: sin relación con su parte de notas")
    if not fails:
        ok("todas las diapositivas con notas tienen su parte de notas")


if __name__ == "__main__":
    raiz = Path(__file__).resolve().parents[5]
    for deck in sorted(raiz.glob("*SENA GC-F-004 v4*.pptx")):
        audit(deck)
    print("\n" + "=" * 74)
    if fails:
        print(f"RESULTADO: {len(fails)} problema(s) que impedirían la apertura en PowerPoint")
        for f in fails:
            print("  ✗", f)
        sys.exit(1)
    print("RESULTADO: el paquete es consistente para un visor real (relaciones, IDs, medios, videos y notas)")
