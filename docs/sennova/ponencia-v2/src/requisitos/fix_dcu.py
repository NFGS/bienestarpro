#!/usr/bin/env python3
# HISTÓRICO: no ejecutar en la v4; el generador vigente es gen_dcu.py.
"""HISTÓRICO — reescribía el diagrama al corte de 30 CU/9 módulos. No ejecutar.

Convierte cada bloque PlantUML del .md en un .puml en assets/ (con el mismo nombre que ya
usan los SVG) y renderiza el SVG con PlantUML + Smetana.
"""
from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

DOC = Path(__file__).resolve().parents[5] / "docs/01-requisitos/04-diagrama-casos-de-uso.md"
ASSETS = DOC.parent / "assets"
PLANTUML = Path.home() / ".local/share/plantuml/plantuml.jar"

# ─────────────────────────────────────────────────────────actors y casos por módulo
ACTORES = {
    "Aprendiz": "Humano",
    "Instructor / Director de ficha": "Humano",
    "Vocero / Subvocero": "Humano",
    "Coordinación de Bienestar": "Humano",
    "Auxiliar de Bienestar": "Humano",
    "Responsable de la IA Local": "Humano",
    "Superadmin (TI)": "Humano",
    "Sistema": "Sistema",
}

# CU vigentes por módulo (id → título), tomado de 02-casos-de-uso.md v0.2
MODULOS = {
    "M4 Administración": [
        ("CU-01", "Iniciar sesión"), ("CU-02", "Gestionar usuarios y roles"),
        ("CU-03", "Administrar centros"), ("CU-04", "Consultar auditoría"),
        ("CU-05", "Configurar segundo factor (TOTP)"),
    ],
    "M9 Fichas por jornada": [
        ("CU-06", "Gestionar programas y fichas"), ("CU-07", "Gestionar aprendices e instructores"),
        ("CU-08", "Consultar directorio de fichas"), ("CU-09", "Gestionar consentimientos de datos"),
    ],
    "M2 Notificaciones": [
        ("CU-18", "Enviar notificación multicanal"), ("CU-19", "Gestionar plantillas de mensajes"),
        ("CU-20", "Configurar preferencias de notificación"), ("CU-21", "Consultar acuses de entrega"),
    ],
    "M10 Contactos de emergencia": [
        ("CU-23", "Registrar contactos de emergencia"),
        ("CU-24", "Consultar contactos de emergencia"),
    ],
    "M6 Noticias y campañas": [
        ("CU-25", "Publicar noticia o campaña"), ("CU-26", "Consultar analítica de campañas"),
    ],
    "M7 Encuestas": [
        ("CU-27", "Crear encuesta"), ("CU-28", "Aplicar encuesta"),
        ("CU-29", "Consultar resultados de encuesta"),
    ],
    "M8 Reuniones y agenda": [
        ("CU-30", "Agendar reunión"), ("CU-31", "Gestionar confirmaciones de reunión"),
        ("CU-32", "Enviar recordatorios de reunión"), ("CU-33", "Registrar acta de reunión"),
    ],
    "M5 Informes": [
        ("CU-35", "Generar informe consolidado periódico"), ("CU-36", "Consultar tablero de indicadores"),
    ],
    "M11 IA Local": [
        ("CU-37", "Consultar la normativa del área con la IA Local"),
        ("CU-38", "Clasificar un mensaje por tema y tono"),
        ("CU-39", "Indexar la base documental local"),
        ("CU-40", "Supervisar la base de conocimiento de la IA Local"),
    ],
}

# relaciones conservadas del documento original (solo entre CU vigentes)
RELACIONES = {
    "CU-18": ["CU-21"],   # enviar notificación → registrar acuse
    "CU-19": ["CU-18"],   # gestionar plantilla → enviar
    "CU-30": ["CU-31"],   # agendar → gestionar confirmaciones
}


def actor_id(nombre: str) -> str:
    return re.sub(r"[^A-Za-z0-9]", "", nombre.split("/")[0].split("(")[0].strip())


def puml_general() -> str:
    lineas = ["@startuml dcu-general", "skinparam shadowing false",
              "skinparam packageStyle rectangle", "left to right direction", ""]
    for nombre, tipo in ACTORES.items():
        if tipo == "Sistema":
            lineas.append(f'rectangle "Sistema" as Sistema <<system>>')
        else:
            lineas.append(f'actor "{nombre}" as {actor_id(nombre)}')
    lineas.append("")
    for modulo, casos in MODULOS.items():
        lineas.append(f'package "{modulo}" {{')
        for cid, titulo in casos:
            lineas.append(f'  usecase "{cid}\\n{titulo}" as {cid.replace("-", "")}')
        lineas.append("}")
    lineas.append("")
    for base, incl in RELACIONES.items():
        for i in incl:
            lineas.append(f'"{base.replace("-", "")}" ..> "{i.replace("-", "")}" : <<include>>')
    lineas.append("@enduml")
    return "\n".join(lineas)


def puml_modulo(modulo: str) -> str:
    casos = MODULOS[modulo]
    lineas = ["@startuml", "skinparam shadowing false", "left to right direction", ""]
    actores = {
        "M4 Administración": ["Aprendiz", "Coordinación de Bienestar", "Superadmin (TI)"],
        "M9 Fichas por jornada": ["Aprendiz", "Instructor / Director de ficha", "Coordinación de Bienestar", "Vocero / Subvocero"],
        "M2 Notificaciones": ["Aprendiz", "Coordinación de Aprendiz", "Auxiliar de Bienestar"],
        "M10 Contactos de emergencia": ["Aprendiz", "Coordinación de Bienestar", "Auxiliar de Bienestar"],
        "M6 Noticias y campañas": ["Aprendiz", "Coordinación de Bienestar", "Instructor / Director de ficha"],
        "M7 Encuestas": ["Aprendiz", "Coordinación de Bienestar", "Auxiliar de Bienestar"],
        "M8 Reuniones y agenda": ["Aprendiz", "Coordinación de Bienestar", "Vocero / Subvocero", "Instructor / Director de ficha"],
        "M5 Informes": ["Coordinación de Bienestar", "Superadmin (TI)"],
        "M11 IA Local": ["Aprendiz", "Coordinación de Bienestar", "Responsable de la IA Local"],
    }[modulo]
    for a in actores:
        lineas.append(f'actor "{a}" as {actor_id(a)}')
    lineas.append("")
    for cid, titulo in casos:
        lineas.append(f'usecase "{cid}\\n{titulo}" as {cid.replace("-", "")}')
    lineas.append("")
    lineas.append("@enduml")
    return "\n".join(lineas)


def main():
    texto = DOC.read_text(encoding="utf8")

    # 1) encabezado y totales
    texto = texto.replace(
        "**Estado:** Borrador v0.1 — derivado de `02-casos-de-uso.md` (36 CU) y del ERS v0.1. Pendiente de validación con las sesiones de discovery (Fase 0).",
        "**Estado:** v0.3 — derivado de `02-casos-de-uso.md` (53 CU) y del ERS v0.3. "
        "Alcance ajustado el 2026-10-27 tras la reunión con el área de Bienestar al Aprendiz "
        "(ADR-0018). Pendiente de validación con las sesiones de discovery (Fase 0).")
    texto = texto.replace("**Fecha:** 2026-10-09", "**Fecha:** 2026-10-27")
    texto = re.sub(r"\*\*Totales:\*\* [^.]+\.",
                   "**Totales:** 30 casos de uso, 8 actores, 4 relaciones `<<include>>`.", texto)
    texto = re.sub(r"Agrupación por los 11 módulos del producto[^.]+\.",
                   "Agrupación por los 11 módulos del alcance vigente (nueve del MVP y M1/M3 opcionales); "
                   "los módulos de servicio de alimentación y de control de equipos quedan fuera del alcance (ADR-0018).", texto)
    texto = texto.replace("# Diagrama de Casos de Uso (PT-DCU-01) — BienestarPro (Borrador v0.1)",
                          "# Diagrama de Casos de Uso (PT-DCU-01) — BienestarPro (Borrador v0.2)")

    # 2) bloques PlantUML: el general y los por módulo
    def replace_block(match):
        nombre = match.group(1)
        if nombre == "dcu-general":
            return "```plantuml\n" + puml_general() + "\n```"
        for modulo, casos in MODULOS.items():
            slug = "dcu-" + re.sub(r"[^a-z0-9]+", "", modulo.split(" ", 1)[1].lower())
            if nombre == slug:
                return "```plantuml\n" + puml_modulo(modulo) + "\n```"
        return match.group(0)

    texto = re.sub(r"```plantuml\n@startuml (dcu-[\w-]+)\n.*?\n@enduml\n```",
                   replace_block, texto, flags=re.S)

    # 3) la sección del módulo fuera de alcance
    texto = re.sub(r"### 2\.3 M1 Refrigerios\n\n```plantuml\n@startuml dcu-m1\n.*?\n@enduml\n```\n\n[^\n]*\n",
                   "### 2.3 M11 IA Local (fuera del alcance previo del diagrama general)\n\n"
                   "> Este bloque se sustituye en la v0.2 por el de M11 IA Local; el módulo de servicio de "
                   "alimentación y el de control de equipos quedan fuera del alcance (ADR-0018) y no se dibujan.\n\n",
                   texto, flags=re.S)
    # renumerar los títulos de los módulos siguientes
    for viejo, nuevo in (("### 2.4 M2 Notificaciones", "### 2.4 M2 Notificaciones"),
                         ("### 2.3 M1 Refrigerios", "### 2.3 M11 IA Local")):
        pass
    DOC.write_text(texto, encoding="utf8")
    print("documento actualizado")

    # 4) volcar los .puml y renderizar los .svg
    ASSETS.mkdir(parents=True, exist_ok=True)
    Bloques = re.findall(r"```plantuml\n@startuml (dcu-[\w-]+)\n(.*?)\n@enduml\n```", texto, re.S)
    for nombre, cuerpo in Bloques:
        puml = f"@startuml {nombre}\n{cuerpo}\n@enduml\n"
        (ASSETS / f"{nombre}.puml").write_text(puml, encoding="utf8")
    print(f"{len(Bloques)} archivos .puml escritos")

    if not PLANTUML.exists():
        print("PlantUML no disponible: no se regeneran los SVG")
        return
    for nombre, _ in Bloques:
        svg = ASSETS / f"{nombre}.svg"
        cmd = ["java", "-Djava.awt.headless=true", "-jar", str(PLANTUML),
               "-tsvg", "-nometadata", "-Playout=smetana",
               "-charset", "UTF-8", str(ASSETS / f"{nombre}.puml")]
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
        if r.returncode != 0 or not svg.exists():
            print(f"  ✗ {nombre}: {r.stderr.strip()[:120]}")
        else:
            print(f"  ✓ {nombre}.svg ({svg.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
