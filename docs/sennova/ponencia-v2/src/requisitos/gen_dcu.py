#!/usr/bin/env python3
"""Genera los diagramas de casos de uso del alcance vigente y los renderiza con PlantUML.

Fuente de verdad: `02-casos-de-uso.md` v0.2 (títulos y actor primario de cada CU) y
`01-ers-borrador-v0.1.md` v0.2 (módulos). Los .puml se escriben en assets/ y se renderizan
a SVG con PlantUML + Smetana (el mismo motor que usa el proyecto).
"""
from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

REQ = Path(__file__).resolve().parents[5] / "docs/01-requisitos"
ASSETS = REQ / "assets"
PLANTUML = Path.home() / ".local/share/plantuml/plantuml.jar"
DOC = REQ / "04-diagrama-casos-de-uso.md"

# ─────────────────────────────────────────────── datos desde los documentos de requisitos
def leer_cu() -> dict[str, dict]:
    txt = (REQ / "02-casos-de-uso.md").read_text(encoding="utf8")
    out = {}
    for m in re.finditer(r"### (CU-\d+): ([^\n]+)\n(.*?)(?=\n### |\Z)", txt, re.S):
        cid, titulo, cuerpo = m.group(1), m.group(2).strip(), m.group(3)
        act = re.search(r"\*\*Actor(?:es)? primari[oa]s?\*\*:\s*(.+)", cuerpo)
        mod = re.search(r"\*\*M[oó]dulo\*\*:\s*(.+)", cuerpo)
        out[cid] = {
            "titulo": titulo,
            "actor": act.group(1).strip() if act else "Usuario",
            "modulo": (mod.group(1).strip().split(" (")[0].replace(" en portería", "")
                       if mod else ""),
        }
    return out


def normalizar_actor(nombre: str) -> str:
    n = nombre.split("(")[0].strip()
    if n.startswith("Coordinación"):
        return "Coordinación de Bienestar"
    if n.startswith("Auxiliar"):
        return "Auxiliar de Bienestar"
    if n.startswith("Instructor"):
        return "Instructor / Director de ficha"
    if n.startswith("Vocero"):
        return "Vocero / Subvocero"
    if n.startswith("Aprendiz"):
        return "Aprendiz"
    if n.startswith("Superadmin") or n.startswith("Administrador"):
        return "Superadmin (TI)"
    if "IA Local" in n or n.startswith("Responsable"):
        return "Responsable de la IA Local"
    if n.startswith("Usuario"):
        return "Usuario"
    if n.startswith("Sistema"):
        return "Sistema"
    return n


MODULO_ORDEN = [
    "M4 Administración", "M9 Fichas por jornada", "M2 Notificaciones",
    "M10 Contactos de emergencia", "M6 Noticias y campañas", "M7 Encuestas",
    "M8 Reuniones y agenda", "M5 Informes", "M11 IA Local",
    "M1 Servicio de alimentación", "M3 Control de equipos portátiles",
]
SLUG = {
    "M4 Administración": "dcu-m4", "M9 Fichas por jornada": "dcu-m9",
    "M2 Notificaciones": "dcu-m2", "M10 Contactos de emergencia": "dcu-m10",
    "M6 Noticias y campañas": "dcu-m6", "M7 Encuestas": "dcu-m7",
    "M8 Reuniones y agenda": "dcu-m8", "M5 Informes": "dcu-m5",
    "M11 IA Local": "dcu-m11",
    "M1 Servicio de alimentación": "dcu-m1",
    "M3 Control de equipos portátiles": "dcu-m3",
}
# relaciones conservadas (solo entre CU vigentes)
RELACIONES = [("CU-19", "CU-18"), ("CU-25", "CU-18"), ("CU-30", "CU-18"), ("CU-32", "CU-18")]


def bloque_actor(nombre: str) -> str:
    """`actor "Nombre" as Alias` — sin saltos de línea dentro del literal."""
    alias = re.sub(r"[^A-Za-z0-9]", "", nombre.split("/")[0].split("(")[0].strip())[:4].upper()
    return f'actor "{nombre}" as {alias or "AC"}'


def puml_general(cus: dict) -> str:
    actores, vistos = [], set()
    for cid in sorted(cus, key=lambda c: int(c.split("-")[1])):
        a = normalizar_actor(cus[cid]["actor"])
        if a not in vistos:
            vistos.add(a)
            actores.append(a)
    L = ["@startuml dcu-general", "skinparam shadowing false",
         "skinparam packageStyle rectangle", "left to right direction", ""]
    for a in actores:
        if a == "Sistema":
            L.append('rectangle "Sistema" as SIS <<system>>')
        else:
            L.append(bloque_actor(a))
    L.append("")
    for modulo in MODULO_ORDEN:
        ids = [c for c in sorted(cus, key=lambda c: int(c.split("-")[1])) if cus[c]["modulo"] == modulo]
        if not ids:
            continue
        L.append(f'package "{modulo}" {{')
        for cid in ids:
            L.append(f'  usecase "{cid}\\n{cus[cid]["titulo"]}" as {cid.replace("-", "")}')
        L.append("}")
    L.append("")
    for base, inc in RELACIONES:
        L.append(f'"{base.replace("-", "")}" ..> "{inc.replace("-", "")}" : <<include>>')
    L.append("@enduml")
    return "\n".join(L)


def puml_modulo(modulo: str, cus: dict) -> str:
    ids = [c for c in sorted(cus, key=lambda c: int(c.split("-")[1])) if cus[c]["modulo"] == modulo]
    actores, vistos = [], set()
    for cid in ids:
        a = normalizar_actor(cus[cid]["actor"])
        if a not in vistos:
            vistos.add(a)
            actores.append(a)
    L = ["@startuml " + SLUG[modulo], "left to right direction",
         "skinparam packageStyle rectangle", f"title DCU-{SLUG[modulo][4:].upper()} — {modulo.split(' ', 1)[1]}", ""]
    for a in actores:
        if a == "Sistema":
            L.append('rectangle "Sistema" as SIS <<system>>')
        else:
            L.append(bloque_actor(a))
    L.append("")
    for cid in ids:
        L.append(f'usecase "{cid}\\n{cus[cid]["titulo"]}" as {cid.replace("-", "")}')
    L.append("")
    for base, inc in RELACIONES:
        if base in ids and inc in ids:
            L.append(f'"{base.replace("-", "")}" ..> "{inc.replace("-", "")}" : <<include>>')
    L.append("@enduml")
    return "\n".join(L)


def puml_vista(mods: list[str], nombre: str, titulo: str, cus: dict) -> str:
    L = ["@startuml " + nombre, "skinparam packageStyle rectangle", f"title {titulo}", ""]
    actores, vistos = [], set()
    for m in mods:
        for cid in [c for c in cus if cus[c]["modulo"] == m]:
            a = normalizar_actor(cus[cid]["actor"])
            if a not in vistos:
                vistos.add(a)
                actores.append(a)
    for a in actores:
        if a == "Sistema":
            L.append('rectangle "Sistema" as SIS <<system>>')
        else:
            L.append(bloque_actor(a))
    L.append("")
    for m in mods:
        ids = [c for c in sorted(cus, key=lambda c: int(c.split("-")[1])) if cus[c]["modulo"] == m]
        if not ids:
            continue
        L.append(f'package "{m}" {{')
        for cid in ids:
            L.append(f'  usecase "{cid}\\n{cus[cid]["titulo"]}" as {cid.replace("-", "")}')
        L.append("}")
    L.append("")
    for base, inc in RELACIONES:
        inA = any(cus[c]["modulo"] in mods for c in (base, inc))
        if inA:
            L.append(f'"{base.replace("-", "")}" ..> "{inc.replace("-", "")}" : <<include>>')
    L.append("@enduml")
    return "\n".join(L)


def main():
    cus = leer_cu()
    print(f"{len(cus)} casos de uso leídos de 02-casos-de-uso.md")
    ASSETS.mkdir(parents=True, exist_ok=True)

    pumls = {
        "dcu-general": puml_general(cus),
        "dcu-general-a": puml_vista(
            ["M4 Administración", "M9 Fichas por jornada", "M2 Notificaciones"],
            "dcu-general-a", "DCU-01A — Vista general: operación y comunicación (M4, M9, M2)", cus),
        "dcu-general-b": puml_vista(
            ["M10 Contactos de emergencia", "M6 Noticias y campañas", "M7 Encuestas",
             "M8 Reuniones y agenda", "M5 Informes", "M11 IA Local",
             "M1 Servicio de alimentación", "M3 Control de equipos portátiles"],
            "dcu-general-b", "DCU-01B — Vista general: atención, servicios e IA Local (M10, M6, M7, M8, M5, M11, M1, M3)", cus),
    }
    for m in MODULO_ORDEN:
        pumls[SLUG[m]] = puml_modulo(m, cus)

    # se escriben los .puml
    for nombre, cuerpo in pumls.items():
        (ASSETS / f"{nombre}.puml").write_text(cuerpo + "\n", encoding="utf8")
    print(f"{len(pumls)} archivos .puml escritos")

    # se renderizan los SVG
    if not PLANTUML.exists():
        print("PlantUML no disponible: no se renderizan los SVG")
        return 1
    fallos = 0
    for nombre in pumls:
        svg = ASSETS / f"{nombre}.svg"
        r = subprocess.run(
            ["java", "-Djava.awt.headless=true", "-jar", str(PLANTUML),
             "-tsvg", "-nometadata", "-Playout=smetana", "-charset", "UTF-8",
             str(ASSETS / f"{nombre}.puml")],
            capture_output=True, text=True, timeout=240)
        # válido = returncode 0 y el SVG contiene el título y formas dibujadas
        ok_svg = False
        if svg.exists():
            data = svg.read_text(encoding="utf8", errors="ignore")
            ok_svg = ('<text' in data and 'data-diagram-type' in data
                      and 'Error' not in data and len(data) > 1500)
        if r.returncode != 0 or not ok_svg:
            print(f"  ✗ {nombre}: {(r.stderr or r.stdout).strip()[:110]}")
            fallos += 1
        else:
            print(f"  ✓ {nombre}.svg ({svg.stat().st_size // 1024} KB)")
    return 1 if fallos else 0


if __name__ == "__main__":
    sys.exit(main())
