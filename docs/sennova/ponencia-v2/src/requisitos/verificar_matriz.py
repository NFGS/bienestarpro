#!/usr/bin/env python3
"""Verifica la matriz de los 57 RF: filas, estado y pruebas citadas existentes.

Una fila OK no puede contener `[prevista]` ni citar un archivo .spec/.test que no exista.
Las filas PARCIAL/FALTA pueden conservar pruebas previstas, pero deben estar justificadas.
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[5]
MATRIX = ROOT / "docs/01-requisitos/05-matriz-trazabilidad.md"
failures: list[str] = []

text = MATRIX.read_text(encoding="utf8")
rows = [line for line in text.splitlines() if re.match(r"\|\s*RF-\d+\s*\|", line)]
if len(rows) != 57:
    failures.append(f"la matriz tiene {len(rows)} filas RF; se esperan 57")

counts = {"OK": 0, "PARCIAL": 0, "FALTA": 0}
for line in rows:
    cells = [cell.strip() for cell in line.strip("|").split("|")]
    rf = cells[0]
    test = cells[4]
    status = cells[6].replace(" †", "").strip()
    if status not in counts:
        failures.append(f"{rf}: estado «{status}» no reconocido")
        continue
    counts[status] += 1
    if status == "OK" and "[prevista]" in test:
        failures.append(f"{rf}: está OK pero cita una prueba prevista")
    for raw in re.findall(r"`([^`]+\.(?:spec|test)\.(?:ts|tsx)|[^`]+\.mjs)`", test):
        candidates = [
            ROOT / "apps/api/src" / raw,
            ROOT / "apps/web/src" / raw,
            ROOT / "apps/web" / raw,
            ROOT / raw,
        ]
        if not any(candidate.is_file() for candidate in candidates):
            failures.append(f"{rf}: prueba citada inexistente: {raw}")

summary = re.search(r"\| \*\*Total\*\* \| \*\*(\d+)\*\* \| \*\*(\d+)\*\* \| \*\*(\d+)\*\* \| \*\*57\*\* \|", text)
if not summary:
    failures.append("no se encontró el total del resumen")
else:
    expected = tuple(int(value) for value in summary.groups())
    actual = (counts["OK"], counts["PARCIAL"], counts["FALTA"])
    if expected != actual:
        failures.append(f"resumen {expected} no coincide con las filas {actual}")

if failures:
    print("RESULTADO: matriz con fallos")
    for failure in failures:
        print("  ✗", failure)
    sys.exit(1)
print(f"RESULTADO: matriz verificada ({counts['OK']} OK · {counts['PARCIAL']} PARCIAL · {counts['FALTA']} FALTA)")
