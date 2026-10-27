"""Contenido de las 17 diapositivas (texto vivo, paneles, vídeos, notas y animación)."""
from __future__ import annotations

import zipfile
from pathlib import Path

from lxml import etree
from PIL import Image
import numpy as np

from core import *  # noqa: F401,F403
import core as C
import lib_anim as LA
import lib_text as LT

NS_P14 = "http://schemas.microsoft.com/office/powerpoint/2010/main"
NS_MC = "http://schemas.openxmlformats.org/markup-compatibility/2006"
NS_R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"

FADE_XML = (
    f'<mc:AlternateContent xmlns:mc="{NS_MC}" xmlns:p14="{NS_P14}" '
    f'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">'
    f'<mc:Choice Requires="p14"><p:transition spd="med" p14:dur="700"><p:fade/></p:transition></mc:Choice>'
    f'<mc:Fallback><p:transition spd="med"><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>'
)

# Logo SENA horneado en media/image4.png (cajas medidas por píxeles verdes): (12,268; 0,343) 0,713 × 0,689 in
LOGO_BOX = (12.268, 0.343, 0.713, 0.689)


# ----------------------------------------------------------------------------- normalización de cada diapositiva
def extract_media(name: str) -> Path:
    out = CACHE / name
    if not out.exists():
        out.parent.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(TEMPLATE) as z, z.open(f"ppt/media/{name}") as f:
            out.write_bytes(f.read())
    return out


def set_bg_solid(slide, hexcolor: str):
    cSld = slide._element.find(qn("p:cSld"))
    old = cSld.find(qn("p:bg"))
    rids = []
    if old is not None:
        rids = old.xpath(".//a:blip/@r:embed")
        cSld.remove(old)
    bg = etree.fromstring(
        f'<p:bg xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" '
        f'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:bgPr><a:solidFill><a:srgbClr val="{hexcolor}"/>'
        f'</a:solidFill><a:effectLst/></p:bgPr></p:bg>')
    cSld.insert(0, bg)
    for r in rids:
        slide.part.drop_rel(r)


def set_bg_image(slide, path: Path):
    cSld = slide._element.find(qn("p:cSld"))
    old = cSld.find(qn("p:bg"))
    if old is not None:
        cSld.remove(old)
    _, rid = slide.part.get_or_add_image_part(str(path))
    bg = etree.fromstring(
        f'<p:bg xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" '
        f'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="{NS_R}"><p:bgPr>'
        f'<a:blipFill rotWithShape="0"><a:blip r:embed="{rid}"/><a:stretch/></a:blipFill><a:effectLst/></p:bgPr></p:bg>')
    cSld.insert(0, bg)


def normalize(slide, n: int) -> dict:
    """Quita lo que no se reutiliza, fija transición de fundido y deja listo el contexto."""
    ctx = dict(n=n, media=[], steps=[], tail=[], slide=slide)
    sld = slide._element
    tree = sld.find(qn("p:cSld")).find(qn("p:spTree"))
    for el in list(tree):
        tag = etree.QName(el).localname
        if tag == "sp":
            t = "".join(el.itertext())
            if t.startswith("Clasificación"):
                for r in el.iter(qn("a:t")):
                    r.text = "Clasificación de la información: Pública"
                for rp in el.iter(qn("a:rPr")):
                    rp.set("lang", LANG)
                el.find(qn("p:nvSpPr")).find(qn("p:cNvPr")).set("name", "Clasificación de la información")
                ctx["tail"].append(el)
            else:
                tree.remove(el)
        elif tag == "pic":
            c = el.find(qn("p:nvPicPr")).find(qn("p:cNvPr"))
            c.set("name", "Logotipo SENA")
            c.set("descr", "Logotipo del SENA")
            ctx["tail"].append(el)
    for ac in sld.findall(f"{{{NS_MC}}}AlternateContent"):
        sld.remove(ac)
    for t in sld.findall(qn("p:transition")):
        sld.remove(t)
    cSld = sld.find(qn("p:cSld"))
    cSld.addnext(etree.fromstring(FADE_XML))
    return ctx


def finalize(ctx: dict, with_anim: bool):
    slide = ctx["slide"]
    sld = slide._element
    tree = sld.find(qn("p:cSld")).find(qn("p:spTree"))
    for el in ctx["tail"]:           # logo y cabecera al final del orden de lectura (título primero)
        tree.remove(el)
        tree.append(el)
    for old in sld.findall(qn("p:timing")):
        sld.remove(old)
    if with_anim:
        steps = [[("fade", s, 0) for s in g] for g in ctx["steps"]]
        timing = LA.build_timing(steps, ctx["media"])
        if timing is not None:
            sld.find(f"{{{NS_MC}}}AlternateContent").addnext(timing)
    slide.notes_slide.notes_text_frame.text = notes_text(ctx["n"])


def group(shapes, name):
    g = shapes.add_group_shape()
    set_alt(g, name=name)
    return g


def finish_group(g, descr=None, decorative=False):
    if descr:
        set_alt(g, descr=descr)
    return g


# ----------------------------------------------------------------------------- 1 · Portada
def s1(slide, ctx):
    sh = slide.shapes
    text(ctx, sh, 0.95, 1.4, 5.1, 0.92,
         [P(R("Bienestar", 48, True, NAVY_T, "DM Sans"), R("Pro", 48, True, GREEN_T, "DM Sans"))], "Título")
    sub = [P(R("Plataforma web progresiva y multicanal para la gestión del área de Bienestar al Aprendiz, con aplicación de IA Local", 20))]
    sw = 5.0
    sh_h = need_h(sub, sw) + 0.04
    text(ctx, sh, 0.95, 2.3, sw, sh_h, sub, "Subtítulo")
    y = 2.3 + sh_h + 0.12
    text(ctx, sh, 0.95, y, sw, 0.32, [P(R("Nelson Fabián Gallego Sánchez", 16, True, NAVY_T))], "Autor")
    datos = [
        P(R("Estudiante del Tecnólogo en Análisis y Desarrollo de Software (ADSO)", 14), after=3),
        P(R("Semillero de investigación SENNOVA · Centro de Comercio y Turismo — SENA Regional Quindío (Armenia)", 14), after=3),
        P(R("Encuentro Departamental de Semilleros de Investigación 2026 · Ponencia en curso", 14)),
    ]
    dw = 10.2
    dh = need_h(datos, dw) + 0.04
    dy = max(y + 0.32 + 0.15, 4.5)
    text(ctx, sh, 0.95, dy, dw, dh, datos, "Datos del evento y del autor")
    LOG["decisiones"].append(f"s1: bloque de datos en y={dy:.2f}..{dy + dh:.2f} (franja de redes horneada: x<=3,39, y>=5,65)")
    add_video(ctx, sh, "V1", 6.3, 1.4, 4.545, 3.0, loop=True)
    pic(sh, BRAND / "isotipo-color-1024.png", 11.19, 5.16, 0.99, 0.99, "Marca BienestarPro",
        descr="Isotipo de BienestarPro: una letra B formada por una red de cinco nodos conectados")


# ----------------------------------------------------------------------------- 2 · Introducción
def s2(slide, ctx):
    sh = slide.shapes
    add_title(ctx, sh, "Introducción", x=0.95, y=0.85, w=9.5, parts=("Introduc", "ción"))
    blocks = [
        ("groups", "Quiénes: ", "El área de Bienestar al Aprendiz del Centro de Comercio y Turismo acompaña a una población numerosa de aprendices con noticias, encuestas, reuniones y contactos de emergencia."),
        ("forum", "Cómo se operaba: ", "La operación dependía de hojas de cálculo, formularios en papel y mensajería dispersa: la información quedaba fragmentada y los avisos llegaban tarde."),
        ("hub", "Qué propusimos: ", "BienestarPro: una plataforma web progresiva (PWA) y multicanal que centraliza esa operación e incorpora una aplicación de IA Local para consultar el conocimiento del área sin sacar datos del equipo."),
    ]
    y = 1.55
    tw = 6.1
    steps = []
    for i, (ic, lead, body) in enumerate(blocks):
        paras = [P(R(lead, 16, True, NAVY_T), R(body, 16))]
        h = need_h(paras, tw) + 0.04
        g = group(sh, f"Bloque {i + 1}")
        icon_badge(g.shapes, ic, 0.95 + 0.3, y + 0.3, 0.6, label=f"bloque {i + 1}")
        text(ctx, g.shapes, 0.95 + 0.8, y, tw, h, paras, f"Texto bloque {i + 1}")
        steps.append([g.shape_id])
        y += max(h, 0.62) + 0.15
    LOG["decisiones"].append(f"s2: bloques de texto terminan en y={y - 0.15:.2f} (franja de redes horneada desde y=5,65; holgura exigida >= 0,2)")
    # vídeo V2 a la derecha (bajo la zona del logo SENA) + frase de cierre debajo
    vw = 4.1
    vh = vw * 1080 / 1500
    vx, vy = 8.2, 2.25
    add_video(ctx, sh, "V2", vx, vy, vw, vh, loop=False)
    close = [P(R("El sistema fue construido, probado y entregado al área de Bienestar.", 16, True, GREEN_D))]
    ch = need_h(close, vw) + 0.04
    g = group(sh, "Frase de cierre")
    text(ctx, g.shapes, vx, vy + vh + 0.15, vw, ch, close, "Frase de cierre")
    steps.append([g.shape_id])
    ctx["steps"] = steps


# ----------------------------------------------------------------------------- 3 · Problema
def s3(slide, ctx):
    sh = slide.shapes
    add_title(ctx, sh, "Problema de investigación", x=0.95, y=0.79, w=9.9, h=0.7, parts=("Problema de ", "investigación"))
    x0, W = 0.95, 11.25
    LIMIT = 5.60          # la franja de redes horneada empieza en y=5,65 (x < 3,5)
    GAP = 0.08
    steps = []
    intro = [P(R("La gestión del bienestar se apoyaba en herramientas dispersas y manuales, con cuatro cuellos de botella:", 16))]
    iw = 10.1             # el logo SENA ocupa x >= 11,16 hasta y = 2,14
    ih = need_h(intro, iw) + 0.04
    y = 1.5
    g = group(sh, "Introducción")
    text(ctx, g.shapes, x0, y, iw, ih, intro, "Texto introductorio")
    steps.append([g.shape_id])
    y = max(y + ih + GAP, 2.2)   # la tarjeta derecha queda bajo el logo SENA (termina en y=2,14)
    cards = [
        ("description", "Información dispersa", "Hojas de cálculo, papel y chats, sin trazabilidad."),
        ("notifications", "Avisos tardíos", "Canales informales y consultas repetitivas."),
        ("assignment", "Gestión manual", "Registros duplicados y reprocesos."),
        ("menu-book", "Conocimiento sin organizar", "Las respuestas dependían de la memoria de una persona."),
    ]
    cw, gap = 5.55, 0.15
    icon_d = 0.5
    tx = 0.15 + icon_d + 0.15
    tw = cw - tx - 0.1
    ch = max(need_h([P(R(t, 16, True)), P(R(d, 16))], tw) for _, t, d in cards) + 0.1
    for i, (ic, t, d) in enumerate(cards):
        cx = x0 + (i % 2) * (cw + gap)
        cy = y + (i // 2) * (ch + GAP)
        g = group(sh, f"Tarjeta {t}")
        rrect(g.shapes, cx, cy, cw, ch, fill=LIGHT, line=BORDER, name=f"Fondo {t}")
        icon_badge(g.shapes, ic, cx + 0.15 + icon_d / 2, cy + ch / 2, icon_d, label=t)
        text(ctx, g.shapes, cx + tx, cy + 0.05, tw, ch - 0.1, [P(R(t, 16, True, NAVY_T)), P(R(d, 16))],
             f"Texto {t}", bg=LIGHT, anchor="m")
        steps.append([g.shape_id])
    y += 2 * ch + GAP + GAP
    band_t = [P(R("Usuarios con baja alfabetización digital: la interfaz debe ser simple y accesible.", 16, True, TEXT))]
    bh = need_h(band_t, W - 0.75) + 0.1
    g = group(sh, "Condicionante")
    rrect(g.shapes, x0, y, W, bh, fill=AMBER, radius=0.12, name="Fondo condicionante")
    pic(g.shapes, icon_png("accessibility", TEXT), x0 + 0.15, y + bh / 2 - 0.15, 0.3, 0.3, "Ícono accesibilidad", decorative=True)
    text(ctx, g.shapes, x0 + 0.6, y + 0.05, W - 0.75, bh - 0.1, band_t, "Texto condicionante", bg=AMBER, anchor="m")
    steps.append([g.shape_id])
    y += bh + GAP
    q = [P(R("¿En qué medida una plataforma web progresiva (PWA), multicanal y con IA Local mejora la gestión operativa y la comunicación del área de Bienestar al Aprendiz del Centro de Comercio y Turismo del SENA, frente al proceso manual anterior?", 16, False, WHITE))]
    qh = need_h(q, W - 0.4) + 0.16
    g = group(sh, "Pregunta de investigación")
    rrect(g.shapes, x0, y, W, qh, fill=NAVY, radius=0.14, name="Fondo pregunta")
    text(ctx, g.shapes, x0 + 0.2, y + 0.08, W - 0.4, qh - 0.16, q, "Pregunta de investigación", bg=NAVY, anchor="m")
    steps.append([g.shape_id])
    end = y + qh
    LOG["decisiones"].append(f"s3: contenido de y=1,50 a y={end:.2f} (límite {LIMIT}); tarjetas de {ch:.2f} in, banda {bh:.2f}, pregunta {qh:.2f}")
    if end > LIMIT + 1e-6:
        warn(f"s3: el contenido termina en y={end:.2f} > {LIMIT}")
    ctx["steps"] = steps


# ----------------------------------------------------------------------------- 4-15 · diapositivas de panel
def panel_slide(slide, ctx, title, prefix, **kw):
    sh = slide.shapes
    add_title(ctx, sh, title)
    steps, info = place_panel(ctx, sh, prefix, **kw)
    ctx["steps"] = steps
    return steps, info


def s7(slide, ctx):
    sh = slide.shapes
    add_title(ctx, sh, "Metodología", w=3.9, parts=("Metodo", "logía"))
    head = [P(R("Investigación proyectiva (Hurtado de Barrera, 2015) · enfoque mixto · estudio de caso único (Jiménez Becerra, 2024; Genero Bocco et al., 2014)", 16, False, TEXT))]
    hw = 6.95
    hh = need_h(head, hw) + 0.04
    text(ctx, sh, 4.55, 0.5, hw, hh, head, "Encabezado metodológico")
    steps, info = place_panel(ctx, sh, "P7", crop_px=790)
    ctx["steps"] = steps
    panel_bottom = ZC["y"] + (info["h_in"] if info else 3.95)
    cards = [
        ("Población: ", "aprendices, instructores y funcionarios de Bienestar del Centro de Comercio y Turismo."),
        ("Instrumentos: ", "entrevistas semiestructuradas, observación, encuesta, métricas operativas y escala SUS (Brooke, 1996)."),
        ("Análisis: ", "estadística descriptiva pre/post (Quezada Lucio, 2019) y análisis temático. Ley 1581: consentimiento informado, minimización y anonimización."),
    ]
    cw, gap = 3.93, 0.17
    y = panel_bottom + 0.08
    hmax = 6.98 - y
    for i, (lead, body) in enumerate(cards):
        x = ZC["x"] + i * (cw + gap)
        paras = [P(R(lead, 14, True, NAVY_T), R(body, 14))]
        g = group(sh, f"Dato {lead.strip(': ')}")
        rrect(g.shapes, x, y, cw, hmax, fill=LIGHT, line=BORDER, radius=0.1, name=f"Fondo {lead.strip(': ')}")
        text(ctx, g.shapes, x + 0.14, y + 0.08, cw - 0.28, hmax - 0.16, paras, f"Texto {lead.strip(': ')}", bg=LIGHT, anchor="m")
        ctx["steps"].append([g.shape_id])


def s8(slide, ctx):
    sh = slide.shapes
    add_title(ctx, sh, "Arquitectura de la solución")
    vh = 4.7
    vw = vh * 1920 / 856
    vx = (SLIDE_W - vw) / 2
    add_video(ctx, sh, "V3", vx, 1.45, vw, vh, loop=True)
    pie = [P(R("Monolito modular por dominios · multi-tenant · automatización 100 % en código · 13 decisiones documentadas (ADR)", 14))]
    ph = need_h(pie, vw) + 0.04
    text(ctx, sh, vx, 1.45 + vh + 0.15, vw, ph, pie, "Pie de la arquitectura")


def s10(slide, ctx):
    sh = slide.shapes
    set_bg_solid(slide, NAVY)
    add_title(ctx, sh, "Aplicación de IA Local", parts=("Aplicación de ", "IA Local"), c1=WHITE, c2=CYAN, bg=NAVY)
    vw, vh = 6.8, 4.28
    add_video(ctx, sh, "V4", ZC["x"], ZC["y"] + (ZC["h"] - vh) / 2, vw, vh, loop=False)
    steps, _ = place_panel(ctx, sh, "P10")
    ctx["steps"] = steps
    pic(sh, white_sena_logo(), *LOGO_BOX[:2], LOGO_BOX[2], LOGO_BOX[3], "Logotipo SENA (blanco)", descr="Logotipo del SENA")


def s11(slide, ctx):
    sh = slide.shapes
    set_bg_solid(slide, NAVY)
    add_title(ctx, sh, "Cómo responde la IA Local", parts=("Cómo responde la ", "IA Local"), c1=WHITE, c2=CYAN, bg=NAVY)
    steps, _ = place_panel(ctx, sh, "P11")
    ctx["steps"] = steps
    pic(sh, white_sena_logo(), *LOGO_BOX[:2], LOGO_BOX[2], LOGO_BOX[3], "Logotipo SENA (blanco)", descr="Logotipo del SENA")


def s13(slide, ctx):
    sh = slide.shapes
    add_title(ctx, sh, "Resultados")
    pw, ph = Image.open(find_video("V5")[1]).size
    max_w, max_h = ZC["w"], 2.7
    vw = min(max_w, max_h * pw / ph)
    vh = vw * ph / pw
    if abs(vw - max_w) > 0.01:
        LOG["decisiones"].append(f"s13: V5 es {pw}x{ph}; se ajusta a {vw:.2f}x{vh:.2f} in (alto máx. {max_h} para no pisar las tarjetas del panel P13)")
    add_video(ctx, sh, "V5", ZC["x"] + (max_w - vw) / 2, ZC["y"], vw, vh, loop=False)
    steps, _ = place_panel(ctx, sh, "P13")
    ctx["steps"] = steps


# ----------------------------------------------------------------------------- 16 · Bibliografía
REFS = [  # (lista de segmentos (texto, cursiva))
    [("Brooke, J. (1996). SUS: A “quick and dirty” usability scale. En P. W. Jordan, B. Thomas, B. A. Weerdmeester e I. L. McClelland (Eds.), ", 0), ("Usability evaluation in industry", 1), (" (pp. 189–194). Taylor & Francis.", 0)],
    [("Charland, A. y Leroux, B. (2011). Mobile application development: Web vs. native. ", 0), ("Communications of the ACM, 54", 1), ("(5), 49-53. https://doi.org/10.1145/1941487.1941504", 0)],
    [("Decreto 1377 de 2013. Por el cual se reglamenta parcialmente la Ley 1581 de 2012. 27 de junio de 2013. D.O. n.º 48.834.", 0)],
    [("Genero Bocco, M. F., Cruz-Lemus, J. A. y Piattini Velthuis, M. G. (2014). ", 0), ("Métodos de investigación en ingeniería del software", 1), (". RA-MA.", 0)],
    [("Hevner, A. R., March, S. T., Park, J. y Ram, S. (2004). Design science in information systems research. ", 0), ("MIS Quarterly, 28", 1), ("(1), 75–105. https://doi.org/10.2307/25148625", 0)],
    [("Hurtado de Barrera, J. (2015). ", 0), ("El proyecto de investigación: Comprensión holística de la metodología y la investigación", 1), (" (8.ª ed.). Ediciones Quirón Sypal.", 0)],
    [("Jiménez Becerra, I. (2024). ", 0), ("Metodología de la investigación: Triángulos para su construcción", 1), (" (2.ª ed.). Ediciones de la U.", 0)],
    [("Kamaleswari, K. (2024). Enhancing medication adherence in cardiovascular disease patients using WhatsApp reminders: A prospective observational study. ", 0), ("African Journal of Biomedical Research, 27", 1), ("(4), 5583-5589. https://doi.org/10.53555/ajbr.v27i4s.4650", 0)],
    [("Lewis, P., Perez, E., Piktus, A., Petroni, F., Karpukhin, V., Goyal, N., Küttler, H., Lewis, M., Yih, W., Rocktäschel, T., Riedel, S. y Kiela, D. (2020). Retrieval-augmented generation for knowledge-intensive NLP tasks. ", 0), ("Advances in Neural Information Processing Systems, 33", 1), (", 9459–9474.", 0)],
    [("Ley 1581 de 2012. Por la cual se dictan disposiciones generales para la protección de datos personales. 17 de octubre de 2012. D.O. n.º 48.587.", 0)],
    [("Moran, L., O’Loughlin, K. y Kelly, B. D. (2018). The effect of SMS (text message) reminders on attendance at a community adult mental health service clinic. ", 0), ("Irish Journal of Medical Science, 187", 1), ("(3), 561-564. https://doi.org/10.1007/s11845-017-1710-0", 0)],
    [("Nudelman, G. (2025). ", 0), ("UX for AI", 1), (". John Wiley & Sons.", 0)],
    [("Peffers, K., Tuunanen, T., Rothenberger, M. A. y Chatterjee, S. (2007). A design science research methodology for information systems research. ", 0), ("Journal of Management Information Systems, 24", 1), ("(3), 45–77. https://doi.org/10.2753/MIS0742-1222240302", 0)],
    [("Quezada Lucio, N. (2019). ", 0), ("Metodología de la investigación: Estadística aplicada a la investigación científica", 1), (". Empresa Editora Macro.", 0)],
    [("Rivas, M. J. (2026). ", 0), ("Transformación digital en la empresa: Gestión y aplicación práctica", 1), (". RA-MA.", 0)],
    [("Servicio Nacional de Aprendizaje. (2022). ", 0), ("Guía de propiedad intelectual SENNOVA", 1), (" (GIC-G-008, versión 02). https://repositorio.sena.edu.co/handle/11404/7628", 0)],
    [("Servicio Nacional de Aprendizaje. (2026). ", 0), ("Plan estratégico de tecnologías de la información y comunicaciones PETIC 2023-2026", 1), (" (versión 4). http://historico.sena.edu.co/es-co/transparencia/Documents/petic_2023-2026_v_4.pdf", 0)],
    [("Valacich, J. S. y George, J. F. (2024). ", 0), ("Modern systems analysis and design", 1), (" (10.ª ed.). Pearson Education.", 0)],
    [("Weichbroth, P. (2020). Usability of mobile applications: A systematic literature study. ", 0), ("IEEE Access, 8", 1), (", 55563-55577. https://doi.org/10.1109/ACCESS.2020.2981892", 0)],
]


def refs_plain():
    return ["".join(t for t, _ in r) for r in REFS]


def s16(slide, ctx):
    sh = slide.shapes
    add_title(ctx, sh, "Bibliografía")
    colw, gapc = 5.89, 0.35
    top, avail = ZC["y"], 5.40
    chosen = None
    for size in (11, 10.5):
        paras = [Para([Run(t, size, False, bool(i), TEXT, "Work Sans") for t, i in r], "l", 4.0, 0.0, 0.3) for r in REFS]
        hs = [LT.measure([p], colw - 0.0)[0] for p in paras]
        # reparto en dos columnas respetando el orden alfabético
        best = None
        for k in range(1, len(paras)):
            h1, h2 = sum(hs[:k]), sum(hs[k:])
            m = max(h1, h2)
            if best is None or m < best[0]:
                best = (m, k, h1, h2)
        if best[0] <= avail:
            chosen = (size, paras, best)
            break
    if chosen is None:
        warn("s16: la bibliografía no cabe a 10,5 pt en dos columnas")
        size, paras, best = 10.5, paras, best
    else:
        size, paras, best = chosen
    _, k, h1, h2 = best
    LOG["decisiones"].append(f"s16: bibliografía a {size} pt en dos columnas ({k} + {len(paras) - k} referencias); alto necesario {h1:.2f} / {h2:.2f} in de {avail}")
    text(ctx, sh, ZC["x"], top, colw, avail, paras[:k], "Bibliografía columna 1")
    text(ctx, sh, ZC["x"] + colw + gapc, top, colw, avail, paras[k:], "Bibliografía columna 2")
    ctx["steps"] = []


# ----------------------------------------------------------------------------- 17 · Gracias
def v6_covers_template() -> bool:
    poster = sorted(VIDEO.glob("V6-*-poster.png"))[0]
    v = np.array(Image.open(poster).convert("RGB").resize((960, 540))).astype(int)
    t = np.array(Image.open(extract_media("image5.png")).convert("RGB").resize((960, 540))).astype(int)
    d = np.abs(v - t).mean(axis=2)
    logo = d[80:200, 380:580].mean()
    foot = d[440:540, :].mean()
    return bool(logo < 10 and foot < 10)


def s17(slide, ctx):
    sh = slide.shapes
    ok = v6_covers_template()
    if ok:
        add_video(ctx, sh, "V6", 0, 0, SLIDE_W, SLIDE_H, loop=True)
    else:
        warn("s17: V6 es la versión opaca que tapa la plantilla; se usa image5 (plantilla original) sin vídeo")
        LOG["videos"]["V6"] = dict(estado="NO USADO (opaco)")
    GREEN_BG = "00AD00"
    text(ctx, sh, 3.667, 4.42, 6.0, 0.75, [P(R("¿Preguntas?", 40, True, WHITE, "DM Sans"), align="ctr")], "¿Preguntas?", bg=GREEN_BG)
    line = [P(R("BienestarPro · Semillero de investigación SENNOVA", 14, False, WHITE), align="ctr"),
            P(R("SENA Centro de Comercio y Turismo — Armenia, Quindío", 14, False, WHITE), align="ctr")]
    lw = 7.4
    lh = need_h(line, lw - 0.4) + 0.2
    ly = 5.25
    g = group(sh, "Línea institucional")
    rrect(g.shapes, (SLIDE_W - lw) / 2, ly, lw, lh, fill=NAVY, radius=0.12, name="Fondo línea institucional")
    text(ctx, g.shapes, (SLIDE_W - lw) / 2 + 0.2, ly + 0.1, lw - 0.4, lh - 0.2, line, "Línea institucional", bg=NAVY, anchor="m")
    if ok:
        # el vídeo debe ir detrás: ya es la primera forma que se agregó
        pass


BUILDERS = {
    1: s1, 2: s2, 3: s3,
    4: lambda s, c: panel_slide(s, c, "Objetivos", "P4"),
    5: lambda s, c: panel_slide(s, c, "Justificación", "P5"),
    6: lambda s, c: panel_slide(s, c, "Marco teórico y legal", "P6"),
    7: s7, 8: s8,
    9: lambda s, c: panel_slide(s, c, "Nueve módulos, una sola plataforma", "P9"),
    10: s10, 11: s11,
    12: lambda s, c: panel_slide(s, c, "Interfaz pensada para todos", "P12"),
    13: s13,
    14: lambda s, c: panel_slide(s, c, "Impactos esperados", "P14"),
    15: lambda s, c: panel_slide(s, c, "Conclusiones", "P15"),
    16: s16, 17: s17,
}
