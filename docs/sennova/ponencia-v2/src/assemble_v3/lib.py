#!/usr/bin/env python3
"""Ensamblador v3 — aplica los cambios de la líder del semillero SOBRE el archivo del autor.

Punto de partida (nunca se regenera desde cero):
    docs/sennova/ponencia-v2/build/usuario/BASE-usuario-ajustada-20261027.pptx
Es la copia exacta de «Ponencia ... (SENA GC-F-004 v2) (sin animaciones).pptx» tal como el
autor lo ajustó: 18 diapositivas, sus textos, sus posiciones y sus animaciones.

Cambios aplicados (los 13 de la líder + los que se derivan de ellos):
  1. Texto justificado en TODO el texto vivo (el autor ya lo hizo en algunas formas; aquí se
     completa en todas) y en los paneles nuevos (ya justificados en build).
  2. Cursiva en el contenido entre paréntesis, en texto vivo y paneles; excepción: Bibliografía.
  3. Estilo y colores iguales: fuera el cian y el fondo navy de la IA Local; la tarjeta «IA Local»
     del panel de módulos deja de ser especial y pierde la etiqueta «Nuevo».
  4. «Semillero SENNOVA» → «Semillero E-QUID».
  5. Objetivo general: «Desarrollar» (no «Desarrollar y entregar») y «… IA Local que permita la
     consulta y conocimiento institucional».
  6. Objetivos específicos: 2 y 3 unificados, el 6 eliminado, el 5 reformulado como piloto.
     (Ajuste posterior del autor del 2026-10-27: fuera el objetivo de validación y
     abrevia el 2; quedan cuatro en rejilla 2×2.)
  7. Justificación · Técnica: «…, con aislamiento de datos (RLS) si se llega a aplicar a otros
     centros de formación y automatización 100 % en código».
  8. Marco teórico: fuera «; SENA (2022)»; «SENA (2026)» → «PETIC SENA (2023-2026)»; se añaden el
     Reglamento del Aprendiz (Acuerdo 9 de 2024) y el CONPES 4144 de 2025.
  9. Metodología rehecha: tipo, método, enfoque, técnicas de recolección por pasos, análisis y muestra.
 10. Diapositiva 8 «Diagnóstico inicial»: video V7 + panel P8 + subtítulo.
 11. Resultados parciales: «Plataforma amigable para todos» y la IA Local «en desarrollo».
 12. Impactos parciales: Académico (problema interna del CCYT), Social (+alfabetización digital),
     «Técnico» → «Tecnológico».
 13. Conclusiones parciales: sin «Registrar el software (DNDA)»; entra «Mejora continua».

Salidas (raíz del repo):
    Ponencia - Encuentro de Investigación 2026 | BienestarPro (SENA GC-F-004 v3).pptx
    Ponencia - Encuentro de Investigación 2026 | BienestarPro (SENA GC-F-004 v3) (sin animaciones).pptx
"""
from __future__ import annotations

import json
import re
import shutil
import zipfile
from pathlib import Path

from lxml import etree

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[4]
BASE = ROOT / "docs/sennova/ponencia-v2/build"
PANELS = BASE / "panels"
VIDEO = BASE / "video"
SRC = ROOT / "docs/sennova/ponencia-v2/src"
OUT_DIR = ROOT

NS = {
    "p": "http://schemas.openxmlformats.org/presentationml/2006/main",
    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "p14": "http://schemas.microsoft.com/office/powerpoint/2010/main",
    "mc": "http://schemas.openxmlformats.org/markup-compatibility/2006",
    "rel": "http://schemas.openxmlformats.org/package/2006/relationships",
    "ct": "http://schemas.openxmlformats.org/package/2006/content-types",
}
P = "{%s}" % NS["p"]
A = "{%s}" % NS["a"]
R = "{%s}" % NS["r"]
EMU = 914400

# Mapa de diapositivas del archivo del autor (18) → contenido
SL = {
    1: "portada", 2: "introduccion", 3: "problema", 4: "objetivos", 5: "justificacion",
    6: "marco", 7: "metodologia", 8: "diagnostico", 9: "arquitectura", 10: "modulos",
    11: "ia-local", 12: "rag", 13: "ux", 14: "resultados", 15: "impactos",
    16: "conclusiones", 17: "bibliografia", 18: "cierre",
}

# Qué panel va en qué diapositiva del autor (por id de capa del panel)
PANEL_SLIDE = {
    4: "P4", 5: "P5", 6: "P6", 7: "P7", 8: "P8", 10: "P9", 11: "P10",
    12: "P11", 13: "P12", 14: "P13", 15: "P14", 16: "P15",
}
# Qué video va en qué diapositiva del autor
VIDEO_SLIDE = {1: "V1-hero-portada", 2: "V2-caos-a-sistema", 9: "V3-arquitectura-flujo",
               11: "V4-ia-local-demo", 14: "V5-cifras", 18: "V6-cierre"}


# ----------------------------------------------------------------------------- utilidades
def q(tag: str) -> str:
    pre, name = tag.split(":")
    return "{%s}%s" % (NS[pre], name)


def load_alt() -> dict[str, dict[str, str]]:
    txt = (SRC / "panels/ALT-TEXTOS.md").read_text(encoding="utf8")
    out: dict[str, dict[str, str]] = {}
    for b in re.split(r"(?m)^## ", txt)[1:]:
        head = b.split("\n", 1)[0]
        m = re.match(r"(P\d+)\s+—\s+(P[\w-]+)\.png", head)
        if not m:
            continue
        pid = m.group(1)
        ma = re.search(r"\*\*Texto alternativo\*\*\s*\n(.*?)(?=\n\*\*|$)", b, re.S)
        mt = re.search(r"\*\*Texto íntegro del panel[^)]*\)\s*\n(.*?)(?=\n## |\Z)", b, re.S)
        out[pid] = {
            "alt": re.sub(r"\s+", " ", ma.group(1)).strip() if ma else "",
            "texto": mt.group(1).strip() if mt else "",
        }
    return out


def load_extra_notes() -> dict[str, list[str]]:
    """Textos que solo van en las notas (columna «Aporta» del marco, apoyo de metodología)."""
    txt = (SRC / "panels/ALT-TEXTOS.md").read_text(encoding="utf8")
    out: dict[str, list[str]] = {}
    for b in re.split(r"(?m)^### ", txt)[1:]:
        head = b.split("\n", 1)[0]
        m = re.match(r"(P\d+)\s+—\s+(.*)", head)
        if not m:
            continue
        items = [l[2:] for l in b.splitlines() if l.startswith("- ")]
        out[m.group(1)] = items
    return out


# ----------------------------------------------------------------------------- texto
def runs_of(p):
    return p.findall(q("a:r"))


def para_text(p) -> str:
    return "".join((r.find(q("a:t")).text or "") for r in runs_of(p))


def set_paragraph(p, segments: list[tuple[str, dict]]):
    """segments: [(texto, {italic, bold, size, color, font})] — reemplaza los runs del párrafo.
    El esquema exige el orden pPr → (r|br|fld)* → endParaRPr: los runs nuevos se insertan
    antes del endParaRPr, no al final."""
    base = None
    first = p.find(q("a:r"))
    if first is not None:
        rpr = first.find(q("a:rPr"))
        if rpr is not None:
            base = etree.fromstring(etree.tostring(rpr))
    for r in p.findall(q("a:r")):
        p.remove(r)
    end = p.find(q("a:endParaRPr"))
    for text, opts in segments:
        r = etree.Element(q("a:r"))
        rpr = etree.fromstring(etree.tostring(base)) if base is not None else etree.Element(q("a:rPr"))
        rpr.set("lang", "es-CO")
        if "italic" in opts:
            rpr.set("i", "1" if opts["italic"] else "0")
        if "bold" in opts:
            rpr.set("b", "1" if opts["bold"] else "0")
        if "size" in opts:
            rpr.set("sz", str(int(opts["size"] * 100)))
        if "color" in opts:
            fill = rpr.find(q("a:solidFill"))
            if fill is None:
                fill = etree.Element(q("a:solidFill"))
                rpr.insert(0, fill)
            for c in list(fill):
                fill.remove(c)
            clr = etree.SubElement(fill, q("a:srgbClr"))
            clr.set("val", opts["color"])
        if "font" in opts:
            for tag in ("a:latin", "a:ea"):
                el = rpr.find(q(tag))
                if el is None:
                    el = etree.SubElement(rpr, q(tag))
                el.set("typeface", opts["font"])
        r.append(rpr)
        t = etree.SubElement(r, q("a:t"))
        t.text = text
        if end is not None:
            end.addprevious(r)
        else:
            p.append(r)


def set_align(p, align: str):
    ppr = p.find(q("a:pPr"))
    if ppr is None:
        ppr = etree.Element(q("a:pPr"))
        p.insert(0, ppr)
    ppr.set("algn", align)


def italicise_parentheses(root):
    """Cursiva en el contenido de los paréntesis; los paréntesis quedan en redonda.
    Es el criterio del autor (ejemplo: «(PWA)» con PWA en cursiva)."""
    changed = 0
    for p in root.iter(q("a:p")):
        rs = runs_of(p)
        if not rs:
            continue
        full = "".join(para_text(r) for r in [p])
        if "(" not in full and ")" not in full:
            continue
        new: list[tuple[str, dict]] = []
        for r in rs:
            txt = r.find(q("a:t")).text or ""
            rpr = r.find(q("a:rPr"))
            opts: dict = {}
            if rpr is not None:
                if rpr.get("i") == "1":
                    opts["italic"] = True
                if rpr.get("b") == "1":
                    opts["bold"] = True
                if rpr.get("sz"):
                    opts["size"] = int(rpr.get("sz")) / 100
                fill = rpr.find(q("a:solidFill"))
                if fill is not None:
                    c = fill.find(q("a:srgbClr"))
                    if c is not None:
                        opts["color"] = c.get("val")
                lat = rpr.find(q("a:latin"))
                if lat is not None:
                    opts["font"] = lat.get("typeface")
            buf, buf_ital, depth = "", False, 0
            for ch in txt:
                if ch == "(":
                    if buf:
                        new.append((buf, {**opts, **({"italic": True} if buf_ital else {})}))
                        buf = ""
                    new.append(("(", {**opts, "italic": False}))
                    depth += 1
                    buf_ital = True
                    continue
                if ch == ")":
                    if buf:
                        new.append((buf, {**opts, "italic": True}))
                        buf = ""
                    new.append((")", {**opts, "italic": False}))
                    depth = max(0, depth - 1)
                    buf_ital = depth > 0
                    continue
                if not buf:
                    buf_ital = depth > 0
                buf += ch
            if buf:
                new.append((buf, {**opts, **({"italic": True} if buf_ital else {})}))
        if any(o.get("italic") for _, o in new):
            changed += 1
        set_paragraph(p, new)
    return changed


def justify_all(root):
    n = 0
    for p in root.iter(q("a:p")):
        if para_text(p).strip():
            set_align(p, "just")
            n += 1
    return n


def shape_by_name(root, name: str):
    for sp in root.iter(q("p:sp")):
        cn = sp.find(".//" + q("p:cNvPr"))
        if cn is not None and cn.get("name", "").strip() == name.strip():
            return sp
    return None


def find_pic(root, pattern: str):
    rx = re.compile(pattern)
    for pic in root.iter(q("p:pic")):
        cn = pic.find(".//" + q("p:cNvPr"))
        if cn is not None and rx.search(cn.get("name", "")):
            return pic
    return None


def all_pics(root):
    return list(root.iter(q("p:pic")))


def set_pos(pic, x: float, y: float, w: float, h: float):
    xfrm = pic.find(q("p:spPr") + "/" + q("a:xfrm"))
    off, ext = xfrm.find(q("a:off")), xfrm.find(q("a:ext"))
    off.set("x", str(int(x * EMU)))
    off.set("y", str(int(y * EMU)))
    ext.set("cx", str(int(w * EMU)))
    ext.set("cy", str(int(h * EMU)))


def get_pos(pic):
    xfrm = pic.find(q("p:spPr") + "/" + q("a:xfrm"))
    off, ext = xfrm.find(q("a:off")), xfrm.find(q("a:ext"))
    return (int(off.get("x")) / EMU, int(off.get("y")) / EMU,
            int(ext.get("cx")) / EMU, int(ext.get("cy")) / EMU)


def set_descr(pic, text: str):
    cn = pic.find(".//" + q("p:cNvPr"))
    cn.set("descr", text)
    cn.set("title", (text[:80] if text else ""))


def set_pic_name(pic, name: str):
    pic.find(".//" + q("p:cNvPr")).set("name", name)


# ----------------------------------------------------------------------------- paquete
class Pkg:
    def __init__(self, src: Path, work: Path):
        self.work = work
        if work.exists():
            shutil.rmtree(work)
        work.mkdir(parents=True)
        with zipfile.ZipFile(src) as z:
            z.extractall(work)
        self.slides: dict[int, etree._Element] = {}
        self.rels: dict[int, etree._Element] = {}
        self.notes: dict[int, etree._Element] = {}
        self.notes_rels: dict[int, etree._Element] = {}
        self.ct = etree.parse(str(work / "[Content_Types].xml")).getroot()
        for n in range(1, 19):
            self.slides[n] = etree.parse(str(work / f"ppt/slides/slide{n}.xml")).getroot()
            self.rels[n] = etree.parse(str(work / f"ppt/slides/_rels/slide{n}.xml.rels")).getroot()
            np = work / f"ppt/notesSlides/notesSlide{n}.xml"
            if np.exists():
                self.notes[n] = etree.parse(str(np)).getroot()
                self.notes_rels[n] = etree.parse(str(work / f"ppt/notesSlides/_rels/notesSlide{n}.xml.rels")).getroot()

    # -- medios
    def add_media(self, path: Path, slide_no: int, ext: str | None = None) -> str:
        ext = ext or path.suffix.lstrip(".")
        name = f"v3_{slide_no:02d}_{path.stem}.{ext}"
        (self.work / "ppt/media" / name).write_bytes(path.read_bytes())
        if not any(d.get("Extension") == ext for d in self.ct.findall(q("ct:Default"))):
            d = etree.Element(q("ct:Default"))
            d.set("Extension", ext)
            d.set("ContentType", {"png": "image/png", "mp4": "video/mp4",
                                  "jpeg": "image/jpeg", "jpg": "image/jpeg"}[ext])
            # el esquema exige todos los Default antes de los Override
            last_default = None
            for child in self.ct:
                if child.tag == q("ct:Default"):
                    last_default = child
            if last_default is not None:
                last_default.addnext(d)
            else:
                self.ct.insert(0, d)
        return name

    def rel_target(self, slide_no: int, target: str, rtype: str | None = None) -> str:
        rels = self.rels[slide_no]
        for r in rels:
            if r.get("Target") == target:
                return r.get("Id")
        rid = f"rIdV3{len(rels) + 10}"
        r = etree.SubElement(rels, q("rel:Relationship"))
        r.set("Id", rid)
        r.set("Type", rtype or "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image")
        r.set("Target", target)
        return rid

    def drop_unused_media(self):
        """Elimina los medios que dejó de usar alguna forma (los videos y pósteres viejos del
        autor) y las relaciones que apuntan a ellos. Evita 4 MB de archivos muertos."""
        usados = set()
        for n, root in self.slides.items():
            for e in root.iter():
                for attr in (R + "embed", R + "link"):
                    v = e.get(attr)
                    if v:
                        usados.add((n, v))
        # ids vivos por diapositiva (los que se usan desde el XML de la diapositiva)
        for n in range(1, 19):
            rels = self.rels[n]
            for r in list(rels):
                rid, target = r.get("Id"), r.get("Target")
                if (n, rid) in usados:
                    continue
                if target.startswith("../media/"):
                    name = target.split("/")[-1]
                    f = self.work / "ppt/media" / name
                    if f.exists():
                        f.unlink()
                    rels.remove(r)
        # los Override de Content_Types de partes que ya no existen
        vivos = {f"/{p.relative_to(self.work).as_posix()}" for p in self.work.rglob("*") if p.is_file()}
        for o in list(self.ct.findall(q("ct:Override"))):
            if o.get("PartName") not in vivos:
                self.ct.remove(o)

    def swap_pic_image(self, slide_no: int, pic, png: Path):
        name = self.add_media(png, slide_no)
        rid = self.rel_target(slide_no, f"../media/{name}")
        blip = pic.find(".//" + q("a:blip"))
        blip.set(R + "embed", rid)
        return name

    def write(self, out: Path):
        """Vuelca a disco los XML modificados en memoria y empaqueta el .pptx."""
        out.parent.mkdir(parents=True, exist_ok=True)
        ser = lambda el: etree.tostring(el, xml_declaration=True, encoding="UTF-8", standalone=True)
        for n, root in self.slides.items():
            (self.work / f"ppt/slides/slide{n}.xml").write_bytes(ser(root))
        for n, root in self.rels.items():
            (self.work / f"ppt/slides/_rels/slide{n}.xml.rels").write_bytes(ser(root))
        for n, root in self.notes.items():
            (self.work / f"ppt/notesSlides/notesSlide{n}.xml").write_bytes(ser(root))
        for n, root in self.notes_rels.items():
            (self.work / f"ppt/notesSlides/_rels/notesSlide{n}.xml.rels").write_bytes(ser(root))
        (self.work / "[Content_Types].xml").write_bytes(ser(self.ct))
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
            for path in sorted(self.work.rglob("*")):
                if path.is_file():
                    z.write(path, path.relative_to(self.work).as_posix())


# ----------------------------------------------------------------------------- temporización
def fade_timing(spids: list[int], dur: int = 600):
    """Reproduce el patrón del autor: fundido (preset 10), 600 ms, un clic por elemento y
    withEffect para los siguientes."""
    if not spids:
        return None
    timing = etree.Element(q("p:timing"))
    tn = etree.SubElement(timing, q("p:tnLst"))
    par0 = etree.SubElement(tn, q("p:par"))
    root = etree.SubElement(par0, q("p:cTn"))
    root.set("id", "9000"); root.set("dur", "indefinite")
    root.set("restart", "never"); root.set("nodeType", "tmRoot")
    ch = etree.SubElement(root, q("p:childTnLst"))
    seq = etree.SubElement(ch, q("p:seq"))
    seqc = etree.SubElement(seq, q("p:cTn"))
    seqc.set("id", "9001"); seqc.set("dur", "indefinite"); seqc.set("nodeType", "mainSeq")
    seqch = etree.SubElement(seqc, q("p:childTnLst"))
    ctr = [9010]

    def nid():
        ctr[0] += 1
        return str(ctr[0])

    for i, spid in enumerate(spids):
        outer = etree.SubElement(seqch, q("p:par"))
        oc = etree.SubElement(outer, q("p:cTn"))
        oc.set("id", nid()); oc.set("fill", "hold")
        st = etree.SubElement(oc, q("p:stCondLst"))
        c = etree.SubElement(st, q("p:cond")); c.set("delay", "indefinite")
        och = etree.SubElement(oc, q("p:childTnLst"))
        mid = etree.SubElement(och, q("p:par"))
        mc = etree.SubElement(mid, q("p:cTn"))
        mc.set("id", nid()); mc.set("fill", "hold")
        mst = etree.SubElement(mc, q("p:stCondLst"))
        mcond = etree.SubElement(mst, q("p:cond")); mcond.set("delay", "0")
        mch = etree.SubElement(mc, q("p:childTnLst"))
        eff = etree.SubElement(mch, q("p:par"))
        ec = etree.SubElement(eff, q("p:cTn"))
        ec.set("id", nid()); ec.set("presetID", "10"); ec.set("presetClass", "entr")
        ec.set("fill", "hold")
        ec.set("nodeType", "clickEffect" if i == 0 else "withEffect")
        est = etree.SubElement(ec, q("p:stCondLst"))
        econd = etree.SubElement(est, q("p:cond")); econd.set("delay", "0")
        ech = etree.SubElement(ec, q("p:childTnLst"))
        stt = etree.SubElement(ech, q("p:set"))
        beh = etree.SubElement(stt, q("p:cBhvr"))
        bt = etree.SubElement(beh, q("p:cTn"))
        bt.set("id", nid()); bt.set("dur", "0"); bt.set("fill", "hold")
        bst = etree.SubElement(bt, q("p:stCondLst"))
        bc = etree.SubElement(bst, q("p:cond")); bc.set("delay", "0")
        tgt = etree.SubElement(beh, q("p:tgtEl"))
        sp = etree.SubElement(tgt, q("p:spTgt")); sp.set("spid", str(spid))
        anl = etree.SubElement(beh, q("p:attrNameLst"))
        etree.SubElement(anl, q("p:attrName")).text = "style.visibility"
        to = etree.SubElement(stt, q("p:to"))
        etree.SubElement(to, q("p:strVal")).set("val", "visible")
        ae = etree.SubElement(ech, q("p:animEffect"))
        ae.set("transition", "in"); ae.set("filter", "fade")
        ab = etree.SubElement(ae, q("p:cBhvr")); ab.set("additive", "repl")
        at = etree.SubElement(ab, q("p:cTn")); at.set("id", nid()); at.set("dur", str(dur))
        atg = etree.SubElement(ab, q("p:tgtEl"))
        etree.SubElement(atg, q("p:spTgt")).set("spid", str(spid))
    prev = etree.SubElement(seq, q("p:prevCondLst"))
    pc = etree.SubElement(prev, q("p:cond")); pc.set("evt", "onPrev")
    etree.SubElement(etree.SubElement(pc, q("p:tgtEl")), q("p:sldTgt"))
    nxt = etree.SubElement(seq, q("p:nextCondLst"))
    nc = etree.SubElement(nxt, q("p:cond")); nc.set("evt", "onNext")
    etree.SubElement(etree.SubElement(nc, q("p:tgtEl")), q("p:sldTgt"))
    return timing


def media_timing(spid: int, loop: bool):
    """Reproducción automática del video al entrar en la diapositiva."""
    timing = etree.Element(q("p:timing"))
    tn = etree.SubElement(timing, q("p:tnLst"))
    par0 = etree.SubElement(tn, q("p:par"))
    root = etree.SubElement(par0, q("p:cTn"))
    root.set("id", "8000"); root.set("dur", "indefinite")
    root.set("restart", "never"); root.set("nodeType", "tmRoot")
    ch = etree.SubElement(root, q("p:childTnLst"))
    seq = etree.SubElement(ch, q("p:seq"))
    seq.set("concurrent", "1"); seq.set("nextAc", "seek")
    seqc = etree.SubElement(seq, q("p:cTn"))
    seqc.set("id", "8001"); seqc.set("dur", "indefinite"); seqc.set("nodeType", "mainSeq")
    seqch = etree.SubElement(seqc, q("p:childTnLst"))
    outer = etree.SubElement(seqch, q("p:par"))
    oc = etree.SubElement(outer, q("p:cTn")); oc.set("id", "8002"); oc.set("fill", "hold")
    st = etree.SubElement(oc, q("p:stCondLst"))
    c1 = etree.SubElement(st, q("p:cond")); c1.set("delay", "indefinite")
    c2 = etree.SubElement(st, q("p:cond")); c2.set("evt", "onBegin"); c2.set("delay", "0")
    etree.SubElement(c2, q("p:tn")).set("val", "8001")
    och = etree.SubElement(oc, q("p:childTnLst"))
    mid = etree.SubElement(och, q("p:par"))
    mc = etree.SubElement(mid, q("p:cTn")); mc.set("id", "8003"); mc.set("fill", "hold")
    mst = etree.SubElement(mc, q("p:stCondLst"))
    etree.SubElement(mst, q("p:cond")).set("delay", "0")
    mch = etree.SubElement(mc, q("p:childTnLst"))
    eff = etree.SubElement(mch, q("p:par"))
    ec = etree.SubElement(eff, q("p:cTn"))
    ec.set("id", "8004"); ec.set("presetID", "1"); ec.set("presetClass", "mediacall")
    ec.set("presetSubtype", "0"); ec.set("fill", "hold"); ec.set("nodeType", "afterEffect")
    est = etree.SubElement(ec, q("p:stCondLst"))
    etree.SubElement(est, q("p:cond")).set("delay", "0")
    ech = etree.SubElement(ec, q("p:childTnLst"))
    cmd = etree.SubElement(ech, q("p:cmd"))
    cmd.set("type", "call"); cmd.set("cmd", "playFrom(0.0)")
    beh = etree.SubElement(cmd, q("p:cBhvr"))
    bt = etree.SubElement(beh, q("p:cTn")); bt.set("id", "8005"); bt.set("dur", "1"); bt.set("fill", "hold")
    tgt = etree.SubElement(beh, q("p:tgtEl"))
    etree.SubElement(tgt, q("p:spTgt")).set("spid", str(spid))
    vid = etree.SubElement(seqch, q("p:video"))
    cmn = etree.SubElement(vid, q("p:cMediaNode"))
    cmn.set("vol", "0"); cmn.set("showWhenStopped", "1")
    ct = etree.SubElement(cmn, q("p:cTn"))
    if loop:
        ct.set("repeatCount", "indefinite")
    ct.set("fill", "hold"); ct.set("display", "0")
    cst = etree.SubElement(ct, q("p:stCondLst"))
    etree.SubElement(cst, q("p:cond")).set("delay", "indefinite")
    endc = etree.SubElement(ct, q("p:endCondLst"))
    ec2 = etree.SubElement(endc, q("p:cond")); ec2.set("evt", "onStopAudio"); ec2.set("delay", "0")
    etree.SubElement(etree.SubElement(ec2, q("p:tgtEl")), q("p:sldTgt"))
    vt = etree.SubElement(cmn, q("p:tgtEl"))
    etree.SubElement(vt, q("p:spTgt")).set("spid", str(spid))
    prev = etree.SubElement(seq, q("p:prevCondLst"))
    pc = etree.SubElement(prev, q("p:cond")); pc.set("evt", "onPrev"); pc.set("delay", "0")
    etree.SubElement(etree.SubElement(pc, q("p:tgtEl")), q("p:sldTgt"))
    nxt = etree.SubElement(seq, q("p:nextCondLst"))
    nc = etree.SubElement(nxt, q("p:cond")); nc.set("evt", "onNext"); nc.set("delay", "0")
    etree.SubElement(etree.SubElement(nc, q("p:tgtEl")), q("p:sldTgt"))
    return timing


def set_transition(root, dur: int = 800):
    for ac in root.findall(q("mc:AlternateContent")):
        root.remove(ac)
    ac = etree.SubElement(root, q("mc:AlternateContent"))
    ch = etree.SubElement(ac, q("mc:Choice")); ch.set("Requires", "p14")
    tr = etree.SubElement(ch, q("p:transition"))
    tr.set("spd", "med"); tr.set(q("p14:dur"), str(dur))
    etree.SubElement(tr, q("p:fade"))
    fb = etree.SubElement(ac, q("mc:Fallback"))
    tr2 = etree.SubElement(fb, q("p:transition")); tr2.set("spd", "med")
    etree.SubElement(tr2, q("p:fade"))
    root.remove(ac)
    root.append(ac)
