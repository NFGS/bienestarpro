#!/usr/bin/env python3
"""Ensamblado v3: aplica los cambios de la líder del semillero SOBRE el archivo del autor.

Punto de partida: build/usuario/BASE-usuario-ajustada-20261027.pptx (copia exacta del
archivo que el autor ajustó a mano: 18 diapositivas, sus textos, sus animaciones y sus
posiciones). NO se regenera desde cero: se edita esa copia.

Qué hace:
  1. Sustituye cada capa de panel por la nueva (mismo `spid` cuando el id de capa no cambió,
     para no romper las animaciones del autor).
  2. Aplica los cambios de texto vivo (títulos, objetivo general, notas, cursivas).
  3. Reemplaza los videos por los nuevos (mismo nombre de medio, así no hay que rehacer rels).
  4. Inserta la diapositiva 8 (Diagnóstico inicial) con su video y su panel.
  5. Reescribe la bibliografía (entradas nuevas, cuJradas, sin huérfanas).
  6. Ajusta el fondo de las diapositivas 11 y 12 (de navy a la onda clara) y el logo.

Salida: los dos .pptx en la raíz del repo (con y sin animaciones de panel).
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

from lxml import etree

ROOT = Path(__file__).resolve().parents[4]
BUILD = ROOT / "docs/sennova/ponencia-v2/build"
SRC = ROOT / "docs/sennova/ponencia-v2/src"
PANELS = BUILD / "panels"
VIDEO = BUILD / "video"
WORK = Path("/tmp/opencode/ponencia-v3/work")
OUT_NAME = "Ponencia - Encuentro de Investigación 2026 | BienestarPro (SENA GC-F-004 v4).pptx"
OUT_NAME_FLAT = "Ponencia - Encuentro de Investigación 2026 | BienestarPro (SENA GC-F-004 v4) (sin animaciones).pptx"

NS = {
    "p": "http://schemas.openxmlformats.org/presentationml/2006/main",
    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "p14": "http://schemas.microsoft.com/office/powerpoint/2010/main",
    "mc": "http://schemas.openxmlformats.org/markup-compatibility/2006",
    "rel": "http://schemas.openxmlformats.org/package/2006/relationships",
}
P = "{%s}" % NS["p"]
A = "{%s}" % NS["a"]
R = "{%s}" % NS["r"]
EMU = 914400


# --------------------------------------------------------------------------- utilidades
def q(tag: str) -> str:
    return "{%s}%s" % (NS[tag.split(":")[0]], tag.split(":")[1])


def load_alt_textos() -> dict[str, dict[str, str]]:
    """Parsea ALT-TEXTOS.md → {panel: {alt, texto}}."""
    txt = (SRC / "panels/ALT-TEXTOS.md").read_text(encoding="utf8")
    out: dict[str, dict[str, str]] = {}
    blocks = re.split(r"(?m)^## ", txt)
    for b in blocks[1:]:
        head = b.split("\n", 1)[0]
        m = re.match(r"(P\d+)\s+—\s+(P[\w-]+)\.png", head)
        if not m:
            continue
        pid = m.group(1)
        alt = ""
        integro = ""
        ma = re.search(r"\*\*Texto alternativo\*\*\s*\n(.*?)(?=\n\*\*|$)", b, re.S)
        if ma:
            alt = re.sub(r"\s+", " ", ma.group(1)).strip()
        mt = re.search(r"\*\*Texto íntegro del panel[^)]*\)\s*\n(.*?)(?=\n## |\Z)", b, re.S)
        if mt:
            integro = mt.group(1).strip()
        out[pid] = {"alt": alt, "texto": integro}
    return out


def read_layers(pid: str) -> dict:
    p = PANELS / pid / "layers.json"
    return json.loads(p.read_text(encoding="utf8"))


# --------------------------------------------------------------------------- texto
def set_runs(paragraph, runs: list[tuple[str, dict]]):
    """Reemplaza los runs de un párrafo conservando sus propiedades base."""
    template = paragraph.find(q("a:r"))
    base = None
    if template is not None:
        rpr = template.find(q("a:rPr"))
        if rpr is not None:
            base = etree.fromstring(etree.tostring(rpr))
    for r in paragraph.findall(q("a:r")):
        paragraph.remove(r)
    for text, opts in runs:
        r = etree.SubElement(paragraph, q("a:r"))
        if base is not None:
            rpr = etree.fromstring(etree.tostring(base))
        else:
            rpr = etree.SubElement(r, q("a:rPr"))
            rpr.set("lang", "es-CO")
        rpr.set("lang", "es-CO")
        for k, v in opts.items():
            if k == "italic":
                rpr.set("i", "1" if v else "0")
            elif k == "bold":
                rpr.set("b", "1" if v else "0")
            elif k == "size":
                rpr.set("sz", str(int(v * 100)))
            elif k == "color":
                fill = rpr.find(q("a:solidFill"))
                if fill is None:
                    fill = etree.Element(q("a:solidFill"))
                    rpr.insert(0, fill)
                for c in list(fill):
                    fill.remove(c)
                clr = etree.SubElement(fill, q("a:srgbClr"))
                clr.set("val", v)
            elif k == "font":
                for tag in ("a:latin", "a:ea"):
                    el = rpr.find(q(tag))
                    if el is None:
                        el = etree.SubElement(rpr, q(tag))
                    el.set("typeface", v)
        r.append(rpr)
        t = etree.SubElement(r, q("a:t"))
        t.text = text


def para_props(paragraph, align: str | None = None):
    ppr = paragraph.find(q("a:pPr"))
    if ppr is None:
        ppr = etree.Element(q("a:pPr"))
        paragraph.insert(0, ppr)
    if align:
        ppr.set("algn", align)


def set_shape_text(shape, paragraphs: list[dict]):
    """paragraphs: [{runs:[(txt,opts)], align}] — reemplaza el txBody del shape."""
    tx = shape.find(q("p:txBody"))
    if tx is None:
        return
    body = tx.find(q("a:bodyPr"))
    for p in tx.findall(q("a:p")):
        tx.remove(p)
    for spec in paragraphs:
        p = etree.SubElement(tx, q("a:p"))
        para_props(p, spec.get("align"))
        set_runs(p, spec["runs"])


def shape_by_name(root, name: str):
    for sp in root.iter(q("p:sp")):
        cn = sp.find(".//" + q("p:cNvPr"))
        if cn is not None and cn.get("name") == name:
            return sp
    return None


def shape_by_prefix(root, prefix: str):
    for sp in root.iter(q("p:sp")):
        cn = sp.find(".//" + q("p:cNvPr"))
        if cn is not None and cn.get("name", "").startswith(prefix):
            return sp
    return None


def all_shapes(root):
    return list(root.iter(q("p:sp"))) + list(root.iter(q("p:pic")))


def find_pic(root, name: str):
    for pic in root.iter(q("p:pic")):
        cn = pic.find(".//" + q("p:cNvPr"))
        if cn is not None and cn.get("name", "").strip() == name.strip():
            return pic
    for pic in root.iter(q("p:pic")):
        cn = pic.find(".//" + q("p:cNvPr"))
        if cn is not None and cn.get("name", "").strip().startswith(name.strip()):
            return pic
    return None


def set_pos(pic, x_in: float, y_in: float, w_in: float, h_in: float):
    xfrm = pic.find(q("p:spPr") + "/" + q("a:xfrm"))
    off = xfrm.find(q("a:off"))
    ext = xfrm.find(q("a:ext"))
    off.set("x", str(int(x_in * EMU)))
    off.set("y", str(int(y_in * EMU)))
    ext.set("cx", str(int(w_in * EMU)))
    ext.set("cy", str(int(h_in * EMU)))


def get_pos(pic):
    xfrm = pic.find(q("p:spPr") + "/" + q("a:xfrm"))
    off = xfrm.find(q("a:off"))
    ext = xfrm.find(q("a:ext"))
    return (
        int(off.get("x")) / EMU,
        int(off.get("y")) / EMU,
        int(ext.get("cx")) / EMU,
        int(ext.get("cy")) / EMU,
    )


def set_descr(pic, text: str):
    cn = pic.find(".//" + q("p:cNvPr"))
    cn.set("descr", text)


def set_name(pic, name: str):
    cn = pic.find(".//" + q("p:cNvPr"))
    cn.set("name", name)


# --------------------------------------------------------------------------- medios
class Package:
    def __init__(self, root: Path):
        self.root = root
        self.media: dict[str, bytes] = {}
        self.slides: dict[int, etree._Element] = {}
        self.rels: dict[int, etree._Element] = {}
        self.content_types = None
        self.load()

    def load(self):
        for path in sorted(self.root.rglob("*")):
            if path.is_file():
                rel = path.relative_to(self.root).as_posix()
                data = path.read_bytes()
                if rel.startswith("ppt/media/"):
                    self.media[rel.split("/")[-1]] = data
                elif re.match(r"ppt/slides/slide\d+\.xml$", rel):
                    self.slides[int(re.search(r"slide(\d+)", rel).group(1))] = etree.fromstring(data)
                elif re.match(r"ppt/slides/_rels/slide\d+\.xml\.rels$", rel):
                    self.rels[int(re.search(r"slide(\d+)", rel).group(1))] = etree.fromstring(data)
                elif rel == "[Content_Types].xml":
                    self.content_types = etree.fromstring(data)

    def write(self, out: Path):
        out.parent.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
            for path in sorted(self.root.rglob("*")):
                if not path.is_file():
                    continue
                rel = path.relative_to(self.root).as_posix()
                if rel.startswith("ppt/media/"):
                    z.writestr(rel, self.media[rel.split("/")[-1]])
                elif re.match(r"ppt/slides/slide\d+\.xml$", rel):
                    n = int(re.search(r"slide(\d+)", rel).group(1))
                    z.writestr(rel, etree.tostring(self.slides[n], xml_declaration=True, encoding="UTF-8", standalone=True))
                elif re.match(r"ppt/slides/_rels/slide\d+\.xml\.rels$", rel):
                    n = int(re.search(r"slide(\d+)", rel).group(1))
                    z.writestr(rel, etree.tostring(self.rels[n], xml_declaration=True, encoding="UTF-8", standalone=True))
                else:
                    z.writestr(rel, path.read_bytes())

    # --- medios nuevos: se registra en Content_Types y en las rels de la diapositiva
    def add_media(self, png: Path, slide_no: int) -> str:
        name = f"v3_{slide_no}_{png.stem}.png"
        self.media[name] = png.read_bytes()
        ct = self.content_types
        ext = "png"
        if not any(d.get("Extension") == ext for d in ct.findall(q("rel:Default"))):
            d = etree.SubElement(ct, q("rel:Default"))
            d.set("Extension", ext)
            d.set("ContentType", "image/png")
        return name

    def rel_for(self, slide_no: int, target: str) -> str:
        rels = self.rels[slide_no]
        for r in rels:
            if r.get("Target") == target:
                return r.get("Id")
        rid = f"rIdV3{len(rels) + 1}"
        r = etree.SubElement(rels, q("rel:Relationship"))
        r.set("Id", rid)
        r.set("Type", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image")
        r.set("Target", target)
        return rid

    def swap_image(self, slide_no: int, pic, png: Path):
        """Cambia la imagen de un pic por un PNG nuevo (crea medio y relación)."""
        name = self.add_media(png, slide_no)
        rid = self.rel_for(slide_no, f"../media/{name}")
        blip = pic.find(".//" + q("a:blip"))
        blip.set(R + "embed", rid)


# --------------------------------------------------------------------------- temporización
def clear_timing(root):
    for t in root.findall(q("p:timing")):
        root.remove(t)


def build_fade_timing(spids: list[int], dur: int = 600, first_click: bool = True):
    """Reproduce el patrón del autor: preset 10 (fundido), un clic por elemento, withEffect
    para los siguientes al primero."""
    if not spids:
        return None
    timing = etree.Element(q("p:timing"))
    tn = etree.SubElement(timing, q("p:tnLst"))
    par0 = etree.SubElement(tn, q("p:par"))
    root = etree.SubElement(par0, q("p:cTn"))
    root.set("id", "9000")
    root.set("dur", "indefinite")
    root.set("restart", "never")
    root.set("nodeType", "tmRoot")
    ch = etree.SubElement(root, q("p:childTnLst"))
    seq = etree.SubElement(ch, q("p:seq"))
    seqc = etree.SubElement(seq, q("p:cTn"))
    seqc.set("id", "9001")
    seqc.set("dur", "indefinite")
    seqc.set("nodeType", "mainSeq")
    seqch = etree.SubElement(seqc, q("p:childTnLst"))
    counter = [9010]

    def nxt():
        counter[0] += 1
        return str(counter[0])

    for i, spid in enumerate(spids):
        outer = etree.SubElement(seqch, q("p:par"))
        oc = etree.SubElement(outer, q("p:cTn"))
        oc.set("id", nxt())
        oc.set("fill", "hold")
        st = etree.SubElement(oc, q("p:stCondLst"))
        c = etree.SubElement(st, q("p:cond"))
        c.set("delay", "indefinite")
        och = etree.SubElement(oc, q("p:childTnLst"))
        mid = etree.SubElement(och, q("p:par"))
        mc = etree.SubElement(mid, q("p:cTn"))
        mc.set("id", nxt())
        mc.set("fill", "hold")
        mst = etree.SubElement(mc, q("p:stCondLst"))
        mcond = etree.SubElement(mst, q("p:cond"))
        mcond.set("delay", "0")
        mch = etree.SubElement(mc, q("p:childTnLst"))
        eff = etree.SubElement(mch, q("p:par"))
        ec = etree.SubElement(eff, q("p:cTn"))
        ec.set("id", nxt())
        ec.set("presetID", "10")
        ec.set("presetClass", "entr")
        ec.set("fill", "hold")
        ec.set("nodeType", "clickEffect" if (i == 0 and first_click) else "withEffect")
        est = etree.SubElement(ec, q("p:stCondLst"))
        econd = etree.SubElement(est, q("p:cond"))
        econd.set("delay", "0")
        ech = etree.SubElement(ec, q("p:childTnLst"))
        # set visibility
        stt = etree.SubElement(ech, q("p:set"))
        beh = etree.SubElement(stt, q("p:cBhvr"))
        bt = etree.SubElement(beh, q("p:cTn"))
        bt.set("id", nxt())
        bt.set("dur", "0")
        bt.set("fill", "hold")
        bst = etree.SubElement(bt, q("p:stCondLst"))
        bc = etree.SubElement(bst, q("p:cond"))
        bc.set("delay", "0")
        tgt = etree.SubElement(beh, q("p:tgtEl"))
        sp = etree.SubElement(tgt, q("p:spTgt"))
        sp.set("spid", str(spid))
        anl = etree.SubElement(beh, q("p:attrNameLst"))
        an = etree.SubElement(anl, q("p:attrName"))
        an.text = "style.visibility"
        to = etree.SubElement(stt, q("p:to"))
        sv = etree.SubElement(to, q("p:strVal"))
        sv.set("val", "visible")
        # fade
        ae = etree.SubElement(ech, q("p:animEffect"))
        ae.set("transition", "in")
        ae.set("filter", "fade")
        ab = etree.SubElement(ae, q("p:cBhvr"))
        ab.set("additive", "repl")
        at = etree.SubElement(ab, q("p:cTn"))
        at.set("id", nxt())
        at.set("dur", str(dur))
        atg = etree.SubElement(ab, q("p:tgtEl"))
        asp = etree.SubElement(atg, q("p:spTgt"))
        asp.set("spid", str(spid))
    # cierre de la secuencia
    prev = etree.SubElement(seqc, q("p:prevCondLst"))
    pc = etree.SubElement(prev, q("p:cond"))
    pc.set("evt", "onPrev")
    pt = etree.SubElement(pc, q("p:tgtEl"))
    etree.SubElement(pt, q("p:sldTgt"))
    nxtl = etree.SubElement(seqc, q("p:nextCondLst"))
    nc = etree.SubElement(nxtl, q("p:cond"))
    nc.set("evt", "onNext")
    nt = etree.SubElement(nc, q("p:tgtEl"))
    etree.SubElement(nt, q("p:sldTgt"))
    return timing


def set_transition(root, dur: int = 800):
    """Transición de fundido coherente en todas las diapositivas."""
    for ac in root.findall(q("mc:AlternateContent")):
        root.remove(ac)
    ac = etree.SubElement(root, q("mc:AlternateContent"))
    ch = etree.SubElement(ac, q("mc:Choice"))
    ch.set("Requires", "p14")
    tr = etree.SubElement(ch, q("p:transition"))
    tr.set("spd", "med")
    tr.set(q("p14:dur"), str(dur))
    etree.SubElement(tr, q("p:fade"))
    fb = etree.SubElement(ac, q("mc:Fallback"))
    tr2 = etree.SubElement(fb, q("p:transition"))
    tr2.set("spd", "med")
    etree.SubElement(tr2, q("p:fade"))
    # mc:AlternateContent debe ir al final del p:sld
    root.remove(ac)
    root.append(ac)


# --------------------------------------------------------------------------- utilidades de texto
def italicise_parentheses(shape):
    """Pone en cursiva el contenido entre paréntesis (los paréntesis en redonda).
    Es el criterio del autor: (PWA) → '(' + cursiva('PWA') + ')'."""
    for p in shape.iter(q("a:p")):
        runs = p.findall(q("a:r"))
        if not runs:
            continue
        full = "".join((r.find(q("a:t")).text or "") for r in runs)
        if "(" not in full and ")" not in full:
            continue
        # reconstruye: por cada run, marca los tramos entre paréntesis
        new_runs = []
        depth = 0
        for r in runs:
            txt = r.find(q("a:t")).text or ""
            rpr = r.find(q("a:rPr"))
            opts = {}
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
            # divide el texto del run según el estado de paréntesis
            buf = ""
            buf_ital = False
            for ch in txt:
                if ch == "(":
                    if buf:
                        new_runs.append((buf, {**opts, **({"italic": True} if buf_ital else {})}))
                        buf = ""
                    buf_ital = True
                    new_runs.append(("(", {**opts, "italic": False}))
                    depth += 1
                    continue
                if ch == ")":
                    if buf:
                        new_runs.append((buf, {**opts, "italic": True}))
                        buf = ""
                    new_runs.append((")", {**opts, "italic": False}))
                    depth = max(0, depth - 1)
                    buf_ital = depth > 0
                    continue
                if not buf:
                    buf_ital = depth > 0
                buf += ch
            if buf:
                new_runs.append((buf, {**opts, **({"italic": True} if buf_ital else {})}))
        set_runs(p, new_runs)


def justify(shape):
    for p in shape.iter(q("a:p")):
        para_props(p, "just")


def set_notes(slide, text: str):
    notes = slide.find(q("p:notes"))
    if notes is None:
        return
    tx = notes.find(".//" + q("a:p"))
    # las notas viven en el notesSlide, no en el slide; se resuelve fuera
    return tx
