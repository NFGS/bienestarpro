#!/usr/bin/env python3
"""Ensamblador v3 — aplica los cambios de la líder del semillero SOBRE el archivo del autor.

Punto de partida (nunca se regenera desde cero):
    docs/sennova/ponencia-v2/build/usuario/BASE-usuario-ajustada-20261027.pptx
copia exacta de «Ponencia ... (SENA GC-F-004 v2) (sin animaciones).pptx» tal como el autor
lo ajustó: 18 diapositivas, sus textos, sus posiciones y sus animaciones (fundido de 600 ms,
un clic por elemento).

Cambios (los 13 de la líder):
  1. Paneles regenerados con texto justificado y cursiva en paréntesis (ya vienen así del build).
  2. Cursiva en paréntesis también en el texto vivo (excepción: Bibliografía).
  3. Estilo y colores iguales: fuera el cian y el fondo navy de la IA Local; la tarjeta «IA Local»
     del panel de módulos deja de ser especial y pierde la etiqueta «Nuevo».
  4. «Semillero SENNOVA» → «Semillero E-QUID».
  5. Objetivo general: «Desarrollar» y «… IA Local que permita la consulta y conocimiento institucional».
  6. Objetivos específicos (2 y 3 unificados; el 6 sustituido por el del piloto).
  7. Justificación · Técnica: «…, con aislamiento de datos (RLS) si se llega a aplicar a otros centros
     de formación y automatización 100 % en código».
  8. Marco teórico: fuera «SENA (2022)»; «SENA (2026)» → «PETIC SENA (2023-2026)»; entran el Acuerdo 9
     de 2024 y el CONPES 4144 de 2025.
  9. Metodología rehecha (tipo, método, enfoque, técnicas de recolección por pasos, análisis, muestra).
 10. Diapositiva 8 «Diagnóstico inicial»: video V7 + panel P8 + subtítulo.
 11. Resultados parciales: «Plataforma amigable para todos»; la IA Local «en desarrollo».
 12. Impactos parciales: Académico (problemática interna del CCYT), Social (+alfabetización digital),
     «Técnico» → «Tecnológico».
 13. Conclusiones parciales: sin «Registrar el software (DNDA)»; entra «Mejora continua».

Ajuste posterior del autor (2026-10-27), tras el cambio 6:
  · Objetivo específico 2: «Diseñar la arquitectura…» (sin «y desarrollar»).
  · Fuera el objetivo de validación (SUS y pre/post): quedan 4 específicos en rejilla 2×2.

Salidas (raíz del repo):
    Ponencia - Encuentro de Investigación 2026 | BienestarPro (SENA GC-F-004 v4).pptx
    Ponencia - Encuentro de Investigación 2026 | BienestarPro (SENA GC-F-004 v4) (sin animaciones).pptx
"""
from __future__ import annotations

import json
import re
import shutil
import sys
import zipfile
from pathlib import Path

from lxml import etree

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from lib import (  # noqa: E402
    A, EMU, NS, P, R, Pkg, all_pics, fade_timing, find_pic, italicise_parentheses,
    load_alt, media_timing, para_text, q, set_align, set_descr, set_paragraph,
    set_pic_name, set_pos, set_transition, shape_by_name,
)
from notes_v3 import NOTES  # noqa: E402

ROOT = HERE.parents[4]
BASE = ROOT / "docs/sennova/ponencia-v2/build"
PANELS = BASE / "panels"
VIDEO = BASE / "video"
USER_BASE = BASE / "usuario/BASE-usuario-ajustada-20261027.pptx"
WORK = Path("/tmp/opencode/ponencia-v3/work")
OUT_MAIN = ROOT / "Ponencia - Encuentro de Investigación 2026 | BienestarPro (SENA GC-F-004 v4).pptx"
OUT_FLAT = ROOT / "Ponencia - Encuentro de Investigación 2026 | BienestarPro (SENA GC-F-004 v4) (sin animaciones).pptx"

NAVY, GREEN = "002C45", "029E0F"
LOG: list[str] = []

# panel → diapositiva del autor
PANEL_SLIDE = {4: "P4", 5: "P5", 6: "P6", 7: "P7", 10: "P9", 11: "P10",
               12: "P11", 13: "P12", 14: "P13", 15: "P14", 16: "P15"}
# video → diapositiva del autor
VIDEO_SLIDE = {1: "V1-hero-portada", 2: "V2-caos-a-sistema", 9: "V3-arquitectura-flujo",
               11: "V4-ia-local-demo", 14: "V5-cifras", 18: "V6-cierre"}
# grupo de animación (un clic por grupo) por panel
PANEL_GROUPS = {
    "P4": [["obj-general"], ["obj-especificos", "esp-1", "esp-2", "esp-3", "esp-4", "esp-5"],
           ["chip-centralizada", "chip-avisos", "chip-conocimiento", "chip-datos"]],
    "P5": [["tecnica"], ["social"], ["institucional"], ["investigativa"], ["economica"]],
    "P6": [["dsr"], ["requisitos"], ["usabilidad"], ["pwa"], ["recordatorios"], ["ia-rag"], ["legal"]],
    "P7": [["atrib-tipo", "atrib-metodo", "atrib-enfoque"],
           ["tecnicas-titulo", "paso-1-levantamiento", "flecha-1-2", "paso-2-caracterizacion",
            "flecha-2-3", "paso-3-analisis"],
           ["muestra"]],
    "P8": [["inst-1-reunion"], ["inst-2-entrevistas"], ["inst-3-observacion"],
           ["inst-4-linea-base", "pie"]],
    "P9": [["mod-1-admin"], ["mod-2-fichas"], ["mod-3-notificaciones"], ["mod-4-contactos"],
           ["mod-5-noticias"], ["mod-6-encuestas"], ["mod-7-reuniones"], ["mod-8-informes"],
           ["mod-9-ia-local", "mod-10-alimentacion", "mod-11-equipos", "leyenda"]],
    "P10": [["que-hace"], ["pilar-datos", "pilar-cobro", "pilar-internet"]],
    "P11": [["marco-local"],
            ["paso-1-doc", "flecha-1-2", "paso-2-fragmentos", "flecha-2-3", "paso-3-indice",
             "hilo-3-4", "flecha-3-4", "paso-4-pregunta", "flecha-4-5", "paso-5-recuperacion",
             "flecha-5-6", "paso-6-modelo", "franja-local"],
            ["principio-cita"], ["principio-persona"], ["principio-datos"], ["principio-ia"], ["cita-rag"]],
    "P12": [["celular-1-fichas"], ["celular-2-preferencias"], ["celular-3-noticias"],
            ["celular-4-reuniones"], ["principio-texto", "principio-botones", "principio-accion",
             "principio-wcag", "principio-colores"]],
    "P13": [["sistema", "ia-local", "documentacion"], ["evaluacion-en-curso"]],
    "P14": [["institucional"], ["academico"], ["social"], ["economico"], ["tecnico"], ["ambiental"]],
    "P15": [["conclusion-1", "conclusion-2", "conclusion-3"], ["limitaciones"],
            ["proximos-pasos", "hito-1-sus", "hito-2-base", "hito-3-capacitar", "hito-4-mejora",
             "hito-5-replicar"]],
}


def log(msg):
    LOG.append(msg)
    print(msg)


# ----------------------------------------------------------------------------- helpers
def set_shape_text(shape, paragraphs: list[dict]):
    tx = shape.find(q("p:txBody"))
    if tx is None:
        return
    for p in tx.findall(q("a:p")):
        tx.remove(p)
    for spec in paragraphs:
        p = etree.SubElement(tx, q("a:p"))
        set_align(p, spec.get("align", "l"))
        set_paragraph(p, spec["runs"])


def shape_paragraphs(shape):
    tx = shape.find(q("p:txBody"))
    return list(tx.findall(q("a:p"))) if tx is not None else []


def set_notes(pkg: Pkg, slide_no: int, text: str):
    if slide_no not in pkg.notes:
        return
    for sp in pkg.notes[slide_no].iter(q("p:sp")):
        ph = sp.find(".//" + q("p:ph"))
        if ph is None or ph.get("type") != "body":
            continue
        tx = sp.find(q("p:txBody"))
        for p in tx.findall(q("a:p")):
            tx.remove(p)
        for line in text.split("\n"):
            p = etree.SubElement(tx, q("a:p"))
            set_paragraph(p, [(line, {})])


def new_pic(shape_id: int, name: str, descr: str, rid: str, x: float, y: float, w: float, h: float):
    pic = etree.fromstring(f"""<p:pic xmlns:p="{NS['p']}" xmlns:a="{NS['a']}" xmlns:r="{NS['r']}">
 <p:nvPicPr><p:cNvPr id="{shape_id}" name="{name}" descr="{descr}"/>
  <p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>
 <p:blipFill><a:blip r:embed="{rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
 <p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:ln w="0"><a:noFill/></a:ln></p:spPr>
</p:pic>""")
    xf = pic.find(q("p:spPr") + "/" + q("a:xfrm"))
    xf.find(q("a:off")).set("x", str(int(x * EMU)))
    xf.find(q("a:off")).set("y", str(int(y * EMU)))
    xf.find(q("a:ext")).set("cx", str(int(w * EMU)))
    xf.find(q("a:ext")).set("cy", str(int(h * EMU)))
    return pic


def insert_pic(slide, pic, before_name: str | None = None):
    """Inserta la imagen justo antes del texto vivo (para que el texto quede arriba)."""
    tree = slide.find(q("p:cSld") + "/" + q("p:spTree"))
    if before_name:
        for sp in tree:
            cn = sp.find(".//" + q("p:cNvPr"))
            if cn is not None and cn.get("name", "").startswith(before_name):
                tree.insert(list(tree).index(sp), pic)
                return
    tree.append(pic)


# ----------------------------------------------------------------------------- paneles
def rebuild_panel(pkg: Pkg, slide_no: int, panel_id: str, alt: dict, skip: set[str] | None = None) -> list[int]:
    """Reemplaza todas las capas del panel por las nuevas, con la posición canónica
    (0,60 + origen + x/200) y la animación en grupos de un clic.
    `skip`: ids de capa que no se insertan (su texto queda en las notas)."""
    skip = skip or set()
    root = pkg.slides[slide_no]
    tree = root.find(q("p:cSld") + "/" + q("p:spTree"))
    layers = json.loads((PANELS / panel_id / "layers.json").read_text(encoding="utf8"))
    origin = layers.get("origin", [0, 0])
    px, py = 0.60 + origin[0] / 200, 1.55 + origin[1] / 200
    descr = alt.get(panel_id, {}).get("alt", "")

    # fuera las capas viejas de este panel
    for pic in list(all_pics(root)):
        cn = pic.find(".//" + q("p:cNvPr"))
        if cn is not None and cn.get("name", "").startswith(f"Panel {panel_id}"):
            tree.remove(pic)

    # base
    spid_next = 900 + slide_no * 40
    spids: dict[str, int] = {}
    base = PANELS / panel_id / f"{panel_id}-base.png"
    if base.exists():
        name = pkg.add_media(base, slide_no)
        rid = pkg.rel_target(slide_no, f"../media/{name}")
        pic = new_pic(spid_next, f"Panel {panel_id} base",
                      f"Fondo del panel {panel_id}: partes no animadas.", rid, px, py,
                      2426 / 200 if panel_id not in ("P8", "P10") else
                      (1056 / 200 if panel_id == "P8" else 1040 / 200), 1080 / 200)
        insert_pic(root, pic, before_name="Título")
        spid_next += 1

    # capas
    for i, lay in enumerate(layers["layers"], 1):
        if lay["id"] in skip:
            continue
        f = PANELS / panel_id / f"{panel_id}-L{i:02d}-{lay['id']}.png"
        if not f.exists():
            cand = sorted((PANELS / panel_id).glob(f"*{lay['id']}.png"))
            if not cand:
                log(f"    ! falta la capa {lay['id']} de {panel_id}")
                continue
            f = cand[0]
        name = pkg.add_media(f, slide_no)
        rid = pkg.rel_target(slide_no, f"../media/{name}")
        pic = new_pic(spid_next, f"Panel {panel_id} capa {lay['id']}", descr, rid,
                      px + lay["x"] / 200, py + lay["y"] / 200, lay["w"] / 200, lay["h"] / 200)
        insert_pic(root, pic, before_name="Título")
        spids[lay["id"]] = spid_next
        spid_next += 1

    # animación por grupos
    groups = PANEL_GROUPS.get(panel_id, [])
    order: list[int] = []
    for g in groups:
        order.extend(spids[l] for l in g if l in spids)
    for t in root.findall(q("p:timing")):
        root.remove(t)
    if order:
        root.append(fade_timing(order))
    return order


# ----------------------------------------------------------------------------- main
def main():
    alt = load_alt()
    pkg = Pkg(USER_BASE, WORK)
    log(f"Base: {USER_BASE.name} · {len(pkg.slides)} diapositivas")

    # 0) transiciones uniformes
    for n in range(1, 19):
        set_transition(pkg.slides[n])

    # 1) cabecera de clasificación: el documento es público en todas
    for n in (1, 2, 3):
        for sp in pkg.slides[n].iter(q("p:sp")):
            cn = sp.find(".//" + q("p:cNvPr"))
            if cn is not None and cn.get("name", "").startswith("Clasificación"):
                for p in sp.iter(q("a:p")):
                    set_paragraph(p, [("Clasificación de la información: Pública", {})])

    # 2) paneles
    for slide_no, panel_id in PANEL_SLIDE.items():
        order = rebuild_panel(pkg, slide_no, panel_id, alt)
        log(f"  diapo {slide_no:2} · {panel_id}: {len(order)} capas, {len(PANEL_GROUPS.get(panel_id, []))} clics")

    # 3) diapositiva 8 «Diagnóstico inicial»
    s8 = pkg.slides[8]
    tree = s8.find(q("p:cSld") + "/" + q("p:spTree"))
    t8 = shape_by_name(s8, "Título")
    if t8 is not None:
        ps = shape_paragraphs(t8)
        set_paragraph(ps[0], [("Diagnóstico ", {"size": 36, "bold": True, "color": NAVY, "font": "DM Sans"}),
                               ("inicial", {"size": 36, "bold": True, "color": GREEN, "font": "DM Sans"})])
        set_align(ps[0], "l")
    # subtítulo de contexto
    clone = etree.fromstring(etree.tostring(t8))
    cn = clone.find(".//" + q("p:cNvPr"))
    cn.set("id", "880"); cn.set("name", "Subtítulo de contexto")
    xf = clone.find(q("p:spPr") + "/" + q("a:xfrm"))
    xf.find(q("a:off")).set("x", str(int(0.60 * EMU))); xf.find(q("a:off")).set("y", str(int(1.42 * EMU)))
    xf.find(q("a:ext")).set("cx", str(int(6.60 * EMU))); xf.find(q("a:ext")).set("cy", str(int(0.50 * EMU)))
    for p in clone.iter(q("a:p")):
        set_paragraph(p, [("Objetivo específico 1: diagnosticar el proceso actual con entrevistas, "
                           "observación y una línea base de indicadores.",
                           {"size": 16, "color": "202A19", "font": "Work Sans"})])
        set_align(p, "just")
    tree.insert(list(tree).index(t8) + 1, clone)
    # video V7
    mp4 = pkg.add_media(VIDEO / "V7-diagnostico-inicial.mp4", 8, "mp4")
    poster = pkg.add_media(VIDEO / "V7-diagnostico-inicial-poster.png", 8, "png")
    rid_link = pkg.rel_target(8, f"../media/{mp4}", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/video")
    rid_embed = pkg.rel_target(8, f"../media/{mp4}", "http://schemas.microsoft.com/office/2007/relationships/media")
    rid_img = pkg.rel_target(8, f"../media/{poster}")
    pic = etree.fromstring(f"""<p:pic xmlns:p="{NS['p']}" xmlns:a="{NS['a']}" xmlns:r="{NS['r']}" xmlns:p14="{NS['p14']}">
 <p:nvPicPr><p:cNvPr id="881" name="Video V7 diagnóstico inicial" descr="Video animado de 18 segundos: el proceso anterior con herramientas dispersas, cómo se hizo el diagnóstico (reunión, entrevistas, observación y línea base) y los cuatro hallazgos preliminares que originan los requisitos. Representación ilustrativa elaborada a partir de la reunión con el área de Bienestar al Aprendiz."/>
  <p:cNvPicPr><a:picLocks noChangeAspect="1" noGrp="1"/></p:cNvPicPr>
  <p:nvPr><a:videoFile r:link="{rid_link}"/><p:extLst><p:ext uri="{{DAA4B4D4-6D71-4841-9C94-3DE7FCFB9230}}"><p14:media r:embed="{rid_embed}"/></p:ext></p:extLst></p:nvPr></p:nvPicPr>
 <p:blipFill><a:blip r:embed="{rid_img}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
 <p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:ln w="0"><a:noFill/></a:ln></p:spPr>
</p:pic>""")
    xf = pic.find(q("p:spPr") + "/" + q("a:xfrm"))
    xf.find(q("a:off")).set("x", str(int(0.60 * EMU))); xf.find(q("a:off")).set("y", str(int(2.00 * EMU)))
    xf.find(q("a:ext")).set("cx", str(int(6.60 * EMU))); xf.find(q("a:ext")).set("cy", str(int(4.95 * EMU)))
    tree.insert(list(tree).index(clone) + 1, pic)
    # panel P8 — se omite la capa «pie»: el video V7 ya lleva ese rótulo horneado y se
    # duplicaría en pantalla. El texto sigue en las notas del orador.
    order8 = rebuild_panel(pkg, 8, "P8", alt, skip={"pie"})
    # animación de la 8: el video arranca solo; las tarjetas del panel por clic
    for t in s8.findall(q("p:timing")):
        s8.remove(t)
    s8.append(media_timing(881, loop=False))
    log(f"  diapo  8 · video V7 + subtítulo + panel P8 ({len(order8)} capas)")

    # 4) diapositiva 7: fuera el encabezado viejo («proyectiva»), las tres tarjetas de pie del autor
    #    (sus fondos quedarían vacíos encima del panel) y la base del panel P4 heredada.
    s7 = pkg.slides[7]
    for name in ("Encabezado metodológico", "Texto Población", "Texto Instrumentos",
                 "Texto Análisis", "Fondo Población", "Fondo Instrumentos", "Fondo Análisis"):
        sh = shape_by_name(s7, name)
        if sh is not None:
            sh.getparent().remove(sh)
            log(f"  diapo  7 · fuera «{name}» (la metodología nueva va en el panel)")

    # 4b) diapositivas 2 y 3: el autor heredó de la plantilla anterior el fondo del panel P4
    #     (una línea punteada al pie sin contenido). Se retira.
    for n in (2, 3):
        for pic in list(all_pics(pkg.slides[n])):
            cn = pic.find(".//" + q("p:cNvPr"))
            if cn is not None and cn.get("name", "").startswith("Panel P4 base"):
                pic.getparent().remove(pic)
                log(f"  diapo  {n} · fuera el fondo heredado del panel P4")

    # 5) videos: medio nuevo y póster; se conserva la posición del autor salvo V4 (fondo horneado)
    for slide_no, vname in VIDEO_SLIDE.items():
        root = pkg.slides[slide_no]
        vids = [p for p in all_pics(root) if p.find(".//" + q("a:videoFile")) is not None]
        if not vids:
            log(f"  ! diapo {slide_no}: sin video")
            continue
        pic = vids[0]
        mp4 = pkg.add_media(VIDEO / f"{vname}.mp4", slide_no, "mp4")
        poster = pkg.add_media(VIDEO / f"{vname}-poster.png", slide_no, "png")
        rid_link = pkg.rel_target(slide_no, f"../media/{mp4}", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/video")
        rid_embed = pkg.rel_target(slide_no, f"../media/{mp4}", "http://schemas.microsoft.com/office/2007/relationships/media")
        rid_img = pkg.rel_target(slide_no, f"../media/{poster}")
        pic.find(".//" + q("a:videoFile")).set(R + "link", rid_link)
        med = pic.find(".//" + q("p14:media"))
        if med is not None:
            med.set(R + "embed", rid_embed)
        pic.find(".//" + q("a:blip")).set(R + "embed", rid_img)
        cn = pic.find(".//" + q("p:cNvPr"))
        cn.set("name", f"Video {vname}")
        set_descr(pic, f"Video de la presentación ({vname}). Se reproduce automáticamente al entrar en la diapositiva.")
        if vname == "V4-ia-local-demo":
            # el fondo del video está horneado para esta posición: debe coincidir con la onda
            set_pos(pic, 0.60, 1.95, 6.80, 4.28)
        log(f"  diapo {slide_no:2} · video {vname} sustituido")

    # 6) diapositivas 11 y 12 (IA Local): fondo claro y título con la paleta común
    for slide_no in (11, 12):
        root = pkg.slides[slide_no]
        cld = root.find(q("p:cSld"))
        bg = cld.find(q("p:bg"))
        if bg is not None:
            cld.remove(bg)
        bg = etree.Element(q("p:bg"))
        bgpr = etree.SubElement(bg, q("p:bgPr"))
        bf = etree.SubElement(bgpr, q("a:blipFill"))
        blip = etree.SubElement(bf, q("a:blip"))
        blip.set(R + "embed", pkg.rel_target(slide_no, "../media/image6.png"))
        etree.SubElement(bf, q("a:stretch"))
        cld.insert(0, bg)
        white = find_pic(root, r"Logotipo SENA \(blanco\)")
        if white is not None:
            white.getparent().remove(white)   # el logo verde ya viene en la onda del fondo
        tit = shape_by_name(root, "Título")
        if tit is not None:
            for p in shape_paragraphs(tit):
                for r in p.findall(q("a:r")):
                    rpr = r.find(q("a:rPr"))
                    if rpr is None:
                        continue
                    c = rpr.find(q("a:solidFill") + "/" + q("a:srgbClr"))
                    if c is None:
                        continue
                    if c.get("val") == "50E5F9":
                        c.set("val", GREEN)
                    elif c.get("val") == "FFFFFF":
                        c.set("val", NAVY)
        log(f"  diapo {slide_no:2} · fondo claro, logo a color y título con la paleta común")

    # 7) portada: subtítulo con la descriptor del proyecto y el semillero E-QUID
    s1 = pkg.slides[1]
    sub = shape_by_name(s1, "Subtítulo")
    if sub is not None:
        xf = sub.find(q("p:spPr") + "/" + q("a:xfrm"))
        xf.find(q("a:off")).set("x", str(int(0.95 * EMU))); xf.find(q("a:off")).set("y", str(int(1.45 * EMU)))
        xf.find(q("a:ext")).set("cx", str(int(4.70 * EMU))); xf.find(q("a:ext")).set("cy", str(int(1.30 * EMU)))
        set_shape_text(sub, [{"align": "just", "runs": [
            ("Plataforma web progresiva y multicanal para la gestión del área de Bienestar al Aprendiz, "
             "con aplicación de IA Local",
             {"size": 20, "color": "202A19", "font": "Work Sans"})]}])
    dat = shape_by_name(s1, "Datos del evento y del autor")
    if dat is not None:
        xf = dat.find(q("p:spPr") + "/" + q("a:xfrm"))
        xf.find(q("a:off")).set("y", str(int(5.62 * EMU)))
        xf.find(q("a:ext")).set("cy", str(int(0.62 * EMU)))
        set_shape_text(dat, [
            {"align": "l", "runs": [("Modalidad: Ponencia en Curso", {"size": 14, "bold": True,
                                                                      "color": "202A19", "font": "Work Sans"})]},
            {"align": "l", "runs": [("Semillero de investigación E-QUID", {"size": 12,
                                                                            "color": "55654B",
                                                                            "font": "Work Sans"})]},
        ])
    log("  diapo  1 · subtítulo del proyecto y «Semillero de investigación E-QUID»")

    # 8) cursiva en paréntesis (texto vivo) — Bibliografía queda con su formato APA
    for n in range(1, 19):
        if n == 17:
            continue
        italicise_parentheses(pkg.slides[n])
    log("  cursiva en paréntesis en el texto vivo (Bibliografía excluida)")

    # 9) notas del orador
    for n, txt in NOTES.items():
        set_notes(pkg, n, txt)
    log(f"  notas del orador reescritas ({len(NOTES)} diapositivas)")

    # 10) «Semillero SENNOVA» → «Semillero E-QUID»
    for n in range(1, 19):
        scopes = [pkg.slides[n]] + ([pkg.notes[n]] if n in pkg.notes else [])
        for sc in scopes:
            for t in sc.iter(q("a:t")):
                if t.text and "SENNOVA" in t.text:
                    t.text = (t.text.replace("semillero de investigación SENNOVA", "Semillero de investigación E-QUID")
                              .replace("Semillero de investigación SENNOVA", "Semillero de investigación E-QUID")
                              .replace("semillero SENNOVA", "Semillero E-QUID")
                              .replace("Semillero SENNOVA", "Semillero E-QUID"))
    log("  «Semillero SENNOVA» → «Semillero E-QUID»")

    # 11) bibliografía: fuera la guía de PI (SENA 2022) y dentro el Acuerdo 9 y el CONPES 4144.
    #     Las 20 referencias se reparten en dos columnas equilibraDas por altura estimada, porque
    #     la原来的 reparto dejaba la segunda columna desbordada por el borde inferior.
    bib = pkg.slides[17]
    col1 = shape_by_name(bib, "Bibliografía columna 1")
    col2 = shape_by_name(bib, "Bibliografía columna 2")
    for col in (col1, col2):
        if col is None:
            continue
        tx = col.find(q("p:txBody"))
        for p in list(tx.findall(q("a:p"))):
            if "Guía de propiedad intelectual SENNOVA" in para_text(p):
                tx.remove(p)
    if col1 is not None and col2 is not None:
        # 1) se recogen las entradas de las dos columnas, conservando el formato de cada una
        entradas = []
        for col in (col1, col2):
            tx = col.find(q("p:txBody"))
            for p in tx.findall(q("a:p")):
                txt = para_text(p).strip()
                if txt and not txt.startswith("Bibliograf"):
                    entradas.append(etree.fromstring(etree.tostring(p)))
        # 2) las dos nuevas, con el formato de una entrada existente
        Plantilla = entradas[0]
        nuevas = [
            "Acuerdo 9 de 2024. Reglamento del Aprendiz SENA. 5 de noviembre de 2024. Diario Oficial "
            "No. 52.947 de 21 de noviembre de 2024. Servicio Nacional de Aprendizaje. "
            "https://normograma.sena.edu.co/compilacion/docs/acuerdo_sena_0009_2024.htm",
            "CONPES 4144 de 2025. Política Nacional de Inteligencia Artificial. 14 de febrero de 2025. "
            "Departamento Nacional de Planeación. "
            "https://colaboracion.dnp.gov.co/CDT/Conpes/Económicos/4144.pdf",
        ]
        for txt in nuevas:
            p = etree.fromstring(etree.tostring(Plantilla))
            set_paragraph(p, [(txt, {"size": 11, "color": "202A19", "font": "Work Sans"})])
            ppr = p.find(q("a:pPr"))
            if ppr is not None:
                ppr.set("marL", "274320"); ppr.set("indent", "-274320"); ppr.set("algn", "just")
            entradas.append(p)
        # 3) reparto equilibrado por altura estimada (11 pt, interlínea 1,15, sangría francesa)
        def alto(p) -> float:
            txt = para_text(p)
            lineas = max(1, -(-len(txt) // 88))
            return lineas * 11 * 1.15 / 72

        total = sum(alto(p) for p in entradas)
        objetivo = total / 2
        acc, i = 0.0, 0
        for k, p in enumerate(entradas):
            if acc + alto(p) / 2 > objetivo and k > 0:
                i = k
                break
            acc += alto(p)
        else:
            i = len(entradas)
        mitad1, mitad2 = entradas[:i], entradas[i:]
        # si una columna queda muy desbalanceada, se mueve una entrada
        while abs(sum(alto(p) for p in mitad1) - sum(alto(p) for p in mitad2)) > 0.45 and len(mitad1) > 1:
            if sum(alto(p) for p in mitad1) > sum(alto(p) for p in mitad2):
                mitad1, mitad2 = mitad1[:-1], mitad1[-1:] + mitad2
            else:
                mitad1, mitad2 = mitad1 + [mitad2[0]], mitad2[1:]
        # 4) se escriben
        for col, grupo in ((col1, mitad1), (col2, mitad2)):
            tx = col.find(q("p:txBody"))
            for p in list(tx.findall(q("a:p"))):
                tx.remove(p)
            for p in grupo:
                tx.append(p)
            # interlínea algo menor y sin espaciado posterior: las 20 entradas deben caber
            for p in tx.findall(q("a:p")):
                ppr = p.find(q("a:pPr"))
                if ppr is None:
                    ppr = etree.Element(q("a:pPr"))
                    p.insert(0, ppr)
                ppr.set("algn", "just")
                ppr.set("marL", "274320"); ppr.set("indent", "-274320")
                ln = ppr.find(q("a:lnSpc"))
                if ln is None:
                    ln = etree.Element(q("a:lnSpc"))
                    ppr.insert(0, ln)
                for c in list(ln):
                    ln.remove(c)
                pct = etree.SubElement(ln, q("a:spcPct")); pct.set("val", "96000")
                for aft in ppr.findall(q("a:spcAft")):
                    ppr.remove(aft)
        log(f"  bibliografía: 20 referencias repartidas en 2 columnas ({len(mitad1)} + {len(mitad2)})")
    log("  bibliografía: fuera la guía de PI (SENA 2022); dentro el Acuerdo 9 de 2024 y el CONPES 4144")

    # 12) videos con reproducción automática
    for slide_no, vname in VIDEO_SLIDE.items():
        root = pkg.slides[slide_no]
        vids = [p for p in all_pics(root) if p.find(".//" + q("a:videoFile")) is not None]
        if not vids:
            continue
        spid = int(vids[0].find(".//" + q("p:cNvPr")).get("id"))
        if root.findall(q("p:timing")):
            continue  # la 8 ya tiene el suyo (video + panel)
        root.append(media_timing(spid, loop=vname in ("V1-hero-portada", "V3-arquitectura-flujo", "V6-cierre")))
    log("  reproducción automática de los videos activada")

    # 13) limpiar medios huérfanos (videos y pósteres viejos del autor) y escribir
    pkg.drop_unused_media()
    pkg.write(OUT_MAIN)
    log(f"  escrito: {OUT_MAIN.name} ({OUT_MAIN.stat().st_size // 1024 // 1024} MB)")

    tmp = WORK.parent / "sin_anim.pptx"
    with zipfile.ZipFile(OUT_MAIN) as zin, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            if re.match(r"ppt/slides/slide\d+\.xml$", item.filename):
                root = etree.fromstring(data)
                for t in root.findall(q("p:timing")):
                    root.remove(t)
                data = etree.tostring(root, xml_declaration=True, encoding="UTF-8", standalone=True)
            zout.writestr(item, data)
    shutil.copyfile(tmp, OUT_FLAT)
    log(f"  escrito: {OUT_FLAT.name}")

    # 14) el título de la diapositiva de módulos sigue siendo texto vivo de la base manual.
    for deck in (OUT_MAIN, OUT_FLAT):
        tmp2 = deck.with_suffix(".tmp")
        with zipfile.ZipFile(deck) as zin, zipfile.ZipFile(tmp2, "w", zipfile.ZIP_DEFLATED) as zout:
            for item in zin.infolist():
                data = zin.read(item.filename)
                if item.filename == "ppt/slides/slide10.xml":
                    data = data.replace("Nueve módulos, ".encode(), "Once módulos, ".encode())
                zout.writestr(item, data)
        shutil.move(tmp2, deck)
    log("  título de módulos: «Once módulos, una sola plataforma»")


if __name__ == "__main__":
    main()
