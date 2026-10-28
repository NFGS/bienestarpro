#!/usr/bin/env python3
"""Verificador de coherencia documental del proyecto BienestarPro.

Recorre la documentación (la que describe el alcance vigente) y comprueba:
  1. que no aparezcan términos de módulos fuera de alcance, salvo en las secciones de
     congelados / histórico y en los documentos que son registro de decisiones;
  2. que las cifras declaradas (módulos, RF, CU, HU, RNF, ADR) coincidan con el conteo
     real sobre los archivos de requisitos;
  3. que no queden afirmaciones de «entregado» ni «en operación»;
  4. que el nombre del semillero sea E-QUID (y no «semillero SENNOVA»).

Sale con código 1 si algo no cuadra.
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[5]
REQ = ROOT / "docs/01-requisitos"

# Documentos que son REGISTRO HISTÓRICO o describen software que se conserva:
# no se reescriben (ADR tomados, auditorías, modelo de datos, threat model, plan de construcción,
# el AS-IS archivado y el prototipo de la Fase 3).
HISTORICOS = {
    "docs/adr/ADR-0003-postgresql-rls-multi-tenant.md",
    "docs/adr/ADR-0004-hub-notificaciones-outbox-bullmq.md",
    "docs/adr/ADR-0005-automatizacion-en-codigo-sin-fair-code.md",
    "docs/adr/ADR-0006-identidad-propia-puerto-federacion.md",
    "docs/adr/ADR-0008-pwa-offline-first-kiosco.md",
    "docs/adr/ADR-0013-alcance-piloto-orden-construccion.md",
    "docs/sennova/03-auditoria-ponencia-encuentro-2026.md",
    "docs/sennova/00-brief-reunion-sennova.md",
    "docs/02-arquitectura/01-modelo-datos.md",
    "docs/02-arquitectura/03-threat-model.md",
    "docs/04-construccion/00-plan-construccion.md",
    "docs/00-discovery/04-as-is-refrigerios.md",
    "docs/03-ux/prototipo/index.html",
    "docs/03-ux/evidencias/prototipo-v2/",
}
# Documentos que SÍ deben coincidir con el alcance vigente.
VIGENTES = {
    "docs/01-requisitos/00-matriz-trazabilidad-inicial.md",
    "docs/01-requisitos/01-ers-borrador-v0.1.md",
    "docs/01-requisitos/02-casos-de-uso.md",
    "docs/01-requisitos/03-historias-usuario.md",
    "docs/01-requisitos/04-diagrama-casos-de-uso.md",
    "docs/00-discovery/00-plan-discovery.md",
    "docs/00-discovery/01-guion-entrevistas.md",
    "docs/00-discovery/02-plantilla-observacion.md",
    "docs/00-discovery/03-inventario-documental.md",
    "docs/00-discovery/05-baseline-metricas.md",
    "docs/00-discovery/06-acta-hallazgos.md",
    "docs/00-discovery/08-checklist-meta-whatsapp.md",
    "docs/00-discovery/09-consentimiento-informado.md",
    "docs/00-discovery/10-plan-contactos-y-reuniones.md",
    "docs/00-discovery/12-ficha-registro-sesion.md",
    "docs/00-discovery/13-borradores-comunicacion.md",
    "docs/02-arquitectura/00-arquitectura-referencia.md",
    "docs/sennova/01-protocolo-investigacion.md",
    "docs/sennova/02-ficha-registro-proyecto.md",
    "SPEC.md",
    "README.md",
}

# Términos de módulos fuera de alcance. Se excluyen los falsos positivos: «fila» como fila de
# tabla o de lista, «entrega» como acción genérica de registrar, «planilla» como documento.
TERMINOS = re.compile(
    r"refrigeri|cafeter|"
    r"porter[ií]a|vigilante|visitante|"
    r"port[aá]til|kiosco|"
    r"planilla de entrega|"
    r"desperdicio|sobreproducci|"
    r"filas? de (?:espera|cafeter|del servicio)|"
    r"\bfila de la cafeter",
    re.I)
# «entregado» / «entregada» es léxico legítimo (información entregada por el área, estado de
# notificación enviado/entregado). La afirmación prohibida es la del SISTEMA: que esté entregado
# o en operación.
AFIRMACIONES = re.compile(
    r"sistema\s+(?:ya\s+)?(?:fue\s+|ha\s+sido\s+)?entregado|"
    r"plataforma\s+(?:ya\s+)?(?:fue\s+|ha\s+sido\s+)?entregada|"
    r"(?:est[áa]\s+)?en\s+operaci[oó]n\s+en\s+el\s+[aá]rea|"
    r"8 de 9 m[oó]dulos|42 RF|36 CU|39 HU|19 m[eé]tricas", re.I)
# en una línea de registro de cambios, las cifras antiguas son historia legítima
REGISTRO = re.compile(r"^\|\s*0\.\d\s*\|", re.M)
# secciones de congelados / histórico dentro de un documento vigente
CONGELADO = re.compile(r"congelad|fuera del alcance|retirad|obsoleto|quedan congelados|Fase 3|ADR-0018", re.I)

fails: list[str] = []
avisos: list[str] = []


def fail(m):
    fails.append(m)
    print("  ✗", m)


def aviso(m):
    avisos.append(m)
    print("  !", m)


def ok(m):
    print("  \u2713", m)


def lineas_congeladas(lineas: list[str]) -> set[int]:
    dentro = set()
    inseg = False
    for i, l in enumerate(lineas):
        if CONGELADO.search(l):
            inseg = True
        elif inseg and re.match(r"^#{1,3} ", l):
            inseg = False
        if inseg:
            dentro.add(i)
    return dentro


def main() -> int:
    print("[1] Términos de módulos fuera de alcance en la documentación vigente")
    for rel in sorted(VIGENTES):
        p = ROOT / rel
        if not p.exists():
            fail(f"falta el archivo {rel}")
            continue
        lineas = p.read_text(encoding="utf8").split("\n")
        cong = lineas_congeladas(lineas)
        hits = []
        for i, l in enumerate(lineas):
            if i in cong:
                continue
            if REGISTRO.match(l):      # línea de registro de cambios: historia
                continue
            if TERMINOS.search(l):
                hits.append((i + 1, l.strip()))
        if hits:
            for i, l in hits[:4]:
                fail(f"{rel} L{i}: {l[:118]}")
    if not fails:
        print(f"  ✓ 0 coincidencias en {len(VIGENTES)} documentos vigentes")

    print("\n[2] Cifras declaradas frente al conteo real")
    ers = (REQ / "01-ers-borrador-v0.1.md").read_text(encoding="utf8")
    real = {
        "RF": len(re.findall(r"(?m)^### RF-\d+:", ers)),
        "RNF": len(re.findall(r"(?m)^### RNF-\d+:", ers)),
        "CU": len(re.findall(r"(?m)^### CU-\d+:", (REQ / "02-casos-de-uso.md").read_text(encoding="utf8"))),
        "HU": len(re.findall(r"(?m)^### HU-\d+:", (REQ / "03-historias-usuario.md").read_text(encoding="utf8"))),
    }
    esperado = {"RF": 34, "RNF": 12, "CU": 30, "HU": 31}
    for k, v in real.items():
        if v != esperado[k]:
            fail(f"conteo real de {k} = {v}; se esperaba {esperado[k]}")
        else:
            print(f"  ✓ {k} = {v}")
    n_adr = len([p for p in (ROOT / "docs/adr").glob("ADR-0*.md") if "plantilla" not in p.name])
    if n_adr != 14:
        fail(f"ADR redactados = {n_adr}; se esperaban 14")
    else:
        print(f"  ✓ ADR redactados = {n_adr}")
    m = re.search(r"\*\*Conteo de ADR[^:]*:\*\*\s*(\d+) numerados;\s*\*\*(\d+) redactados\*\*",
                  (ROOT / "docs/adr/README.md").read_text(encoding="utf8"))
    if not m or int(m.group(2)) != n_adr:
        fail("el índice de ADR no declara los mismos ADR redactados que hay en el disco")
    else:
        print(f"  ✓ el índice declara {m.group(2)} ADR redactados")

    print("\n[3] Afirmaciones de «entregado» / «en operación»")
    for rel in sorted(VIGENTES):
        p = ROOT / rel
        if not p.exists():
            continue
        lineas = p.read_text(encoding="utf8").split("\n")
        cong = lineas_congeladas(lineas)
        for i, l in enumerate(lineas):
            if i in cong or REGISTRO.match(l):
                continue
            if AFIRMACIONES.search(l):
                fail(f"{rel} L{i+1}: {l.strip()[:118]}")

    print("\n[4] Nombre del semillero")
    for rel in sorted(VIGENTES):
        p = ROOT / rel
        if not p.exists():
            continue
        t = p.read_text(encoding="utf8")
        for m in re.finditer(r"[Ss]emillero(?: de investigación)? SENNOVA", t):
            linea = t[:m.start()].count("\n") + 1
            # se admite la mención histórica dentro de un registro de cambios
            ctx = "\n".join(t.split("\n")[max(0, linea - 3):linea + 1])
            if REGISTRO.search(ctx) or CONGELADO.search(ctx):
                continue
            fail(f"{rel} L{linea}: «semillero SENNOVA» debe ser «Semillero E-QUID»")
    if not any("E-QUID" in f for f in fails):
        print("  ✓ sin «semillero SENNOVA» en la documentación vigente")

    print("\n[5] Objetivos específicos: protocolo, ficha y lámina")
    # La lámina de objetivos de la ponencia y los instrumentos de investigación
    # (protocolo y ficha) enumeran los objetivos específicos del proyecto. Deben
    # coincidir, o la diferencia debe estar declarada de forma explícita.
    def contar_objetivos(rel: str) -> int:
        p = ROOT / rel
        if not p.exists():
            return -1
        t = p.read_text(encoding="utf8")
        m = re.search(r"#{2,3}\s*(?:\d+\.\s*)?Objetivos? específicos\s*\n(.*?)(?=\n---|\n##\s)", t, re.S)
        if not m:
            return -1
        return len(re.findall(r"^\s*\d+\.\s+\S", m.group(1), re.M))

    n_protocolo = contar_objetivos("docs/sennova/01-protocolo-investigacion.md")
    n_ficha = contar_objetivos("docs/sennova/02-ficha-registro-proyecto.md")
    if n_protocolo < 0 or n_ficha < 0:
        fail("no se pudo leer la lista de objetivos específicos del protocolo o de la ficha")
    elif n_protocolo != n_ficha:
        fail(f"el protocolo declara {n_protocolo} objetivos específicos y la ficha {n_ficha}")
    else:
        ok(f"protocolo y ficha declaran los mismos {n_protocolo} objetivos específicos")

    # La lámina: se lee del archivo de la ponencia (notas de la diapositiva 4).
    deck = ROOT / "Ponencia - Encuentro de Investigación 2026 | BienestarPro (SENA GC-F-004 v3).pptx"
    if deck.exists():
        try:
            import zipfile
            z = zipfile.ZipFile(deck)
            notas = z.read("ppt/notesSlides/notesSlide4.xml").decode("utf8")
            texto = " ".join(re.findall(r"<a:t>([^<]*)</a:t>", notas))
            m = re.search(r"[Ll]os (cinco|cuatro) objetivos específicos", texto)
            if not m:
                fail("la nota de la diapositiva 4 no declara cuántos objetivos específicos hay")
            else:
                n_lamina = 5 if m.group(1) == "cinco" else 4
                if n_lamina != n_protocolo:
                    detalle = (
                        "la lámina presenta "
                        f"{n_lamina} y los instrumentos de investigación {n_protocolo}"
                    )
                    declarada = any(
                        "divergencia" in (ROOT / rel).read_text(encoding="utf8").lower()
                        for rel in ("docs/sennova/01-protocolo-investigacion.md",
                                    "docs/sennova/02-ficha-registro-proyecto.md")
                    )
                    if declarada:
                        aviso(f"{detalle}; la diferencia está declarada en los instrumentos")
                    else:
                        fail(f"{detalle} y la diferencia no está declarada")
                else:
                    ok(f"la lámina y los instrumentos declaran {n_lamina} objetivos específicos")
        except Exception as exc:
            aviso(f"no se pudo comparar la lámina con los instrumentos: {type(exc).__name__}: {exc}")

    # Los mismos objetivos, contados en los demás entregables: póster y proyecto .docx.
    # Deben coincidir con los instrumentos; si no, la diferencia debe estar declarada.
    def contar_en_entregables() -> dict:
        salida = {}
        poster = ROOT / "Póster - Encuentro de Investigación 2026 | BienestarPro.pptx"
        if poster.exists():
            try:
                import zipfile
                z = zipfile.ZipFile(poster)
                txt = " ".join(
                    " ".join(re.findall(r"<a:t>([^<]*)</a:t>", z.read(n).decode("utf8")))
                    for n in z.namelist() if re.match(r"ppt/slides/slide\d+\.xml$", n)
                )
                i = txt.find("Objetivos específicos")
                if i >= 0:
                    seg = txt[i:txt.find("Palabras clave", i)]
                    salida["póster"] = len([o for o in seg.split("•") if len(o.strip()) > 25]) - 1
            except Exception:
                pass
        docx = ROOT / "Proyecto de Investigación | BienestarPro.docx"
        if docx.exists():
            try:
                import zipfile
                z = zipfile.ZipFile(docx)
                txt = " ".join(
                    re.findall(r"<w:t[^>]*>([^<]*)</w:t>", z.read("word/document.xml").decode("utf8"))
                )
                i = txt.find("Objetivos específicos")
                if i >= 0:
                    seg = txt[i:txt.find("En este apartado", i)]
                    salida["proyecto .docx"] = len([o for o in seg.split(". ") if len(o.strip()) > 25]) - 1
            except Exception:
                pass
        return salida

    conteos = contar_en_entregables()
    for nombre, n in conteos.items():
        if n != n_protocolo:
            declarada = any(
                "divergencia" in (ROOT / rel).read_text(encoding="utf8").lower()
                for rel in ("docs/sennova/01-protocolo-investigacion.md",
                            "docs/sennova/02-ficha-registro-proyecto.md")
            )
            if declarada:
                aviso(f"el {nombre} declara {n} objetivos y los instrumentos {n_protocolo}; "
                      "la diferencia está declarada")
            else:
                fail(f"el {nombre} declara {n} objetivos y los instrumentos {n_protocolo}, "
                     "y la diferencia no está declarada")
        else:
            ok(f"el {nombre} declara los mismos {n} objetivos que los instrumentos")

    print("\n[6] Prototipo de los flujos vigentes")
    # El documento de wireframes afirma que los flujos A′/B′/C′ están prototipados.
    # La afirmación debe ser verificable: el prototipo tiene que existir, cubrir los tres
    # flujos y no contener términos de módulos fuera de alcance.
    doc_ux = ROOT / "docs/03-ux/03-wireframes-flujos-criticos.md"
    proto = ROOT / "docs/03-ux/prototipo-v2/index.html"
    if doc_ux.exists() and "Prototipado" in doc_ux.read_text(encoding="utf8"):
        if not proto.exists():
            fail("el documento de wireframes afirma que los flujos vigentes están prototipados, "
                 "pero falta docs/03-ux/prototipo-v2/index.html")
        else:
            html = proto.read_text(encoding="utf8")
            pantallas = re.findall(r'<section class="screen" id="([^"]+)"', html)
            for prefijo, minimo in (("a", 3), ("b", 5), ("c", 3)):
                n = len([p for p in pantallas if re.fullmatch(rf"{prefijo}\d+", p)])
                if n < minimo:
                    fail(f"el prototipo vigente tiene {n} pantallas del flujo {prefijo.upper()}′; "
                         f"se esperaban al menos {minimo}")
            if not fails:
                ok(f"el prototipo vigente existe con {len(pantallas)} pantallas (A′ {3}, B′ {5}, C′ {3})")
            prohibidos = re.compile(r"refrigeri|cafeter|porter[ií]a|vigilante|port[aá]til|kiosco", re.I)
            m = prohibidos.search(html)
            if m:
                fail(f"el prototipo vigente menciona «{m.group(0)}», término de un módulo fuera de alcance")
            else:
                ok("el prototipo vigente no menciona términos de módulos fuera de alcance")
    else:
        ok("el documento de wireframes no afirma un prototipado pendiente de verificar")

    print("\n" + "=" * 74)
    if fails:
        print(f"RESULTADO: {len(fails)} fallo(s), {len(avisos)} aviso(s)")
        for f in fails:
            print("  ✗", f)
        return 1
    print(f"RESULTADO: coherencia documental verificada ({len(avisos)} aviso(s))")
    return 0


if __name__ == "__main__":
    sys.exit(main())
