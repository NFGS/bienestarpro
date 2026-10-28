#!/usr/bin/env python3
"""Registra la firma del ADR-0018 y propaga el cambio a los documentos que lo citan.

Uso:
    python3 docs/adr/firmar_adr_0018.py --nombre "Nombre del líder" --fecha 2026-10-28

Qué hace, en un solo paso:
  1. cambia el estado del ADR-0018 de «Aceptada (pendiente de firma…)» a
     «Aceptada y firmada»;
  2. rellena la fila del líder del semillero en el bloque «Aprobación»;
  3. actualiza la fila del ADR-0018 y la bitácora del índice `docs/adr/README.md`;
  4. comprueba que no quede ninguna referencia a la firma pendiente.

No hace nada si el ADR ya está firmado, y **no firma en nombre de nadie**: exige
un nombre explícito y deja constancia de quién firmó y cuándo.

Sale con código 1 si el ADR no está en el estado esperado o si la comprobación
final falla.
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ADR = ROOT / "docs/adr/ADR-0018-alcance-cierre-modulos-y-conservacion-codigo.md"
INDICE = ROOT / "docs/adr/README.md"

fails: list[str] = []


def fail(m):
    fails.append(m)
    print(f"  ✗ {m}")


def ok(m):
    print(f"  ✓ {m}")


def main() -> int:
    ap = argparse.ArgumentParser(description="Registra la firma del ADR-0018.")
    ap.add_argument("--nombre", required=True, help="Nombre de quien firma (líder del semillero).")
    ap.add_argument("--fecha", required=True, help="Fecha de la firma (AAAA-MM-DD).")
    ap.add_argument("--rol", default="Líder del Semillero de investigación E-QUID",
                    help="Rol de quien firma.")
    args = ap.parse_args()

    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", args.fecha):
        fail(f"la fecha «{args.fecha}» no tiene el formato AAAA-MM-DD")
        return 1

    if not ADR.exists() or not INDICE.exists():
        fail("no se encuentra el ADR-0018 o el índice de ADR")
        return 1

    adr = ADR.read_text(encoding="utf8")
    indice = INDICE.read_text(encoding="utf8")

    print("[1] Estado del ADR-0018")
    # El estado se lee del campo «**Estado:**» de la cabecera, no del texto completo:
    # el párrafo del bloque de aprobación menciona los dos estados posibles.
    m_estado = re.search(r"^\s*(?:-\s*)?\*\*Estado:\*\*\s*(.+)$", adr, re.M)
    if not m_estado:
        fail("el ADR-0018 no tiene el campo «Estado» en la cabecera")
        return 1
    estado = m_estado.group(1).strip()
    if "Aceptada y firmada" in estado:
        ok(f"el ADR-0018 ya está firmado (estado: «{estado}»); no hay nada que hacer")
        return 0
    if "pendiente de firma" not in estado:
        fail(f"el ADR-0018 no está en el estado «pendiente de firma» (estado: «{estado}»); revisa la cabecera")
        return 1
    ok(f"estado actual: «{estado}»")

    # 1) estado
    nuevo_estado = "Aceptada y firmada"
    adr = re.sub(
        r"(\*\*Estado:\*\*\s*)Aceptada \([^)]*pendiente de firma[^)]*\)",
        r"\1" + nuevo_estado,
        adr,
    )
    if "pendiente de firma" in adr.split("## Aprobación")[0]:
        fail("no se pudo actualizar el estado del ADR")
        return 1
    ok(f"estado → «{nuevo_estado}»")

    # 2) fila del bloque de aprobación
    fila_vacia = re.compile(
        r"^\|\s*Líder del Semillero de investigación E-QUID\s*\|\s*—\s*\|"
        r"\s*\*\*Pendiente de firma\*\*[^|]*\|\s*—\s*\|\s*$",
        re.M,
    )
    fila_nueva = (
        f"| {args.rol} | {args.nombre} | Firmada | {args.fecha} |"
    )
    if not fila_vacia.search(adr):
        fail("no se encontró la fila del líder del semillero en el bloque de aprobación")
        return 1
    adr = fila_vacia.sub(fila_nueva, adr)
    ok(f"bloque de aprobación → {args.nombre} ({args.fecha})")

    # 3) párrafo de cierre del bloque
    adr = re.sub(
        r"La firma del líder del semillero queda registrada en la presentación del encuentro; "
        r"al firmarla, el estado de este ADR pasa de «Aceptada \(pendiente de firma\)» a "
        r"«Aceptada y firmada», y se actualiza la fila correspondiente de este bloque y el índice "
        r"`docs/adr/README\.md`\.",
        f"Firmado por {args.nombre} ({args.rol}) el {args.fecha}, en la presentación del encuentro. "
        "El estado de este ADR pasa a «Aceptada y firmada» y el índice `docs/adr/README.md` queda actualizado.",
        adr,
    )
    ok("cierre del bloque de aprobación actualizado")

    # 4) índice de ADR
    antes = indice
    indice = re.sub(
        r"(\|\s*ADR-0018\s*\|[^\n]*?\|)\s*Decisión tomada — redactada[^|]*\|",
        r"\1 Decisión tomada — redactada (firmada el " + args.fecha + ") |",
        indice,
    )
    if indice == antes:
        fail("no se pudo actualizar la fila del ADR-0018 en el índice")
        return 1
    ok("fila del índice actualizada")

    # 5) bitácora del índice
    if args.fecha not in indice.split("**Conteo de ADR")[-1]:
        bitacora = (
            f"| {args.fecha} | Firma del ADR-0018: {args.nombre} ({args.rol}) aprueba el retiro "
            f"documental de los módulos de servicio de alimentación (M1) y control de equipos (M3), "
            f"con conservación del software en el repositorio | "
            f"Firma en la presentación del encuentro; el estado del ADR pasa a «Aceptada y firmada» |"
        )
        lineas = indice.split("\n")
        for i, l in enumerate(lineas):
            if l.startswith("| 2026-10-27 |") and "ADR-0018" in l:
                lineas.insert(i + 1, bitacora)
                break
        else:
            fail("no se encontró la entrada de la bitácora del 2026-10-27 para insertar la firma")
            return 1
        indice = "\n".join(lineas)
    ok("bitácora del índice actualizada")

    # escritura
    ADR.write_text(adr, encoding="utf8")
    INDICE.write_text(indice, encoding="utf8")

    # 6) comprobación final
    print("\n[4] Comprobación final")
    adr2 = ADR.read_text(encoding="utf8")
    indice2 = INDICE.read_text(encoding="utf8")
    m2 = re.search(r"^\s*(?:-\s*)?\*\*Estado:\*\*\s*(.+)$", adr2, re.M)
    if not m2 or "Aceptada y firmada" not in m2.group(1):
        fail("el campo «Estado» del ADR no quedó como «Aceptada y firmada»")
    if "pendiente de firma" in adr2:
        fail("quedan referencias a la firma pendiente en el ADR")
    if "pendiente de firma" in indice2:
        fail("quedan referencias a la firma pendiente en el índice")
    if args.nombre not in adr2:
        fail("el nombre del firmante no quedó registrado en el ADR")
    if args.nombre not in indice2:
        fail("el nombre del firmante no quedó registrado en la bitácora del índice")
    if args.fecha not in indice2:
        fail("la fecha de la firma no quedó registrada en el índice")
    if not fails:
        ok("ADR-0018 firmado y propagado a los documentos que lo citan")
        print(f"\n  Firmante: {args.nombre} ({args.rol})")
        print(f"  Fecha:    {args.fecha}")
        print("\n  Revisa y commitea los cambios:")
        print("    git diff docs/adr/")
        return 0
    return 1


if __name__ == "__main__":
    sys.exit(main())
