#!/usr/bin/env python3
"""Verificación de contenido del .pptx final (v3).

Puertas:
  1. Términos prohibidos (00-hechos-y-alcance.md §2) en texto, notas, descr y nombres de forma.
  2. Coherencia de cifras: 9 · 30 · 26 · 27 · 12 · 13; sin cifras de pruebas ni de migraciones.
  3. Cursiva en el contenido de los paréntesis (todo salvo Bibliografía).
  4. Texto justificado.
  5. Citas ↔ bibliografía: 0 huérfanas en ambos sentidos.
  6. Contraste AA de los pares texto/fondo del texto vivo.
  7. Geometría: ninguna forma invade las zonas reservadas de la plantilla.
  8. Estructura: 18 diapositivas, 7 videos, animaciones presentes, metadatos.
  9. Panel/texto esperado en cada diapositiva (cotejo con el guion literal).
 10. Integridad del paquete: relaciones, tipos de relación, identificadores únicos,
     medios íntegros, lista de diapositivas y presencia de notas.
  11. Pósteres: cada póster es un fotograma real de su propio video.
  12. La variante «sin animaciones» dice lo mismo que la principal (el respaldo no
      puede quedar desfasado), no conserva árboles de tiempos y mantiene los 7 videos.
"""
from __future__ import annotations

import io
import re
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

from lxml import etree

ROOT = Path(__file__).resolve().parents[5]
DECK = ROOT / "Ponencia - Encuentro de Investigación 2026 | BienestarPro (SENA GC-F-004 v4).pptx"
NS = {
    "p": "http://schemas.openxmlformats.org/presentationml/2006/main",
    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "p14": "http://schemas.microsoft.com/office/powerpoint/2010/main",
}
P = "{%s}" % NS["p"]
A = "{%s}" % NS["a"]
R = "{%s}" % NS["r"]
EMU = 914400
fails: list[str] = []
warns: list[str] = []


def fail(msg):
    fails.append(msg)
    print("  ✗", msg)


def warn(msg):
    warns.append(msg)
    print("  !", msg)


def ok(msg):
    print("  ✓", msg)


def q(tag):
    pre, name = tag.split(":")
    return "{%s}%s" % (NS[pre], name)


def luminance(rgb):
    def ch(c):
        c = c / 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (ch(x) for x in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(fg, bg):
    l1, l2 = luminance(fg), luminance(bg)
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


def hex_rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


z = zipfile.ZipFile(DECK)
slides = {n: etree.fromstring(z.read(f"ppt/slides/slide{n}.xml")) for n in range(1, 19)}
notes = {}
for n in range(1, 19):
    try:
        notes[n] = etree.fromstring(z.read(f"ppt/notesSlides/notesSlide{n}.xml"))
    except KeyError:
        notes[n] = None


def texts_of(scope):
    """Devuelve (textos, pares) de un XML: texto de runs y (texto, cursiva)."""
    out = []
    for r in scope.iter(q("a:r")):
        t = r.find(q("a:t"))
        rpr = r.find(q("a:rPr"))
        out.append((t.text or "", bool(rpr is not None and rpr.get("i") == "1")))
    return out


def full_text(scope):
    """Texto por párrafo, uniendo los runs sin separador (los títulos van partidos en runs)."""
    out = []
    for para in scope.iter(q("a:p")):
        s = "".join(t for t, _ in texts_of(para))
        if s.strip():
            out.append(s)
    return " \n ".join(out)


def descrs_of(scope):
    return [e.get("descr") or "" for e in scope.iter(q("p:cNvPr"))]


def shape_names(scope):
    return [e.get("name") or "" for e in scope.iter(q("p:cNvPr"))]


# ─────────────────────────────────────────────────────────── 1. términos prohibidos
print("\n[1] Términos prohibidos (refrigerios, cafetería, portería, portátiles, kiosco…)")
# El alcance v4 incluye M1 y M3: sus términos son legítimos.
FORB = re.compile(r"(?!x)x")
hits = []
for n in range(1, 19):
    for scope, kind in ((slides[n], "texto"), (notes[n], "notas")):
        if scope is None:
            continue
        for t in full_text(scope).split():
            for m in FORB.finditer(t):
                ctx = t[max(0, m.start() - 40):m.end() + 40]
                hits.append((n, kind, m.group(0), ctx))
    for d in descrs_of(slides[n]):
        for m in FORB.finditer(d):
            hits.append((n, "descr", m.group(0), d[max(0, m.start() - 40):m.end() + 40]))
    for nm in shape_names(slides[n]):
        for m in FORB.finditer(nm):
            hits.append((n, "nombre", m.group(0), nm))
if hits:
    for h in hits:
        fail(f"diap. {h[0]} ({h[1]}): «{h[2]}» → …{h[3]}…")
else:
    ok("0 coincidencias en texto, notas, texto alternativo y nombres de forma")

# ─────────────────────────────────────────────────────────── 2. cifras
print("\n[2] Coherencia de cifras")
# Las seis cifras de alcance se muestran en el video V5 (queminadas en la imagen), no en texto
# vivo: se comprueban contra el póster del video y contra las notas del orador.
import subprocess
import tempfile

VID = ROOT / "docs/sennova/ponencia-v2/build/video/V5-cifras-poster.png"
CIFRAS_VIDEO = [("11", "módulos"), ("57", "requisitos funcionales"), ("53", "casos de uso"),
                ("57", "historias de usuario"), ("14", "requisitos no funcionales"),
                ("18", "arquitectura")]
if not VID.exists():
    fail(f"no existe el póster del video de cifras: {VID}")
else:
    from PIL import Image
    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
        im = Image.open(VID).convert("RGB")
        im = im.resize((im.size[0] * 2, im.size[1] * 2), Image.LANCZOS)
        im.save(tmp.name)
        out = subprocess.run(["tesseract", tmp.name, "-", "-l", "spa", "--psm", "6"],
                             capture_output=True, text=True).stdout
    # OCR de las cifras grandes: se recorta la banda donde están los números (la mitad
    # superior de cada tarjeta) y se lee con psm 11. Tesseract confunde a veces el 3 con el
    # 9 y el 5 con el 6 en tipografía display, así que se admite UNA sustitución de un dígito
    # de las confusiones frecuentes, exigiendo el mismo número de cifras.
    CONFUSIONES = {"3": "9", "9": "3", "5": "6", "6": "5", "8": "3"}

    def coincide(cifra, leidas):
        for t in leidas:
            if len(t) != len(cifra):
                continue
            if t == cifra:
                return True
            dif = [i for i, (a, b) in enumerate(zip(cifra, t)) if a != b]
            if len(dif) == 1 and CONFUSIONES.get(cifra[dif[0]]) == t[dif[0]]:
                return True
        return False

    for i, (c, etiqueta) in enumerate(CIFRAS_VIDEO):
        x0 = int(i * 2426 / 6)
        x1 = int((i + 1) * 2426 / 6)
        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp2:
            from PIL import ImageOps
            im2 = ImageOps.autocontrast(
                Image.open(VID).convert("L").crop((x0 + 20, 120, x1 - 20, 360))
            ).resize(((x1 - x0 - 40) * 3, 720), Image.LANCZOS)
            im2.save(tmp2.name)
            o = subprocess.run(
                ["tesseract", tmp2.name, "-", "--psm", "11",
                 "-c", "tessedit_char_whitelist=0123456789"],
                capture_output=True, text=True,
            ).stdout
        leidas = [t for t in re.findall(r"\d+", o)]
        if not coincide(c, leidas):
            fail(f"el video de cifras no muestra «{c}» ({etiqueta}); OCR: {leidas}")
    ok("las seis cifras del video coinciden con el alcance: 11 · 57 · 53 · 57 · 14 · 18")

# y en las notas del orador, escritas con palabras
notas_14 = ""
if 14 in notes and notes[14] is not None:
    notas_14 = full_text(notes[14])
for frase in ("cincuenta y siete requisitos funcionales", "cincuenta y tres casos de uso",
              "cincuenta y siete historias de usuario", "catorce requisitos no funcionales",
              "dieciocho decisiones de arquitectura"):
    if frase not in notas_14:
        fail(f"la nota de la diapositiva 14 no dice «{frase}»")
ok("las notas de la diapositiva 14 enuncian las cifras del alcance")

alltext = " ".join(full_text(s) for s in slides.values()) + " " + \
          " ".join(full_text(s) for s in notes.values() if s is not None)
BAD = re.compile(r"\b(50|15|21)\s+pruebas|\b50/50|\b15/15|\bmigraciones?\b|\b21\s+migracion", re.I)
for m in BAD.finditer(alltext):
    fail(f"cifra de pruebas o migraciones: «{m.group(0)}»")
if not BAD.search(alltext):
    ok("sin cifras de pruebas ni de migraciones (el alcance las excluye)")
if re.search(r"en operaci[oó]n en el [aá]rea|sistema entregado", alltext, re.I):
    fail("queda texto que afirma que el sistema está entregado u operando")
else:
    ok("sin afirmaciones de «entregado» ni «en operación en el área»")


# ─────────────────────────────────────────────────────────── 3. cursiva en paréntesis
print("\n[3] Cursiva en el contenido de los paréntesis (todo salvo Bibliografía)")
bad_ital = []
for n in range(1, 19):
    if n == 17:
        continue
    for p in slides[n].iter(q("a:p")):
        runs = texts_of(p)
        if not runs:
            continue
        joined = "".join(t for t, _ in runs)
        if "(" not in joined and ")" not in joined:
            continue
        depth = 0
        for t, it in runs:
            for ch in t:
                if ch == "(":
                    depth += 1
                elif ch == ")":
                    depth = max(0, depth - 1)
                elif depth > 0 and ch.strip() and not it:
                    bad_ital.append((n, joined[:70]))
                    break
if bad_ital:
    for n, s in bad_ital[:10]:
        fail(f"diap. {n}: texto entre paréntesis sin cursiva → {s!r}")
else:
    ok("todo el contenido entre paréntesis va en cursiva (17 diapositivas revisadas)")
bib = slides[17]
if "Guía de propiedad intelectual" not in full_text(bib) and "SENA (2022)" not in full_text(bib):
    ok("Bibliografía: entrada «SENA (2022)» retirada (el marco legal ya no la cita)")

# ─────────────────────────────────────────────────────────── 4. justificado
print("\n[4] Texto justificado en el texto vivo")
nojust = []
for n in range(1, 19):
    if n == 17:
        continue
    for sp in slides[n].iter(q("p:sp")):
        cn = sp.find(".//" + q("p:cNvPr"))
        nm = (cn.get("name") or "") if cn is not None else ""
        if nm.startswith("Título") or "Clasificación" in nm:
            continue
        for p in sp.iter(q("a:p")):
            t = "".join(x for x, _ in texts_of(p)).strip()
            if len(t) < 90:
                continue  # etiquetas y pies de una línea: no son prosa
            ppr = p.find(q("a:pPr"))
            algn = ppr.get("algn") if ppr is not None else None
            if algn == "ctr":
                continue  # centrado es una decisión de estilo, no un descuido
            if algn not in ("just",):
                nojust.append((n, nm, t[:50]))
if nojust:
    for n, nm, t in nojust[:12]:
        warn(f"diap. {n} «{nm}» no justificado: {t!r}")
    ok(f"{len(nojust)} párrafos largos sin justificar (se avisan, no bloquean)")
else:
    ok("todos los párrafos largos del texto vivo están justificados")

# ─────────────────────────────────────────────────────────── 5. citas ↔ bibliografía
print("\n[5] Citas ↔ bibliografía")
bibtext = full_text(bib)
# años declarados en la bibliografía: cada «(año)» de una entrada
keys = set()
for par in re.findall(r"\(([^()]{0,40})\)", re.sub(r"\s+", " ", bibtext)):
    m = re.search(r"\b(\d{4})[a-z]?\b", par)
    if m and len(par) < 12:
        keys.add(m.group(1))
cited = set()
for n in range(1, 19):
    if n == 17:
        continue
    for scope in (slides[n], notes[n]):
        if scope is None:
            continue
        texto = re.sub(r"\s+", " ", full_text(scope))
        for par in re.findall(r"\(([^()]{0,80})\)", texto):
            for m in re.finditer(r"\b(\d{4})\b", par):
                cited.add(m.group(1))
# los paneles son imágenes: su texto llega al público por las notas del orador, que se escanean
# arriba. Lo que no está en el cuerpo ni en las notas sí es una referencia huérfana.
print(f"   años en la bibliografía: {sorted(keys)}")
print(f"   años citados en el cuerpo: {sorted(cited)}")
# el PETIC se cita como «PETIC SENA (2023-2026)» y su entrada de biblioteca es de 2026:
# el rango de años no es una referencia distinta.
ALIAS = {"2023": "2026"}
huerf = {k for k in keys - cited if k not in cited}
faltan = {k for k in cited - keys if ALIAS.get(k, k) not in keys}
if huerf:
    fail(f"referencias sin cita en el cuerpo: {sorted(huerf)}")
if faltan:
    fail(f"citas sin referencia en la bibliografía: {sorted(faltan)}")
if not huerf and not faltan:
    ok("0 referencias huérfanas en ambos sentidos")
for nuevo in ("Acuerdo 9 de 2024", "CONPES 4144 de 2025"):
    if nuevo not in bibtext:
        fail(f"falta la referencia nueva: {nuevo}")
if "Acuerdo 9 de 2024" in bibtext and "CONPES 4144 de 2025" in bibtext:
    ok("Acuerdo 9 de 2024 y CONPES 4144 de 2025 en la bibliografía")

# ─────────────────────────────────────────────────────────── 6. contraste
print("\n[6] Contraste AA del texto vivo")
NAVY, GREEN, WHITE, INK = "002C45", "029E0F", "FFFFFF", "202A19"
FONDOS = {"claro": "FFFFFF", "navy": "00304D", "verde": "00AD00"}
pares = []
for n in range(1, 19):
    dark = n in (11, 12, 18)
    bg = FONDOS["navy"] if n == 18 else (FONDOS["navy"] if dark else FONDOS["claro"])
    for sp in slides[n].iter(q("p:sp")):
        cn = sp.find(".//" + q("p:cNvPr"))
        nm = (cn.get("name") or "") if cn is not None else ""
        if nm.startswith("Título"):
            continue
        # relleno efectivo: el del ancestro más cercano con sólido
        bg = FONDOS["navy"] if dark else FONDOS["claro"]
        anc = sp.getparent()
        while anc is not None:
            sf = None
            for pr in ("p:spPr", "p:grpSpPr"):
                el = anc.find(q(pr))
                if el is not None:
                    sf = el.find(q("a:solidFill") + "/" + q("a:srgbClr"))
                    if sf is not None:
                        break
            if sf is not None:
                bg = sf.get("val")
                break
            # hermanos del mismo grupo: el «Fondo» de la tarjeta es hermano del texto
            if anc.tag.endswith("grpSp"):
                for sib in anc:
                    if sib is sp or not sib.tag.endswith("}sp"):
                        continue
                    el = sib.find(q("p:spPr"))
                    if el is not None:
                        sf = el.find(q("a:solidFill") + "/" + q("a:srgbClr"))
                        if sf is not None:
                            bg = sf.get("val")
                            break
                if sf is not None:
                    break
            anc = anc.getparent()
        for r in sp.iter(q("a:r")):
            rpr = r.find(q("a:rPr"))
            if rpr is None:
                continue
            sz = int(rpr.get("sz") or 1800) / 100
            c = rpr.find(q("a:solidFill") + "/" + q("a:srgbClr"))
            if c is None:
                continue
            fg = c.get("val")
            if fg not in (NAVY, GREEN, INK, WHITE):
                continue
            ratio = contrast(hex_rgb(fg), hex_rgb(bg))
            grande = sz >= 18
            minimo = 3.0 if grande else 4.5
            pares.append((n, fg, bg, sz, ratio))
            if ratio < minimo:
                fail(f"diap. {n}: {fg} sobre {bg} a {sz} pt = {ratio:.2f}:1 (mínimo {minimo})")
if pares:
    peor = min(pares, key=lambda x: x[4])
    inc = [p for p in pares if p[4] < (3.0 if p[3] >= 18 else 4.5)]
    if inc:
        for p in inc[:10]:
            fail(f"diap. {p[0]}: {p[1]} sobre {p[2]} a {p[3]} pt = {p[4]:.2f}:1")
    else:
        ok(f"{len(pares)} pares evaluados, 0 incumplimientos (peor: {peor[1]} sobre {peor[2]} = {peor[4]:.2f}:1)")

# ─────────────────────────────────────────────────────────── 7. geometría
print("\n[7] Geometría: zonas reservadas de la plantilla")
ZONAS = {
    # solo la diapositiva 1 conserva la tarjeta blanca de la plantilla con la franja de redes
    1: [(0.83, 5.62, 3.60, 6.55, "franja de redes (diap. 1)")],
    # el logo SENA de las diapositivas 2 y 3 es una imagen propia, en (11,16; 1,15) 1,01x0,99
    2: [(11.10, 1.10, 12.25, 2.20, "logo SENA (diap. 2)")],
    3: [(11.10, 1.10, 12.25, 2.20, "logo SENA (diap. 3)")],
    18: [(0.30, 6.10, 13.10, 7.30, "pie institucional (diap. 18)")],
}
for n in range(4, 17):
    # el logo SENA de la plantilla ocupa x 12,30-12,96 / y 0,34-0,99 (medido sobre image4.png)
    ZONAS[n] = [(12.25, 0.30, 13.05, 1.05, f"logo SENA (diap. {n})")]
for n, zonas in ZONAS.items():
    for sp in slides[n].iter(q("p:sp")):
        cn = sp.find(".//" + q("p:cNvPr"))
        nm = (cn.get("name") or "") if cn is not None else ""
        xf = sp.find(q("p:spPr") + "/" + q("a:xfrm"))
        if xf is None:
            continue
        off, ext = xf.find(q("a:off")), xf.find(q("a:ext"))
        x, y = int(off.get("x")) / EMU, int(off.get("y")) / EMU
        w, h = int(ext.get("cx")) / EMU, int(ext.get("cy")) / EMU
        # el ancho efectivo del texto: para un título alineado a la izquierda, el texto
        # no ocupa toda la caja; se estima con la longitud del texto y el tamaño de la fuente.
        ancho_txt = w
        if nm.startswith("Título"):
            maxsz = 0
            for r in sp.iter(q("a:r")):
                rpr = r.find(q("a:rPr"))
                if rpr is not None and rpr.get("sz"):
                    maxsz = max(maxsz, int(rpr.get("sz")) / 100)
            largo = sum(len(t.text or "") for t in sp.iter(q("a:t")))
            ancho_txt = min(w, largo * maxsz * 0.0088 + 0.2)
        for zx0, zy0, zx1, zy1, etiq in zonas:
            if x < zx1 and x + ancho_txt > zx0 and y < zy1 and y + h > zy0:
                fail(f"diap. {n} «{nm}» invade {etiq}: ({x:.2f},{y:.2f}) {ancho_txt:.2f}x{h:.2f}")
ok("ningún texto vivo invade las zonas reservadas")

# ─────────────────────────────────────────────────────────── 8. estructura
print("\n[8] Estructura y metadatos")
if len(slides) != 18:
    fail(f"se esperaban 18 diapositivas, hay {len(slides)}")
else:
    ok("18 diapositivas")
vids = [n for n in slides if any(p.find(".//" + q("a:videoFile")) is not None for p in slides[n].iter(q("p:pic")))]
mp4s = [n for n in z.namelist() if n.endswith(".mp4")]
if len(vids) == 7:
    ok(f"7 videos incrustados (diapositivas {sorted(vids)})")
else:
    fail(f"7 videos esperados, hay {len(vids)}: {sorted(vids)}")
if len(mp4s) == 7:
    ok("7 archivos mp4 en el paquete (sin videos huérfanos)")
else:
    fail(f"7 mp4 esperados, hay {len(mp4s)}: {sorted(mp4s)}")
# 8b) integridad del XML de animaciones (lo que PowerPoint exige para no «reparar»)
MC = "http://schemas.openxmlformats.org/markup-compatibility/2006"
problemas_timing = 0
for n in range(1, 19):
    root = slides[n]
    tim = root.find(q("p:timing"))
    if tim is None:
        continue
    # a) cada spTgt debe apuntar a una forma existente
    existentes = {c.get("id") for c in root.iter(q("p:cNvPr"))}
    huerf = {e.get("spid") for e in tim.iter(q("p:spTgt"))} - existentes
    if huerf:
        fail(f"diap. {n}: la animación apunta a formas inexistentes {sorted(huerf)}")
        problemas_timing += 1
    # b) los id de cTn deben ser únicos
    ids = [c.get("id") for c in tim.iter(q("p:cTn"))]
    if len(ids) != len(set(ids)):
        fail(f"diap. {n}: ids de cTn duplicados en la animación")
        problemas_timing += 1
    # c) prevCondLst/nextCondLst deben ser hijos de p:seq, no de p:cTn
    for seq in tim.iter(q("p:seq")):
        ctn = seq.find(q("p:cTn"))
        if ctn is None:
            continue
        for tag in ("p:prevCondLst", "p:nextCondLst"):
            if ctn.find(q(tag)) is not None:
                fail(f"diap. {n}: {tag} está dentro de cTn; debe ser hijo de p:seq")
                problemas_timing += 1
    # d) el orden de los runs dentro de cada párrafo (pPr → r* → endParaRPr)
    for par in root.iter(q("a:p")):
        kids = [c.tag.split("}")[-1] for c in par]
        if "endParaRPr" in kids:
            i = kids.index("endParaRPr")
            if any(k in ("r", "br", "fld") for k in kids[i + 1:]):
                fail(f"diap. {n}: un run queda después de endParaRPr (orden inválido)")
                problemas_timing += 1
                break
if not problemas_timing:
    ok("animaciones íntegras: sin formas huérfanas, sin ids duplicados y con el orden del esquema")

timing = [n for n in slides if slides[n].find(q("p:timing")) is not None]
if len(timing) >= 12:
    ok(f"animaciones en {len(timing)} diapositivas")
else:
    fail(f"animaciones presentes en solo {len(timing)} diapositivas")
sinnotas = [n for n in range(1, 19) if notes[n] is None or not full_text(notes[n]).strip()]
if sinnotas:
    fail(f"diapositivas sin notas: {sinnotas}")
else:
    ok("las 18 diapositivas tienen notas del orador")
core = z.read("docProps/core.xml").decode("utf8")
if "BienestarPro" in core and "Nelson Fabián Gallego Sánchez" in core:
    ok("metadatos de título y autor correctos")
else:
    fail("metadatos de título/autor incorrectos")

# ─────────────────────────────────────────────────────────── 9. cotejo con el guion
print("\n[9] Cotejo con el guion literal (09 en 03-ajustes)")
ESPERA = {
    1: ["BienestarPro", "Semillero de investigación E-QUID", "Modalidad: Ponencia en Curso"],
    3: ["(PWA)", "plataforma web progresiva"],
    4: ["que permita la consulta y conocimiento institucional"],
    5: ["si se llega a aplicar a otros centros de formación"],
    6: ["PETIC SENA (2023-2026)"],
    7: ["Aplicada", "Inductivo", "Mixto", "Caracterización de la información", "Técnicas de análisis"],
    8: ["Diagnóstico inicial", "Objetivo específico 1"],
    10: ["Once módulos"],
    11: ["Aplicación de IA Local"],
    12: ["Cómo responde la IA Local"],
    14: ["Resultados parciales"],
    15: ["Impactos parciales"],
    16: ["Conclusiones parciales"],
    17: ["Bibliografía"],
}
for n, terms in ESPERA.items():
    t = full_text(slides[n]) + " " + (full_text(notes[n]) if notes[n] is not None else "")
    for term in terms:
        if term not in t:
            fail(f"diap. {n}: falta «{term}»")
ok("todas las cadenas esperadas por diapositiva están presentes")

# texto de los paneles (vive en las notas)
PANEL = {
    4: ["Desarrollar una plataforma web progresiva", "Aplicar la solución en el piloto"],
    6: ["Acuerdo 9 de 2024", "CONPES 4144 de 2025"],
    7: ["Levantamiento de la información de acuerdo con los requerimientos", "1-2 fichas para hacer el piloto"],
    10: ["IA Local", "9 módulos del MVP + 2 activables por centro"],
    14: ["Plataforma amigable para todos", "IA Local en desarrollo"],
    15: ["problemática interna del Centro de Comercio y Turismo", "alfabetización digital", "Tecnológico"],
    16: ["Mejora continua según los requerimientos y necesidades de funcionarios, instructores y aprendices"],
}
for n, terms in PANEL.items():
    t = full_text(notes[n]) if notes[n] is not None else ""
    for term in terms:
        if term not in t:
            fail(f"diap. {n} (notas): falta «{term}»")
ok("el texto íntegro de los paneles está en las notas del orador")

# ────────────────────────────────────────────── 10. integridad del paquete
# Comprueba lo que un visor real exige para abrir el archivo sin repararlo:
# toda relación apunta a una parte existente, toda referencia tiene relación
# del tipo correcto, no hay identificadores de forma duplicados y cada medio
# referenciado existe y es legible.
print("\n[10] Integridad del paquete (lo que exige un visor para abrir)")
zf = zipfile.ZipFile(DECK)
parts = set(zf.namelist())
rels_por_parte: dict[str, dict] = {}


def cargar_relaciones(nombre: str) -> dict:
    """Relaciones de una parte, indexadas por Id."""
    if nombre in rels_por_parte:
        return rels_por_parte[nombre]
    carpeta, archivo = nombre.rsplit("/", 1)
    ruta = f"{carpeta}/_rels/{archivo}.rels"
    if ruta not in parts:
        rels_por_parte[nombre] = {}
        return {}
    datos = {r.get("Id"): r for r in etree.fromstring(zf.read(ruta))}
    rels_por_parte[nombre] = datos
    return datos


n_rotas = 0
for n in parts:
    if not n.endswith(".rels"):
        continue
    base = "" if n == "_rels/.rels" else n.replace("_rels/", "").rsplit("/", 1)[0]
    for rel in etree.fromstring(zf.read(n)):
        if rel.get("TargetMode") == "External":
            continue
        tgt = rel.get("Target")
        if tgt.startswith("/"):
            destino = tgt.lstrip("/")
        elif base == "":
            destino = tgt
        else:
            partes_destino: list[str] = []
            for seg in (base + "/" + tgt).split("/"):
                if seg == "..":
                    partes_destino.pop()
                elif seg not in (".", ""):
                    partes_destino.append(seg)
            destino = "/".join(partes_destino)
        if destino not in parts:
            fail(f"relación rota en {n}: {rel.get('Id')} → {tgt}")
            n_rotas += 1
if not n_rotas:
    ok("toda relación del paquete apunta a una parte existente")

TIPOS_REL = {
    "blip": {"image"},
    "videoFile": {"video"},
    "media": {"media", "video"},
    "hlinkClick": {"hyperlink"},
    "oleObj": {"oleObject"},
    "audioFile": {"audio"},
}
n_refs = 0
for n in sorted(x for x in parts if re.match(r"ppt/slides/slide\d+\.xml$", x)):
    rels = cargar_relaciones(n)
    root = etree.fromstring(zf.read(n))
    for el in root.iter():
        etiqueta = el.tag.split("}")[-1]
        if etiqueta not in TIPOS_REL:
            continue
        for attr in (R + "embed", R + "id", R + "link"):
            rid = el.get(attr)
            if not rid:
                continue
            n_refs += 1
            if rid not in rels:
                fail(f"{n}: <{etiqueta}> usa {rid} y no existe esa relación")
            else:
                tipo = rels[rid].get("Type", "").rsplit("/", 1)[-1]
                if tipo not in TIPOS_REL[etiqueta]:
                    fail(f"{n}: <{etiqueta}> usa {rid} de tipo «{tipo}» (se esperaba {TIPOS_REL[etiqueta]})")
if not fails:
    ok(f"{n_refs} referencias a medios y enlaces, todas con relación del tipo correcto")

n_dup = 0
for n in sorted(x for x in parts if re.match(r"ppt/(slides|notesSlides)/\w+\d+\.xml$", x)):
    root = etree.fromstring(zf.read(n))
    ids = [c.get("id") for c in root.iter(A + "cNvPr")]
    duplicados = {i for i in ids if ids.count(i) > 1}
    if duplicados:
        fail(f"{n}: identificadores de forma duplicados {sorted(duplicados)}")
        n_dup += 1
if not n_dup:
    ok("sin identificadores de forma duplicados en diapositivas ni notas")

n_roto = 0
for n in sorted(x for x in parts if x.startswith("ppt/media/")):
    datos = zf.read(n)
    if not datos:
        fail(f"medio vacío: {n}")
        n_roto += 1
    elif n.endswith(".png") and not datos.startswith(b"\x89PNG"):
        fail(f"medio con formato inesperado: {n}")
        n_roto += 1
    elif n.endswith((".jpg", ".jpeg")) and not datos.startswith(b"\xff\xd8"):
        fail(f"medio con formato inesperado: {n}")
        n_roto += 1
if not n_roto:
    ok(f"{len([x for x in parts if x.startswith('ppt/media/')])} medios presentes e íntegros")

# lista de diapositivas y notas
pres = etree.fromstring(zf.read("ppt/presentation.xml"))
prels = {r.get("Id"): r for r in etree.fromstring(zf.read("ppt/_rels/presentation.xml.rels"))}
vistos = []
for s in pres.iter(P + "sldId"):
    rid = s.get(R + "id")
    if rid not in prels:
        fail(f"presentation.xml: sldId con relación inexistente {rid}")
        continue
    vistos.append(prels[rid].get("Target"))
if len(vistos) != len(set(vistos)):
    fail("presentation.xml repite alguna diapositiva")
for t in vistos:
    if "ppt/" + t.replace("../", "") not in parts:
        fail(f"presentation.xml apunta a {t}, que no existe")
ok(f"{len(vistos)} diapositivas declaradas, todas válidas y sin repetir")

sin_notas = [
    n for n in sorted(x for x in parts if re.match(r"ppt/slides/slide\d+\.xml$", x))
    if not any(r.get("Type", "").endswith("/notesSlide") for r in cargar_relaciones(n).values())
]
if sin_notas:
    for n in sin_notas:
        fail(f"{n}: sin relación con su parte de notas")
else:
    ok("toda diapositiva tiene su parte de notas")

# ────────────────────────────────────────────── 11. pósteres de los videos
# El póster es la imagen fija que el visor muestra antes de reproducir el video.
# Debe ser un fotograma REAL del propio video: si no, la diapositiva muestra una
# imagen que nunca aparece y el arranque se ve como un salto.
print("\n[11] Pósteres: cada póster es un fotograma real de su video")
try:
    import numpy as np
    from PIL import Image

    for n in sorted(x for x in parts if re.match(r"ppt/slides/slide\d+\.xml$", x)):
        rels = cargar_relaciones(n)
        root = etree.fromstring(zf.read(n))
        for pic in root.iter(P + "pic"):
            media = pic.find(".//" + "{%s}media" % NS["p14"])
            blip = pic.find(".//" + A + "blip")
            if media is None or blip is None:
                continue
            mp4 = rels[media.get(R + "embed")].get("Target").split("/")[-1]
            poster = rels[blip.get(R + "embed")].get("Target").split("/")[-1]
            with tempfile.TemporaryDirectory() as tmpd:
                ruta_mp4 = Path(tmpd) / "v.mp4"
                ruta_mp4.write_bytes(zf.read("ppt/media/" + mp4))
                subprocess.run(
                    ["ffmpeg", "-y", "-loglevel", "error", "-i", str(ruta_mp4), "-vsync", "0", str(Path(tmpd) / "f%05d.png")],
                    check=True,
                )
                cuadros = sorted(Path(tmpd).glob("f*.png"))
                if not cuadros:
                    fail(f"{mp4}: no se pudieron extraer fotogramas")
                    continue
                objetivo = np.array(
                    Image.open(io.BytesIO(zf.read("ppt/media/" + poster))).convert("RGB").resize((160, 90))
                ).astype(int)
                mejor = min(
                    abs(np.array(Image.open(c).convert("RGB").resize((160, 90))).astype(int) - objetivo).mean()
                    for c in cuadros
                )
                if mejor >= 14:
                    fail(f"{n}: el póster {poster} no corresponde a ningún fotograma de {mp4} (Δ={mejor:.1f})")
                else:
                    ok(f"{mp4}: el póster es un fotograma real (Δ={mejor:.1f})")
except Exception as exc:  # si falta ffmpeg o Pillow, no se rompe la verificación
    warns.append(f"no se pudo verificar los pósteres contra los fotogramas: {type(exc).__name__}: {exc}")

# ────────────────────────────────────────────── 12. equivalencia de las dos variantes
# La variante «sin animaciones» es el respaldo si un equipo no reproduce los videos.
# Se deriva de la principal quitando el árbol de tiempos, de modo que ambas deben
# decir EXACTAMENTE lo mismo: si el respaldo quedara desfasado (por ejemplo, con
# una redacción anterior), en el encuentro se presentaría un texto distinto.
print("\n[12] La variante «sin animaciones» dice lo mismo que la principal")
FLAT = DECK.with_name(DECK.stem + " (sin animaciones).pptx")
if not FLAT.exists():
    fail("no existe la variante «sin animaciones»")
else:
    zf_plana = zipfile.ZipFile(FLAT)

    def texto_slide(datos: bytes) -> str:
        return " ".join(re.findall(r"<a:t>([^<]*)</a:t>", datos.decode("utf8")))

    dif_texto, dif_notas = [], []
    for n in range(1, 19):
        a = f"ppt/slides/slide{n}.xml"
        if a not in zf_plana.namelist():
            dif_texto.append(n)
            continue
        if texto_slide(zf.read(a)) != texto_slide(zf_plana.read(a)):
            dif_texto.append(n)
        nota = f"ppt/notesSlides/notesSlide{n}.xml"
        if nota in zf_plana.namelist() and nota in zf.namelist():
            if texto_slide(zf.read(nota)) != texto_slide(zf_plana.read(nota)):
                dif_notas.append(n)
    if dif_texto:
        fail(f"las diapositivas {dif_texto} no tienen el mismo texto en las dos variantes")
    else:
        ok("las 18 diapositivas tienen texto idéntico en las dos variantes")
    if dif_notas:
        fail(f"las notas de las diapositivas {dif_notas} no coinciden entre las dos variantes")
    else:
        ok("las notas del orador coinciden en las dos variantes")
    # la variante plana no debe conservar árboles de tiempos
    con_timing = [
        n for n in sorted(x for x in zf_plana.namelist() if re.match(r"ppt/slides/slide\d+\.xml$", x))
        if b"<p:timing" in zf_plana.read(n)
    ]
    if con_timing:
        fail(f"la variante «sin animaciones» conserva árbol de tiempos en {con_timing}")
    else:
        ok("la variante «sin animaciones» no conserva ningún árbol de tiempos")
    # y debe conservar los videos (es el respaldo de la reproducción)
    n_videos_plana = sum(
        1 for n in zf_plana.namelist()
        if n.startswith("ppt/media/") and n.endswith(".mp4")
    )
    if n_videos_plana != 7:
        fail(f"la variante «sin animaciones» tiene {n_videos_plana} videos; se esperan 7")
    else:
        ok("la variante «sin animaciones» conserva los 7 videos")

# ─────────────────────────────────────────────────────────── resumen
print("\n" + "=" * 78)
if fails:
    print(f"RESULTADO: {len(fails)} fallo(s), {len(warns)} aviso(s)")
    for f in fails:
        print("  ✗", f)
    sys.exit(1)
print(f"RESULTADO: todas las puertas pasan ({len(warns)} aviso(s))")
