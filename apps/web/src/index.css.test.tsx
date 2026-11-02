import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Vitest vacía los .css que se importan; aquí se lee el archivo como texto plano.
const CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'index.css'), 'utf8');
const C2_MARKER = 'Módulos activables y página «Centros» (ADR-0019, paquete C2)';
const C2_CSS = CSS.slice(CSS.indexOf(C2_MARKER));

/** Cuerpo de la regla que empieza en una línea con exactamente ese selector. */
function rule(selector: string): string {
  const start = CSS.indexOf(`\n${selector} {`);
  expect(start, `no existe la regla ${selector}`).toBeGreaterThan(-1);
  return CSS.slice(start, CSS.indexOf('}', start));
}

describe('index.css: tamaños de lo nuevo según el design system', () => {
  it('parte de la raíz de 18 px', () => {
    expect(rule(':root')).toMatch(/font-size:\s*18px/);
  });

  it('el interruptor mide al menos 48 px de alto y su texto es el del cuerpo (18 px)', () => {
    const switchRule = rule('.switch');

    expect(switchRule).toMatch(/min-height:\s*48px/);
    expect(switchRule).toMatch(/font-size:\s*1\.125rem/);
  });

  it('el botón base conserva sus 48 px (lo usan «Centros» y la confirmación)', () => {
    expect(rule('.btn')).toMatch(/min-height:\s*48px/);
  });

  it('nada de lo nuevo baja de 16 px de texto (Regla de los 16)', () => {
    const sizes = [...C2_CSS.matchAll(/font-size:\s*([\d.]+)(rem|px)/g)];

    expect(sizes.length).toBeGreaterThan(0);
    for (const [, value, unit] of sizes) {
      const px = unit === 'rem' ? Number(value) * 18 : Number(value);
      expect(px, `font-size ${value}${unit}`).toBeGreaterThanOrEqual(16);
    }
  });

  it('lo nuevo usa solo tokens del design system: ningún color escrito a mano', () => {
    const withoutComments = C2_CSS.replace(/\/\*[\s\S]*?\*\//g, '');

    expect(withoutComments).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
  });

  it('respeta prefers-reduced-motion en el interruptor', () => {
    expect(C2_CSS).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{[^@]*\.switch[^@]*transition:\s*none/,
    );
  });
});
