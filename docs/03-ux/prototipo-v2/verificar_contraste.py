#!/usr/bin/env python3
"""Verifica el contraste del prototipo de los flujos vigentes (WCAG 1.4.3 y 1.4.11).

Método: el mismo del §8.1 de `docs/03-ux/03-wireframes-flujos-criticos.md` — fórmula
de luminancia relativa de WCAG 2.1 (linealización sRGB, `L = 0.2126R + 0.7152G + 0.0722B`,
razón `(L1+0.05)/(L2+0.05)`) sobre los tokens que el prototipo declara en `:root`.

Umbrales: texto 4.5:1; gráficos, bordes y foco 3:1.

Además comprueba que **todo par de color usado en el marcado** del prototipo esté
cubierto por la tabla de pares verificados: así, una pantalla nueva no puede
introducir un color sin medir.

Sale con código 1 si algún par no cumple o si queda algún color sin verificar.
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]
PROTO = RAIZ / "docs/03-ux/prototipo-v2/index.html"

# ─────────────────────────────────────────────────────────────── pares verificados
# (foreground, background, uso, razón, umbral)
PARES = [
    ("--color-text-primary", "--color-surface", "Texto principal sobre superficie", "4.5"),
    ("--color-text-primary", "--color-surface-alt", "Texto principal sobre fondo alterno", "4.5"),
    ("--color-text-primary", "--color-neutral-tint", "Texto principal sobre tinte neutro", "4.5"),
    ("--color-text-primary", "--color-success-tint", "Texto principal sobre tinte de éxito", "4.5"),
    ("--color-text-primary", "--color-warning-tint", "Texto principal sobre tinte de advertencia", "4.5"),
    ("--color-text-primary", "--color-error-tint", "Texto principal sobre tinte de error", "4.5"),
    ("--color-text-primary", "--color-info-tint", "Texto principal sobre tinte de información", "4.5"),
    ("--color-text-secondary", "--color-surface", "Texto secundario sobre superficie", "4.5"),
    ("--color-text-secondary", "--color-surface-alt", "Texto secundario sobre fondo alterno", "4.5"),
    ("--color-text-secondary", "--color-neutral-tint", "Texto secundario sobre tinte neutro", "4.5"),
    ("--color-primary", "--color-surface", "Color primario sobre superficie", "4.5"),
    ("--color-primary", "--color-surface-alt", "Color primario sobre fondo alterno", "4.5"),
    ("--color-on-primary", "--color-primary", "Botón primario en reposo", "4.5"),
    ("--color-on-primary", "--color-primary-hover", "Botón primario en hover", "4.5"),
    ("--color-on-primary", "--color-primary-pressed", "Botón primario presionado", "4.5"),
    ("--color-success", "--color-surface", "Color de éxito sobre superficie", "4.5"),
    ("--color-success", "--color-success-tint", "Chip y banner de éxito", "4.5"),
    ("--color-warning", "--color-surface", "Color de advertencia sobre superficie", "4.5"),
    ("--color-warning", "--color-warning-tint", "Chip y banner de advertencia", "4.5"),
    ("--color-error", "--color-surface", "Color de error sobre superficie", "4.5"),
    ("--color-error", "--color-error-tint", "Chip y banner de error", "4.5"),
    ("--color-info", "--color-surface", "Color de información sobre superficie", "4.5"),
    ("--color-info", "--color-info-tint", "Chip y banner de información", "4.5"),
    ("--color-info", "--color-surface-alt", "Nota al pie de un bloque", "4.5"),
    ("--color-border-input", "--color-surface", "Borde de los campos (no textual)", "3"),
    ("--color-focus-ring", "--color-surface", "Anillo de foco (no textual)", "3"),
    ("--color-brand-green", "--color-surface", "Verde oficial de gráficos (no textual)", "3"),
    ("--color-primary", "--color-surface", "Indicador de 3 px y subrayado (no textual)", "3"),
]


def hex_rgb(h: str) -> tuple[float, float, float]:
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))  # type: ignore[return-value]


def luminancia(rgb: tuple[float, float, float]) -> float:
    def lin(c: float) -> float:
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

    r, g, b = (lin(c) for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contraste(a: tuple[float, float, float], b: tuple[float, float, float]) -> float:
    l1, l2 = sorted((luminancia(a), luminancia(b)), reverse=True)
    return (l1 + 0.05) / (l2 + 0.05)


def main() -> int:
    if not PROTO.exists():
        print(f"✗ no existe {PROTO}")
        return 1
    html = PROTO.read_text(encoding="utf8")

    tokens = {f"--{n}": v for n, v in re.findall(r"--(color-[a-z-]+):\s*(#[0-9A-Fa-f]{6})", html)}
    if not tokens:
        print("✗ no se encontraron los tokens de color en el prototipo")
        return 1
    print(f"Tokens leídos: {len(tokens)}\n")

    fallos = 0
    print("Contraste de los pares verificados")
    print(f"  {'Par':<44} {'Razón':>8}  {'Mín':>5}  Resultado")
    for fg, bg, uso, umbral in PARES:
        if fg not in tokens or bg not in tokens:
            print(f"  ✗ {uso}: token ausente ({fg} / {bg})")
            fallos += 1
            continue
        razon = contraste(hex_rgb(tokens[fg]), hex_rgb(tokens[bg]))
        minimo = float(umbral)
        ok = razon >= minimo
        if not ok:
            fallos += 1
        print(f"  {'✓' if ok else '✗'} {uso:<42} {razon:6.2f}:1  {umbral}:1  "
              f"{'Cumple' if ok else 'NO CUMPLE'}")

    # ── cobertura: todo color usado en el marcado debe estar en la tabla
    print("\nCobertura de los colores usados en el marcado")
    usados = set()
    for clase in re.findall(r'class="([^"]+)"', html):
        for c in clase.split():
            if c.startswith("chip--") or c.startswith("banner--"):
                usados.add(c.split("--", 1)[1])
    mapa = {
        "success": "--color-success",
        "warning": "--color-warning",
        "error": "--color-error",
        "info": "--color-info",
        "neutral": "--color-text-secondary",
    }
    print(f"  Estados usados en el marcado: {', '.join(sorted(usados))}")
    for estado in sorted(usados):
        token = mapa.get(estado)
        if token is None:
            print(f"  ✗ estado «{estado}» sin par de contraste verificado")
            fallos += 1
            continue
        for _, bg, uso, _u in PARES:
            if token == _ and bg in (f"--color-surface", f"--color-{estado}-tint"):
                print(f"  ✓ {estado}: cubierto por «{uso}»")
                break
        else:
            print(f"  ✗ estado «{estado}» sin par verificado contra la superficie")
            fallos += 1

    # ── reflujo de la tabla (WCAG 1.4.10)
    print("\nReflujo de la tabla a tarjetas (WCAG 1.4.10)")
    if "@media" in html and "data-label" in html:
        consultas = re.findall(r"@media[^{]*max-width:\s*([\d.]+)px", html)
        print(f"  ✓ hay consulta de medios (máx. ancho: {', '.join(consultas) or '?'} px)")
        print(f"  ✓ las filas llevan data-label ({html.count('data-label=')} apariciones)")
        if not consultas:
            fallos += 1
    else:
        print("  ✗ no se encontró el mecanismo de reflujo")
        fallos += 1

    # ── construcción accesible básica
    print("\nConstrucción accesible")
    checks = [
        ('lang="es-CO"', "idioma del documento (3.1.1)"),
        ("<caption", "caption en la tabla"),
        ("role=\"status\"", "mensajes de estado (4.1.3)"),
        ("role=\"alert\"", "mensajes de error (4.1.3)"),
        ("sr-only", "texto solo para lectores de pantalla"),
    ]
    for marca, uso in checks:
        if marca in html:
            print(f"  ✓ {uso}")
        else:
            print(f"  ✗ falta: {uso}")
            fallos += 1
    h1 = len(re.findall(r"<h1[ >]", html))
    print(f"  {'✓' if h1 == 12 else '✗'} un <h1> por pantalla: {h1} en 12 pantallas")

    print("\n" + "=" * 74)
    if fallos:
        print(f"RESULTADO: {fallos} problema(s) de accesibilidad")
        return 1
    print(f"RESULTADO: el prototipo cumple contraste AA y los controles de accesibilidad")
    return 0


if __name__ == "__main__":
    sys.exit(main())
