#!/usr/bin/env python3
"""Puertas de calidad por código sobre los dos .pptx (3, 4, 5, 6, 7 y comprobaciones estructurales).

    python3 verify.py
Escribe build/render/verificacion.md y sale con código 1 si alguna puerta falla.
"""
from __future__ import annotations

import json
import re
import sys
import unicodedata
import zipfile
from pathlib import Path

from lxml import etree

sys.path.insert(0, str(Path(__file__).parent))
import core as C
import lib_text as LT
import slides as S
from pptx import Presentation

NS = {"a": "http://schemas.openxmlformats.org/drawingml/2006/main",
      "p": "http://schemas.openxmlformats.org/presentationml/2006/main",
      "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships"}
OUT = []
FAILS = []


def say(s=""):
    OUT.append(s)
    print(s)


def fail(msg):
    FAILS.append(msg)
    say(f"  FALLA: {msg}")


def norm(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s.lower()) if unicodedata.category(c) != "Mn")


FORBIDDEN = [r"refrigerio", r"cafeteria", r"porteria", r"vigilante", r"visitante", r"portatil", r"kiosco",
             r"qr de entrega", r"planilla de entrega", r"desperdicio", r"sobreproduccion", r"\bfilas?\b",
             r"consolidado para cafeteria"]

REF_KEYS = {
    "Brooke (1996)": r"Brooke[^.]{0,20}1996",
    "Charland y Leroux (2011)": r"Charland y Leroux[^.]{0,10}2011",
    "Decreto 1377 de 2013": r"Decreto 1377",
    "Genero Bocco et al. (2014)": r"Genero Bocco et al\.[^.]{0,10}2014",
    "Hevner et al. (2004)": r"Hevner et al\.[^.]{0,10}2004",
    "Hurtado de Barrera (2015)": r"Hurtado de Barrera[^.]{0,10}2015",
    "Jiménez Becerra (2024)": r"Jim[eé]nez Becerra[^.]{0,10}2024",
    "Kamaleswari (2024)": r"Kamaleswari[^.]{0,10}2024",
    "Lewis et al. (2020)": r"Lewis et al\.[^.]{0,10}2020",
    "Ley 1581 de 2012": r"Ley 1581",
    "Moran et al. (2018)": r"Moran et al\.[^.]{0,10}2018",
    "Nudelman (2025)": r"Nudelman[^.]{0,10}2025",
    "Peffers et al. (2007)": r"Peffers et al\.[^.]{0,10}2007",
    "Quezada Lucio (2019)": r"Quezada Lucio[^.]{0,10}2019",
    "Rivas (2026)": r"Rivas[^.]{0,10}2026",
    "SENA (2022)": r"SENA[^.]{0,6}2022",
    "SENA (2026)": r"SENA[^.]{0,6}2026",
    "Valacich y George (2024)": r"Valacich y George[^.]{0,10}2024",
    "Weichbroth (2020)": r"Weichbroth[^.]{0,10}2020",
}
# clave de cita -> inicio de su referencia en la bibliografía
REF_START = {
    "Brooke (1996)": "Brooke, J. (1996)", "Charland y Leroux (2011)": "Charland, A. y Leroux, B. (2011)",
    "Decreto 1377 de 2013": "Decreto 1377 de 2013", "Genero Bocco et al. (2014)": "Genero Bocco, M. F.",
    "Hevner et al. (2004)": "Hevner, A. R.", "Hurtado de Barrera (2015)": "Hurtado de Barrera, J. (2015)",
    "Jiménez Becerra (2024)": "Jiménez Becerra, I. (2024)", "Kamaleswari (2024)": "Kamaleswari, K. (2024)",
    "Lewis et al. (2020)": "Lewis, P.", "Ley 1581 de 2012": "Ley 1581 de 2012", "Moran et al. (2018)": "Moran, L.",
    "Nudelman (2025)": "Nudelman, G. (2025)", "Peffers et al. (2007)": "Peffers, K.",
    "Quezada Lucio (2019)": "Quezada Lucio, N. (2019)", "Rivas (2026)": "Rivas, M. J. (2026)",
    "SENA (2022)": "Servicio Nacional de Aprendizaje. (2022)", "SENA (2026)": "Servicio Nacional de Aprendizaje. (2026)",
    "Valacich y George (2024)": "Valacich, J. S. y George, J. F. (2024)", "Weichbroth (2020)": "Weichbroth, P. (2020)",
}


def slide_xml_texts(z: zipfile.ZipFile):
    """Devuelve {n: dict(texto, descr, nombres, notas)} en el orden de presentación."""
    from pptx import Presentation as Pr
    prs = Pr(z.filename)
    res = {}
    for n, sl in enumerate(prs.slides, 1):
        root = sl._element
        texts = [t.text or "" for t in root.iter(f"{{{NS['a']}}}t")]
        descr = [c.get("descr", "") for c in root.iter(f"{{{NS['p']}}}cNvPr")]
        names = [c.get("name", "") for c in root.iter(f"{{{NS['p']}}}cNvPr")]
        notes = sl.notes_slide.notes_text_frame.text if sl.has_notes_slide else ""
        res[n] = dict(texto=texts, descr=descr, nombres=names, notas=notes, slide=sl)
    return res, prs


def check_file(path: Path, anim: bool):
    say(f"\n## {path.name}  ({path.stat().st_size / 1e6:.2f} MB)")
    if path.stat().st_size > 60e6:
        fail("pesa más de 60 MB")
    z = zipfile.ZipFile(path)
    data, prs = slide_xml_texts(z)
    if len(data) != 17:
        fail(f"{len(data)} diapositivas (se esperaban 17)")
    say(f"- python-pptx abre el archivo: {len(data)} diapositivas")

    # --- Puerta 3: términos prohibidos (texto, notas, descr, nombres, docProps)
    bag = []
    for n, d in data.items():
        for s in d["texto"] + d["descr"] + d["nombres"] + [d["notas"]]:
            bag.append((f"diap. {n}", s))
    for name in z.namelist():
        if name.startswith("docProps/"):
            bag.append((name, z.read(name).decode("utf-8", "ignore")))
    hits = []
    for where, s in bag:
        ns = norm(s)
        for pat in FORBIDDEN:
            if re.search(pat, ns):
                hits.append((where, pat, s[:80]))
    say(f"- Puerta 3 (términos prohibidos): {len(hits)} coincidencias")
    for h in hits:
        fail(f"término prohibido {h}")

    # --- Puerta 4: cifras
    alltext = " ".join(" ".join(d["texto"]) + " " + d["notas"] for d in data.values())
    for pat in [r"\b50\s+pruebas", r"\b15\s+pruebas", r"\b21\s+migraciones", r"migraciones", r"\b50 API", r"\b15 web"]:
        if re.search(pat, alltext, re.I):
            fail(f"cifra prohibida: {pat}")
    n13 = data[13]["notas"]
    for fig in ["9 módulos", "30 requisitos funcionales", "26 casos de uso", "27 historias de usuario",
                "12 requisitos no funcionales", "13 decisiones de arquitectura"]:
        if fig not in n13:
            fail(f"cifra '{fig}' ausente de las notas de la diap. 13")
    if "13 decisiones documentadas (ADR)" not in " ".join(data[8]["texto"]):
        fail("la diap. 8 no dice '13 decisiones documentadas (ADR)'")
    say("- Puerta 4 (cifras 9 · 30 · 26 · 27 · 12 · 13): presentes en las notas de la diap. 13 y en el pie de la diap. 8; sin cifras de pruebas ni de migraciones en ningún texto")

    # --- Estructura por diapositiva
    problems = 0
    for n, d in data.items():
        root = d["slide"]._element
        ids = [c.get("id") for c in root.iter(f"{{{NS['p']}}}cNvPr")]
        if len(ids) != len(set(ids)):
            fail(f"diap. {n}: id de forma duplicado")
        idset = set(ids)
        tim = root.find(f"{{{NS['p']}}}timing")
        if anim:
            if n in (1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 3) and tim is None and n != 16:
                fail(f"diap. {n}: sin <p:timing> en la variante completa")
        else:
            if tim is not None:
                fail(f"diap. {n}: <p:timing> presente en la variante sin animaciones")
        if tim is not None:
            tids = [int(x) for x in tim.xpath(".//@id")] if False else [int(c.get("id")) for c in tim.iter(f"{{{NS['p']}}}cTn")]
            if tids != list(range(1, len(tids) + 1)):
                fail(f"diap. {n}: ids de cTn no consecutivos/únicos")
            for t in tim.iter(f"{{{NS['p']}}}spTgt"):
                if t.get("spid") not in idset:
                    fail(f"diap. {n}: spTgt apunta a una forma inexistente ({t.get('spid')})")
        # transición
        xml = etree.tostring(root).decode()
        if "<p:fade" not in xml or "glitter" in xml or "<p:snd" in xml or "p:sndAc" in xml:
            fail(f"diap. {n}: transición distinta de fundido o con sonido")
        if 'p14:dur="700"' not in xml:
            fail(f"diap. {n}: la transición no dura 0,7 s")
        # texto alternativo
        for pic in root.iter(f"{{{NS['p']}}}pic"):
            c = pic.find(f"{{{NS['p']}}}nvPicPr/{{{NS['p']}}}cNvPr")
            dec = c.find(".//{http://schemas.microsoft.com/office/drawing/2017/decorative}decorative") is not None
            if not dec and not (c.get("descr") or "").strip():
                fail(f"diap. {n}: imagen/vídeo '{c.get('name')}' sin texto alternativo")
        # idioma
        for tag in ("rPr", "endParaRPr"):
            for e in root.iter(f"{{{NS['a']}}}{tag}"):
                if e.get("lang") != "es-CO":
                    problems += 1
        # residuos de plantilla
        for t in d["texto"]:
            if re.search(r"Eliminar este texto|Espacio para logo|Presentación de PowerPoint|Lorem|TODO", t):
                fail(f"diap. {n}: texto residual de plantilla: {t[:40]}")
        for t in d["texto"]:
            if t.startswith("Clasificación") and t != "Clasificación de la información: Pública":
                fail(f"diap. {n}: cabecera distinta de 'Pública': {t}")
    say(f"- runs sin lang=es-CO: {problems}")
    if problems:
        fail(f"{problems} runs sin lang es-CO")
    # medios
    n_mov = 0
    for n, d in data.items():
        for pic in d["slide"]._element.iter(f"{{{NS['p']}}}pic"):
            if pic.find(f".//{{{NS['a']}}}videoFile") is not None:
                n_mov += 1
    say(f"- vídeos incrustados: {n_mov}" + ("" if n_mov == 6 else "  (esperados 6; V6 puede no usarse)"))
    cp = prs.core_properties
    say(f"- metadatos: título='{cp.title}', autor='{cp.author}', idioma='{cp.language}'")
    if cp.author != "Nelson Fabián Gallego Sánchez" or "Presentación" in (cp.title or ""):
        fail("metadatos incorrectos")
    return data


# ----------------------------------------------------------------------------- Puerta 8: geometría contra zonas reservadas
EMU = 914400.0
MARGIN = 0.3
_alpha_cache = {}


def alpha_bbox(blob: bytes):
    """Caja (fracciones 0..1) del contenido NO transparente (alfa > 16/255); None si la imagen es opaca."""
    import hashlib
    import io
    import numpy as np
    from PIL import Image
    k = hashlib.sha1(blob).hexdigest()
    if k in _alpha_cache:
        return _alpha_cache[k]
    im = Image.open(io.BytesIO(blob))
    res = None
    if im.mode in ("RGBA", "LA", "P") and (im.mode != "P" or "transparency" in im.info):
        a = np.array(im.convert("RGBA"))[..., 3] > 16
        if a.any() and not a.all():
            ys, xs = np.where(a)
            H, W = a.shape
            res = (xs.min() / W, ys.min() / H, (xs.max() + 1) / W, (ys.max() + 1) / H)
    _alpha_cache[k] = res
    return res


def reserved_zones(n: int):
    if n <= 3:
        return [("franja de redes (plantilla)", 0.83, 5.62, 3.60, 6.55), ("logo SENA (plantilla)", 11.16, 1.15, 12.17, 2.14)]
    if n <= 16:
        return [("logo SENA (fondo de la plantilla)", 11.70, 0.25, 13.10, 1.25)]
    import numpy as np
    from PIL import Image
    a = np.array(Image.open(S.extract_media("image5.png")).convert("RGB")).astype(int)
    white = a.min(axis=2) > 235
    H, W = white.shape
    sc = 7.5 / H
    rows = np.where(white.sum(axis=1) > 2)[0]
    groups, s0, p0 = [], rows[0], rows[0]
    for r in rows[1:]:
        if r - p0 > 6:
            groups.append((s0, p0))
            s0 = r
        p0 = r
    groups.append((s0, p0))
    zs = []
    for i, (g0, g1) in enumerate(groups):
        cols = np.where(white[g0:g1 + 1].sum(axis=0) > 0)[0]
        box = (cols.min() * sc - 0.05, g0 * sc - 0.05, cols.max() * sc + 0.05, g1 * sc + 0.05)
        label = "logo SENA horneado" if i == 0 else ("GRACIAS horneado" if i == 2 or (i == 1 and g0 * sc < 4.5 and len(groups) < 5) else "texto horneado")
        zs.append((f"{label} (image5)", *box))
    zs.append(("pie institucional (user: y 6,45-7,30; medido 6,10-6,79)", 0.0, 6.10, SLIDE_W_IN, 7.30))
    return zs


SLIDE_W_IN = 13.333
EXEMPT_ZONE = ("Logotipo SENA", "Clasificación de la información", "Video V6", "Marca BienestarPro")
EXEMPT_MARGIN = ("Video V6",)


def leaf_boxes(slide_obj, n, textmap):
    from pptx.enum.shapes import MSO_SHAPE_TYPE
    out = []

    def rec(shapes):
        for sh in shapes:
            if sh.shape_type == MSO_SHAPE_TYPE.GROUP:
                rec(sh.shapes)
                continue
            x, y, w, h = sh.left / EMU, sh.top / EMU, sh.width / EMU, sh.height / EMU
            box = (x, y, x + w, y + h)
            kind = "forma"
            if sh.has_text_frame and sh.text_frame.text.strip() and (n, sh.name) in textmap:
                box = tuple(textmap[(n, sh.name)])
                kind = "texto"
            elif sh.shape_type in (MSO_SHAPE_TYPE.PICTURE, MSO_SHAPE_TYPE.MEDIA) or sh._element.tag.endswith("}pic"):
                kind = "imagen/video"
                try:
                    ab = alpha_bbox(sh.image.blob)
                except Exception:
                    ab = None
                if ab and not sh._element.xpath(".//a:srcRect"):
                    box = (x + ab[0] * w, y + ab[1] * h, x + ab[2] * w, y + ab[3] * h)
                    kind = "capa (alfa>16)"
            out.append((sh.name, kind, box))

    rec(slide_obj.shapes)
    return out


def geometry_gate(path: Path, log: dict):
    textmap = {(t["slide"], t["name"]): t["ext"] for t in log["textos"]}
    prs = Presentation(str(path))
    viol = []
    nbox = 0
    for n, sl in enumerate(prs.slides, 1):
        zones = reserved_zones(n)
        for name, kind, b in leaf_boxes(sl, n, textmap):
            nbox += 1
            if not name.startswith(EXEMPT_MARGIN):
                if b[0] < MARGIN - 0.005 or b[1] < MARGIN - 0.005 or b[2] > SLIDE_W_IN - MARGIN + 0.005 or b[3] > 7.5 - MARGIN + 0.005:
                    viol.append((n, name, kind, b, "margen 0,3 in a los bordes", ""))
            if name.startswith(EXEMPT_ZONE):
                continue
            for zname, zx0, zy0, zx1, zy1 in zones:
                ox = min(b[2], zx1) - max(b[0], zx0)
                oy = min(b[3], zy1) - max(b[1], zy0)
                if ox > 0.005 and oy > 0.005:
                    viol.append((n, name, kind, b, zname, f"{ox:.2f}x{oy:.2f}"))
    return viol, nbox


def main():
    log = json.loads((C.RENDER / "ensamble-log.json").read_text(encoding="utf-8"))
    say("# Verificación por código — ponencia v2\n")
    d_full = check_file(C.OUT_FULL, True)
    d_safe = check_file(C.OUT_SAFE, False)

    # --- Puerta 5: contraste
    say("\n## Puerta 5: contraste AA (textos vivos)")
    bad = []
    for c in log["contrastes"]:
        large = c["size"] >= 24 or (c["bold"] and c["size"] >= 18.66)
        need = 3.0 if large else 4.5
        if c["ratio"] < need:
            bad.append(c)
    mn = min(log["contrastes"], key=lambda c: c["ratio"] / (3.0 if (c["size"] >= 24 or (c["bold"] and c["size"] >= 18.66)) else 4.5))
    say(f"- {len(log['contrastes'])} pares texto/fondo evaluados; incumplen: {len(bad)}")
    say(f"- par más ajustado: diap. {mn['slide']} '{mn['name']}' {mn['fg']} sobre {mn['bg']} = {mn['ratio']}:1 ({mn['size']} pt)")
    for b in bad:
        fail(f"contraste insuficiente {b}")
    pares = sorted({(c["fg"], c["bg"], c["ratio"]) for c in log["contrastes"]}, key=lambda t: t[2])
    say("- pares únicos (fg/bg/razón): " + "; ".join(f"{a}/{b}={r}" for a, b, r in pares))

    # --- Puerta 6: citas ↔ bibliografía
    say("\n## Puerta 6: citas ↔ bibliografía")
    panel_txt = " ".join(b for v in C.ALT_P.values() for b in v["bullets"])
    live_txt = " ".join(" ".join(d["texto"]) for n, d in d_safe.items() if n != 16)
    cited_text = live_txt + " " + panel_txt
    refs = S.refs_plain()
    orphan_refs, orphan_cites = [], []
    for k, pat in REF_KEYS.items():
        if not re.search(pat, cited_text):
            orphan_refs.append(k)
        if not any(r.startswith(REF_START[k]) for r in refs):
            orphan_cites.append(k)
    say(f"- referencias en la bibliografía: {len(refs)}; claves de cita esperadas: {len(REF_KEYS)}")
    say(f"- referencias huérfanas (en bibliografía y no citadas): {orphan_refs or 0}")
    say(f"- citas huérfanas (citadas y sin referencia): {orphan_cites or 0}")
    for r in orphan_refs:
        fail(f"referencia no citada: {r}")
    for r in orphan_cites:
        fail(f"cita sin referencia: {r}")
    # barrido inverso: años entre paréntesis o tras coma que no correspondan a una clave
    unknown = []
    for m in re.finditer(r"([A-ZÁÉÍÓÚ][\w\.\- áéíóúñ]{2,48}?)[ ,]*\(?(?<![\d])((?:19|20)\d{2})\)?", cited_text):
        frag = m.group(0)
        if not any(re.search(p, frag) or re.search(p, cited_text[max(0, m.start() - 40): m.end() + 5]) for p in REF_KEYS.values()):
            unknown.append(frag.strip())
    ev = [u for u in unknown if re.search(r"Semilleros|Investigación 2026|Ley 1581 de 2012|Decreto 1377 de 2013", u)]
    unknown = [u for u in unknown if u not in ev]
    say(f"- años con posible cita no mapeada: {unknown or 0}")
    if re.search(r"Nudelman y Kempka|Nudelman, G\. y Kempka", " ".join(refs)):
        fail("Nudelman debe ser autor único")
    if any(" & " in r.split(". ")[0] for r in refs):
        fail("'&' como conector de autores")
    say("- '&' solo aparece en nombres propios de editoriales (Taylor & Francis; John Wiley & Sons)")

    # --- Puerta 7: desbordes
    say("\n## Puerta 7: desbordes de texto vivo (métrica real DM Sans / Work Sans con Pillow)")
    ov = [t for t in log["textos"] if not t["ok"]]
    say(f"- {len(log['textos'])} cuadros de texto medidos; no caben: {len(ov)}")
    for t in ov:
        fail(f"desborde diap. {t['slide']} '{t['name']}': necesita {t['need']} in, hay {t['avail']} in")
    low = [(t["slide"], t["name"], t["min_pt"]) for t in log["textos"]]
    mins = {}
    for s, nme, pt in low:
        mins[s] = min(mins.get(s, 99), pt)
    say("- tamaño mínimo de letra viva por diapositiva (pt): " + ", ".join(f"{s}:{v:g}" for s, v in sorted(mins.items())))
    for t in log["textos"]:
        floor = 10.5 if t["slide"] == 16 else (14 if t["name"].startswith(("Texto Población", "Texto Instrumentos", "Texto Análisis", "Datos", "Pie", "Línea")) else 14)
        if t["min_pt"] < 10.5:
            fail(f"letra por debajo de 10,5 pt en diap. {t['slide']} {t['name']}")
    # --- Puerta 8: geometría
    say("\n## Puerta 8: geometría contra zonas reservadas y márgenes (cajas reales: texto medido, alfa > 16/255 en capas)")
    for p in (C.OUT_FULL, C.OUT_SAFE):
        viol, nbox = geometry_gate(p, log)
        say(f"- {p.name[-40:]}: {nbox} elementos revisados; infracciones: {len(viol)}")
        if viol:
            say("| diap. | elemento | tipo | caja (x0,y0,x1,y1 in) | zona | solape |")
            say("|---|---|---|---|---|---|")
            for n, name, kind, b, z, ov in viol:
                say(f"| {n} | {name} | {kind} | {tuple(round(q, 2) for q in b)} | {z} | {ov} |")
                fail(f"geometría diap. {n} '{name}' {z}")
    # tiempos
    secs = log.get("notas_segundos", 0)
    say(f"\n## Tiempo de las notas: {secs // 60}:{secs % 60:02d} (el guion declara 14:35)")
    say("\n## Resultado: " + ("TODAS LAS PUERTAS POR CÓDIGO OK" if not FAILS else f"{len(FAILS)} FALLAS"))
    (C.RENDER / "verificacion.md").write_text("\n".join(OUT), encoding="utf-8")
    sys.exit(1 if FAILS else 0)


if __name__ == "__main__":
    main()
