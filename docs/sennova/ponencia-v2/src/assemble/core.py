"""Núcleo del ensamble: rutas, paleta, estructura (skill pptx), utilidades de forma/texto, paneles, vídeos y notas.

Lo importan `assemble.py` (flujo principal) y `slides.py` (contenido por diapositiva).
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

from lxml import etree
from PIL import Image
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import lib_text as LT
from lib_text import Para, Run

from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, MSO_AUTO_SIZE, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Pt

# ----------------------------------------------------------------------------- rutas
HERE = Path(__file__).resolve().parent
V2 = HERE.parent.parent                       # docs/sennova/ponencia-v2
REPO = V2.parent.parent.parent                # raíz del repo
BUILD = V2 / "build"
ASSETS = BUILD / "assets"
TEMPLATE = ASSETS / "plantilla-sena-gc-f-004.pptx"
PANELS = BUILD / "panels"
VIDEO = BUILD / "video"
ICONS = ASSETS / "icons"
BRAND = ASSETS / "brand"
WORK = BUILD / "assemble"
CACHE = WORK / "cache"
RENDER = BUILD / "render"
# Validador/constructor de PPTX de la skill `pptx` de Claude. Su ruta lleva un hash
# que cambia con cada sincronización, así que se resuelve en este orden:
#   1) variable de entorno PPTX_SKILL_SCRIPTS;
#   2) búsqueda en las ubicaciones habituales de la skill;
#   3) cualquier subcarpeta `pptx/scripts` bajo el directorio de skills.
def _resolver_skill() -> Path:
    desde_entorno = os.environ.get("PPTX_SKILL_SCRIPTS")
    if desde_entorno and Path(desde_entorno).is_dir():
        return Path(desde_entorno)
    candidatas = [
        Path.home() / ".claude/skills/pptx/scripts",
        Path.home() / ".config/opencode/skills/pptx/scripts",
    ]
    base = Path.home() / ".claude/skills/synced"
    if base.is_dir():
        candidatas += [p / "pptx/scripts" for p in sorted(base.iterdir()) if p.is_dir()]
    for c in candidatas:
        if c.is_dir():
            return c
    raise SystemExit(
        "No se encontró la skill `pptx` (scripts). Defina PPTX_SKILL_SCRIPTS con la "
        "ruta a la carpeta `scripts` de la skill."
    )


SKILL = _resolver_skill()
OUT_NAME = "Ponencia - Encuentro de Investigación 2026 | BienestarPro (SENA GC-F-004 v2)"
OUT_FULL = REPO / f"{OUT_NAME}.pptx"
OUT_SAFE = REPO / f"{OUT_NAME} (sin animaciones).pptx"

# ----------------------------------------------------------------------------- paleta (sale del tema de la plantilla)
NAVY = "00304D"        # dk2
NAVY_T = "002C45"      # título, mitad 1
GREEN_T = "029E0F"     # título, mitad 2
GREEN = "39A900"       # dk1
GREEN_D = "007832"
GREEN_TINT = "E3F2DB"  # tinte del verde SENA (fondo de círculos de ícono)
LIGHT = "F6F6F6"       # lt2
BORDER = "D9D9D9"
WHITE = "FFFFFF"
CYAN = "50E5F9"
AMBER = "FDC300"
TEXT = "202A19"
LANG = "es-CO"

SLIDE_W, SLIDE_H = 13.333, 7.5
ZC = dict(x=0.60, y=1.55, w=12.13, h=5.40)
PPI = 200

LOG: dict = {"todo": [], "avisos": [], "textos": [], "contrastes": [], "paneles": {}, "videos": {}, "decisiones": []}


def warn(msg: str):
    if msg not in LOG["avisos"]:
        LOG["avisos"].append(msg)
        print("AVISO:", msg)


def todo(msg: str):
    if msg not in LOG["todo"]:
        LOG["todo"].append(msg)
        print("TODO:", msg)


# ============================================================================= ETAPA 1: ESTRUCTURA
def run_py(script: Path, *args: str) -> str:
    env = dict(os.environ)
    env["PYTHONPATH"] = str(SKILL)
    r = subprocess.run([sys.executable, str(script), *args], capture_output=True, text=True, env=env)
    if r.returncode != 0:
        raise RuntimeError(f"{script.name} falló:\n{r.stdout}\n{r.stderr}")
    return r.stdout + r.stderr


# posición final -> origen. ("tpl", n) = diapositiva n de la plantilla; ("new",) = duplicado de la s5
FINAL_ORDER = [
    ("tpl", 1), ("tpl", 2), ("tpl", 3), ("tpl", 4), ("tpl", 5), ("new",), ("tpl", 6), ("new",), ("new",),
    ("new",), ("new",), ("new",), ("tpl", 7), ("tpl", 8), ("tpl", 9), ("tpl", 11), ("tpl", 12),
]


def build_structure() -> Path:
    """Duplica, borra (s10) y reordena con las herramientas de la skill; devuelve el .pptx de estructura."""
    un = WORK / "unpacked"
    if un.exists():
        shutil.rmtree(un)
    un.mkdir(parents=True)
    with zipfile.ZipFile(TEMPLATE) as z:
        z.extractall(un)
    new_files = []
    for _ in range(6):
        out = run_py(SKILL / "add_slide.py", str(un), "slide5.xml")
        m = re.search(r"Created ppt/slides/(slide\d+\.xml)", out)
        assert m, out
        new_files.append(m.group(1))
    ns = {"p": "http://schemas.openxmlformats.org/presentationml/2006/main",
          "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships"}
    pres_path = un / "ppt/presentation.xml"
    rels_path = un / "ppt/_rels/presentation.xml.rels"
    pres = etree.parse(str(pres_path))
    rels = etree.parse(str(rels_path))
    rid2file = {r.get("Id"): Path(r.get("Target")).name for r in rels.getroot()}
    lst = pres.getroot().find("p:sldIdLst", ns)
    file2el = {rid2file[el.get(f"{{{ns['r']}}}id")]: el for el in list(lst)}
    for el in list(lst):
        lst.remove(el)
    new_iter = iter(new_files)
    for kind in FINAL_ORDER:
        lst.append(file2el[f"slide{kind[1]}.xml"] if kind[0] == "tpl" else file2el[next(new_iter)])
    pres.write(str(pres_path), xml_declaration=True, encoding="UTF-8", standalone=True)
    print(run_py(SKILL / "clean.py", str(un)).strip())
    CACHE.mkdir(parents=True, exist_ok=True)
    out_path = WORK / "estructura.pptx"
    if out_path.exists():
        out_path.unlink()
    with zipfile.ZipFile(out_path, "w", zipfile.ZIP_DEFLATED) as z:
        z.write(un / "[Content_Types].xml", "[Content_Types].xml")
        for p in sorted(un.rglob("*")):
            if p.is_file() and p.relative_to(un).as_posix() != "[Content_Types].xml":
                z.write(p, p.relative_to(un).as_posix())
    return out_path


# ============================================================================= utilidades de forma
def E(inches: float) -> int:
    return int(round(inches * 914400))


def cnv(shape):
    return shape._element.xpath(".//p:cNvPr")[0]


ADEC = "http://schemas.microsoft.com/office/drawing/2017/decorative"


def set_alt(shape, descr: str | None = None, decorative: bool = False, name: str | None = None):
    c = cnv(shape)
    if name:
        c.set("name", name)
    if decorative:
        c.set("descr", "")
        for old in c.findall(qn("a:extLst")):
            c.remove(old)
        ext = etree.SubElement(etree.SubElement(c, qn("a:extLst")), qn("a:ext"))
        ext.set("uri", "{C183D7F6-B498-43B3-948B-1728B52AA6E4}")
        d = etree.SubElement(ext, f"{{{ADEC}}}decorative", nsmap={"adec": ADEC})
        d.set("val", "1")
    elif descr is not None:
        c.set("descr", descr)


def strip_style(sh):
    st = sh._element.find(qn("p:style"))
    if st is not None:
        sh._element.remove(st)


def rrect(shapes, x, y, w, h, fill=None, line=None, line_w=0.75, radius=0.12, name="Tarjeta", oval=False):
    sh = shapes.add_shape(MSO_SHAPE.OVAL if oval else MSO_SHAPE.ROUNDED_RECTANGLE, E(x), E(y), E(w), E(h))
    if not oval:
        sh.adjustments[0] = min(0.5, radius / min(w, h))
    strip_style(sh)
    if fill:
        sh.fill.solid()
        sh.fill.fore_color.rgb = RGBColor.from_string(fill)
    else:
        sh.fill.background()
    if line:
        sh.line.color.rgb = RGBColor.from_string(line)
        sh.line.width = Pt(line_w)
    else:
        sh.line.fill.background()
    sh.shadow.inherit = False
    set_alt(sh, decorative=True, name=name)
    return sh


def pic(shapes, path, x, y, w, h, name, descr=None, decorative=False):
    p = shapes.add_picture(str(path), E(x), E(y), E(w), E(h))
    set_alt(p, descr=descr, decorative=decorative, name=name)
    return p


def _apply_runs(para, p: Para):
    for r in p.runs:
        run = para.add_run()
        run.text = r.text
        f = run.font
        f.name = r.face
        f.size = Pt(r.size)
        f.bold = r.bold
        f.italic = r.italic
        f.color.rgb = RGBColor.from_string(r.color)
        run._r.get_or_add_rPr().set("lang", LANG)
    end = etree.SubElement(para._p, qn("a:endParaRPr"))
    end.set("lang", LANG)
    end.set("sz", str(int(p.runs[-1].size * 100)) if p.runs else "1600")


def text(ctx, shapes, x, y, w, h, paras: list[Para], name: str, bg: str = WHITE, anchor="t",
         inset=(0.0, 0.0, 0.0, 0.0), alt=None):
    """Cuadro de texto vivo. inset = (izq, arr, der, aba) en pulgadas. Registra medición y contraste."""
    tb = shapes.add_textbox(E(x), E(y), E(w), E(h))
    tb.name = name
    tf = tb.text_frame
    tf.word_wrap = True
    tf.auto_size = MSO_AUTO_SIZE.NONE
    tf.margin_left, tf.margin_top, tf.margin_right, tf.margin_bottom = (E(v) for v in inset)
    tf.vertical_anchor = {"t": MSO_ANCHOR.TOP, "m": MSO_ANCHOR.MIDDLE, "b": MSO_ANCHOR.BOTTOM}[anchor]
    for i, p in enumerate(paras):
        para = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        para.alignment = {"l": PP_ALIGN.LEFT, "ctr": PP_ALIGN.CENTER, "r": PP_ALIGN.RIGHT}[p.align]
        para.space_after = Pt(p.after)
        para.space_before = Pt(0)
        if p.line != 1.0:
            para.line_spacing = p.line
        if p.indent_in or p.hanging_in:
            pPr = para._p.get_or_add_pPr()
            pPr.set("marL", str(E(p.indent_in + p.hanging_in)))
            pPr.set("indent", str(-E(p.hanging_in)))
        _apply_runs(para, p)
    if alt:
        set_alt(tb, descr=alt)
    inner_w = w - inset[0] - inset[2]
    need, nl, used_w = LT.measure_ext(paras, inner_w)
    avail = h - inset[1] - inset[3]
    # caja real ocupada por el texto (para la puerta de geometría)
    al = {p.align for p in paras}
    if al == {"ctr"}:
        x0 = x + inset[0] + (inner_w - used_w) / 2
    elif al == {"r"}:
        x0 = x + inset[0] + inner_w - used_w
    else:
        x0 = x + inset[0]
    if anchor == "t":
        y0 = y + inset[1]
    elif anchor == "m":
        y0 = y + inset[1] + (avail - need) / 2
    else:
        y0 = y + h - inset[3] - need
    LOG["textos"].append(dict(slide=ctx["n"], name=name, need=round(need, 3), avail=round(avail, 3), lines=nl,
                              ok=need <= avail + 1e-6, min_pt=min(r.size for p in paras for r in p.runs),
                              ext=[round(x0, 3), round(y0, 3), round(x0 + used_w, 3), round(y0 + need, 3)]))
    for p in paras:
        for r in p.runs:
            LOG["contrastes"].append(dict(slide=ctx["n"], name=name, fg=r.color, bg=bg, size=r.size, bold=r.bold,
                                          ratio=round(LT.contrast(r.color, bg), 2)))
    return tb


def R(t, size=16, bold=False, color=TEXT, face="Work Sans", italic=False):
    return Run(t, size, bold, italic, color, face)


def P(*runs, align="l", after=0.0, indent=0.0, hanging=0.0, line=1.0):
    return Para(list(runs), align, after, indent, hanging, line)


def need_h(paras, w) -> float:
    return LT.measure(paras, w)[0]


# ----------------------------------------------------------------------------- íconos
def icon_png(name: str, hexcolor: str, px: int = 256) -> Path:
    import cairosvg
    out = CACHE / "icons" / f"{name}-{hexcolor}.png"
    out.parent.mkdir(parents=True, exist_ok=True)
    if not out.exists() or out.stat().st_mtime < (ICONS / f"{name}.svg").stat().st_mtime:
        svg = (ICONS / f"{name}.svg").read_text(encoding="utf-8").replace("currentColor", f"#{hexcolor}")
        cairosvg.svg2png(bytestring=svg.encode("utf-8"), write_to=str(out), output_width=px, output_height=px)
    return out


def icon_badge(shapes, name, cx, cy, d, fg=GREEN_D, bg=GREEN_TINT, label="Ícono"):
    rrect(shapes, cx - d / 2, cy - d / 2, d, d, fill=bg, oval=True, name=f"Círculo {label}")
    s = d * 0.58
    pic(shapes, icon_png(name, fg), cx - s / 2, cy - s / 2, s, s, f"Ícono {label}", decorative=True)


def white_sena_logo() -> Path:
    """Logo SENA blanco: canal alfa de media/image3.png (logo a color), recortado a su caja de contenido."""
    out = CACHE / "logo-sena-blanco.png"
    if not out.exists():
        with zipfile.ZipFile(TEMPLATE) as z:
            with z.open("ppt/media/image3.png") as f:
                im = Image.open(f).convert("RGBA")
        a = np.array(im)
        ys, xs = np.where(a[..., 3] > 10)
        box = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
        al = im.split()[3].crop(box)
        w = Image.new("RGBA", al.size, (255, 255, 255, 255))
        w.putalpha(al)
        w.save(out)
    return out


# ----------------------------------------------------------------------------- textos externos (ALT, INDEX)
def parse_alt_textos() -> dict:
    src = (V2 / "src/panels/ALT-TEXTOS.md").read_text(encoding="utf-8")
    out = {}
    for m in re.finditer(r"^## (P\d+) — .*?$(.*?)(?=^## P\d+ — |\Z)", src, re.S | re.M):
        pid, body = m.group(1), m.group(2)
        alt = re.search(r"\*\*Texto alternativo\*\*\s*(.*?)\s*\*\*Texto íntegro", body, re.S).group(1).strip()
        bullets = [l[2:].strip() for l in body.splitlines() if l.startswith("- ")]
        out[pid] = dict(alt=alt, bullets=bullets)
    return out


def parse_video_alt() -> dict:
    src = (VIDEO / "INDEX.md").read_text(encoding="utf-8")
    out = {}
    for m in re.finditer(r"^### (V\d) · .*?$\s*(.*?)(?=^### V\d|^## |\Z)", src, re.S | re.M):
        out[m.group(1)] = " ".join(m.group(2).split())
    return out


def _san(t: str) -> str:
    """«fila(s)» es un término vetado en 00 §2 (aunque aquí significa «hilera»): se sustituye en los textos alternativos."""
    t = re.sub(r"\bfilas\b", "hileras", t)
    t = re.sub(r"\bFilas\b", "Hileras", t)
    t = re.sub(r"\bFila\b", "Hilera", t)
    return re.sub(r"\bfila\b", "hilera", t)


ALT_P = {k: dict(alt=_san(v["alt"]), bullets=[_san(b) for b in v["bullets"]]) for k, v in parse_alt_textos().items()}
ALT_V = {k: _san(v) for k, v in parse_video_alt().items()}


# ----------------------------------------------------------------------------- paneles y vídeos
def find_panel(prefix: str):
    d = sorted(PANELS.glob(f"{prefix}/layers.json")) + sorted(PANELS.glob(f"{prefix}-*/layers.json"))
    if d:
        return ("layers", d[0])
    f = [p for p in sorted(PANELS.glob(f"{prefix}-*.png")) if not p.name.startswith("_")]
    if f:
        return ("png", f[0])
    return None


def place_panel(ctx, shapes, prefix, crop_px=None, origin_in=(ZC["x"], ZC["y"]), animate=True, alt_key=None):
    """Coloca un panel (capas si hay layers.json; si no, PNG completo). Devuelve (pasos, info)."""
    found = find_panel(prefix)
    if not found:
        todo(f"{prefix}: no existe carpeta con layers.json ni PNG en build/panels/ (la diapositiva {ctx['n']} queda sin ese panel)")
        LOG["paneles"][prefix] = "AUSENTE"
        return [], None
    kind, path = found
    alt = ALT_P.get(alt_key or prefix, {}).get("alt", f"Panel {prefix}")
    steps: list[list[int]] = []
    if kind == "layers":
        meta = json.loads(path.read_text(encoding="utf-8"))
        ox, oy = meta.get("origin", [0, 0])
        d = path.parent
        base = meta.get("base")
        if base:
            if isinstance(base, str):
                sz = meta.get("size", [2426, 1080])
                base = dict(file=base, x=0, y=0, w=sz[0], h=sz[1])
            pic(shapes, d / base["file"], origin_in[0] + (ox + base.get("x", 0)) / PPI,
                origin_in[1] + (oy + base.get("y", 0)) / PPI, base["w"] / PPI, base["h"] / PPI,
                f"Panel {prefix} base", decorative=True)
        layers = sorted(meta["layers"], key=lambda l: (l.get("order", 0), str(l["id"])))
        last_order, first = None, True
        for l in layers:
            sh = pic(shapes, d / l["file"], origin_in[0] + (ox + l["x"]) / PPI, origin_in[1] + (oy + l["y"]) / PPI,
                     l["w"] / PPI, l["h"] / PPI, f"Panel {prefix} capa {l['id']}",
                     descr=(l.get("alt") or (alt if first else None)), decorative=(not first and not l.get("alt")))
            first = False
            if l.get("order", 0) == last_order and steps:
                steps[-1].append(sh.shape_id)
            else:
                steps.append([sh.shape_id])
            last_order = l.get("order", 0)
        LOG["paneles"][prefix] = f"capas ({len(layers)}) en {path.parent.name}"
        h_in = max(l["y"] + l["h"] for l in layers) / PPI
        return (steps if animate else []), dict(kind="layers", n=len(layers), h_in=h_in)
    img = path
    w_px, h_px = Image.open(path).size
    if crop_px:
        out = CACHE / f"{path.stem}-recorte-{crop_px}.png"
        Image.open(path).crop((0, 0, w_px, crop_px)).save(out)
        img, h_px = out, crop_px
    if prefix == "P10":  # panel angosto que va a la derecha del vídeo (origin [1386,0] px)
        origin_in = (origin_in[0] + 1386 / PPI, origin_in[1])
    sh = pic(shapes, img, origin_in[0], origin_in[1], w_px / PPI, h_px / PPI, f"Panel {prefix}", descr=alt)
    LOG["paneles"][prefix] = f"PNG completo {path.name}" + (f" (recortado a {crop_px} px de alto)" if crop_px else "")
    return ([[sh.shape_id]] if animate else []), dict(kind="png", shape=sh, h_in=h_px / PPI)


def find_video(vid: str):
    return sorted(VIDEO.glob(f"{vid}-*.mp4"))[0], sorted(VIDEO.glob(f"{vid}-*-poster.png"))[0]


def add_video(ctx, shapes, vid, x, y, w, h, loop: bool):
    mp4, poster = find_video(vid)
    mv = shapes.add_movie(str(mp4), E(x), E(y), E(w), E(h), poster_frame_image=str(poster), mime_type="video/mp4")
    set_alt(mv, descr=ALT_V[vid], name=f"Video {vid}")
    ctx["media"].append((mv.shape_id, loop))
    pw, ph = Image.open(poster).size
    LOG["videos"][vid] = dict(archivo=mp4.name, px=[pw, ph], bucle=loop, caja_in=[round(x, 2), round(y, 2), round(w, 2), round(h, 2)])
    return mv


# ============================================================================= títulos
def split_title(t: str) -> tuple[str, str]:
    if " " not in t.strip():
        k = {"Objetivos": 6, "Justificación": 6, "Bibliografía": 6}.get(t, len(t) // 2)
        return t[:k], t[k:]
    half = len(t) / 2
    idx = [m.start() + 1 for m in re.finditer(r" ", t)]
    k = min(idx, key=lambda i: abs(i - half))
    return t[:k], t[k:]


def add_title(ctx, shapes, t: str, x=0.6, y=0.55, w=11.2, h=0.72, c1=NAVY_T, c2=GREEN_T, parts=None, bg=WHITE):
    a, b = parts or split_title(t)
    return text(ctx, shapes, x, y, w, h, [P(R(a, 36, True, c1, "DM Sans"), R(b, 36, True, c2, "DM Sans"))], "Título", bg=bg)


# ============================================================================= notas del orador
NOTES = {
    1: ("0:30", "Saludo y presentación. Título completo: «BienestarPro: plataforma web progresiva y multicanal para la gestión del área de Bienestar al Aprendiz, con aplicación de IA Local». Mensaje: el sistema ya fue construido y entregado al área; hoy se evalúa su efecto."),
    2: ("0:45", "De lo disperso a lo centralizado: hojas de cálculo, formularios en papel y mensajería dispersa frente a una plataforma única. Insistir en que la IA Local es una pieza nueva del sistema y no un adorno."),
    3: ("1:00", "Recorrer las cuatro tarjetas: información dispersa, avisos tardíos, gestión manual y conocimiento sin organizar. Mencionar el condicionante de baja alfabetización digital. Leer la pregunta completa.\n\nNota para el autor: la pregunta debe alinearse luego en el protocolo, el póster y el proyecto."),
    4: ("0:45", "Leer solo el objetivo general; los seis específicos son las fases del cronograma. Cerrar con los cuatro resultados esperados: información centralizada, avisos oportunos, conocimiento accesible y datos protegidos."),
    5: ("0:45", "Cinco justificaciones: técnica, social, institucional, investigativa y económica. En la económica, decir «costo directo mínimo en el piloto», no «costo cero»."),
    6: ("1:00", "Siete ejes; cada uno se conecta con una decisión real del sistema."),
    7: ("1:00", "Investigación proyectiva, enfoque mixto y estudio de caso único. Seis fases de la Ciencia de Diseño: las cuatro primeras están ejecutadas; la evaluación (SUS y comparación pre/post) y la comunicación están en curso. Cerrar con población, instrumentos y análisis."),
    8: ("1:00", "Explicar el flujo de una notificación (API, cola, hub y canales) y el flujo de una consulta de IA (API, servicio de IA, modelo local y pgvector, dentro de la frontera local). Aclarar qué decisiones son reversibles: los adaptadores de canal. Hoy solo el correo está operativo; WhatsApp y push son conectables."),
    9: ("0:45", "Ocho módulos de gestión más la IA Local, que es el módulo nuevo. No leer las tarjetas; dar dos ejemplos: notificaciones y reuniones."),
    10: ("1:30", "Qué es IA local y por qué importa en nuestra región: los datos no salen del equipo, no hay cobro por consulta y funciona sin internet. La demo es una simulación con datos sintéticos. La persona revisa y decide: la IA propone, no decide.\n\nPanel de la derecha (tres pilares y qué hace): «Tus datos no salen del equipo» · «Sin cobro por consulta» · «Funciona sin internet». «Responde preguntas sobre manuales y normativa del área, con citas a la fuente.» · «Clasifica mensajes por tema y tono.»"),
    11: ("1:00", "Seguir el recorrido de izquierda a derecha: documentos del área, fragmentos y embeddings locales, índice en pgvector, pregunta, recuperación y respuesta con citas. Todo ocurre dentro de la infraestructura del área. Citar a Lewis et al. (2020)."),
    12: ("0:45", "Por qué la simplicidad es un requisito (baja alfabetización digital) y cómo se valida: con la escala SUS. Las capturas son del sistema con datos sintéticos."),
    13: ("1:00", "Las cifras muestran trazabilidad y alcance, no efecto. El efecto lo mide la evaluación en curso. No inventar resultados.\n\nCifras del video: 9 módulos · 30 requisitos funcionales · 26 casos de uso · 27 historias de usuario · 12 requisitos no funcionales · 13 decisiones de arquitectura (ADR)."),
    14: ("0:45", "Seis impactos esperados; son esperados, no medidos. Destacar el institucional y el académico (producto formativo ADSO y producto de investigación SENNOVA, con medio de verificación)."),
    15: ("1:00", "Tres conclusiones, las limitaciones (caso único, 1–2 fichas, sin grupo de control, resultados descriptivos) y los cinco próximos pasos, empezando por completar el SUS y la comparación pre/post."),
    16: ("0:05", "No leer. Disponible para preguntas. El sustento combina metodología (Ciencia de Diseño, investigación proyectiva), usabilidad, PWA, RAG y normativa colombiana de protección de datos.\n\nPendiente del autor: confirmar el año de Valacich y George (2024), que no pudo verificarse en la página legal del libro."),
    17: ("0:15", "Agradecer al área de Bienestar al Aprendiz, al semillero SENNOVA y al Encuentro Departamental de Semilleros de Investigación 2026. Abrir el espacio de preguntas."),
}
MARCO_TABLA = [
    ("Ciencia de Diseño (DSR)", "Hevner et al. (2004); Peffers et al. (2007)", "Construir y evaluar un artefacto", "Las seis fases del proyecto"),
    ("Requisitos", "Genero Bocco et al. (2014); Valacich y George (2024)", "Especificar con trazabilidad", "RF ↔ CU ↔ HU"),
    ("Usabilidad y UX", "Brooke (1996); Weichbroth (2020); Nudelman (2025)", "Medir la facilidad de uso y diseñar con IA", "Escala SUS; interfaz simple"),
    ("PWA y transformación digital", "Charland y Leroux (2011); Rivas (2026)", "Una sola aplicación instalable", "Frontend PWA"),
    ("Recordatorios por mensajería", "Moran et al. (2018); Kamaleswari (2024)", "Los recordatorios favorecen la asistencia y la adherencia", "Hub de notificaciones y reuniones"),
    ("IA Local y RAG", "Lewis et al. (2020)", "Responder desde documentos propios, con citas", "Asistente de IA Local"),
    ("Marco legal", "Ley 1581 de 2012; Decreto 1377 de 2013; SENA (2022); SENA (2026)", "Protección de datos, propiedad intelectual y transformación digital", "Consentimientos, RLS, auditoría"),
]
P7_LIVE_PREFIXES = ("Población:", "Instrumentos:", "Análisis:")
PANEL_OF_SLIDE = {4: "P4", 5: "P5", 6: "P6", 7: "P7", 9: "P9", 11: "P11", 12: "P12", 13: "P13", 14: "P14", 15: "P15"}


def notes_text(n: int) -> str:
    t, body = NOTES[n]
    parts = [f"[{t}] {body}"]
    if n == 6:
        parts.append("\nColumna «Qué aporta» (solo en notas) y vínculo con el sistema:")
        for eje, fuentes, aporta, sistema in MARCO_TABLA:
            parts.append(f"- {eje} ({fuentes}). Aporta: {aporta}. En el sistema: {sistema}.")
    pid = PANEL_OF_SLIDE.get(n)
    if pid and pid in ALT_P:
        bullets = ALT_P[pid]["bullets"]
        if n == 7:
            bullets = [b for b in bullets if not b.startswith(P7_LIVE_PREFIXES)]
        parts.append("\nTexto íntegro del panel (lectura accesible):")
        parts.extend(f"- {b}" for b in bullets)
    return "\n".join(parts)


def total_notes_seconds() -> int:
    tot = 0
    for t, _ in NOTES.values():
        m, s = t.split(":")
        tot += int(m) * 60 + int(s)
    return tot
