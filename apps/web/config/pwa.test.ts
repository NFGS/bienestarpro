/**
 * @vitest-environment node
 *
 * La PWA como datos (ADR-0008, RNF-12): el manifest, los iconos, `index.html`, la página sin
 * conexión y la configuración de compilación del service worker se leen tal como se publican
 * y se validan. Si alguien cambia un valor y rompe la instalabilidad, falla aquí.
 *
 * Corre en el entorno `node` (no `jsdom`): lee archivos del disco y en jsdom
 * `import.meta.url` no es una dirección `file://`.
 */
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SHELL_GLOB_PATTERNS, pwaOptions } from './pwa.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (relative: string): string => readFileSync(join(ROOT, relative), 'utf8');
const exists = (relative: string): boolean => {
  try {
    return statSync(join(ROOT, relative)).isFile();
  } catch {
    return false;
  }
};

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}
interface Manifest {
  id: string;
  name: string;
  short_name: string;
  description: string;
  lang: string;
  start_url: string;
  scope: string;
  display: string;
  theme_color: string;
  background_color: string;
  categories: string[];
  icons: ManifestIcon[];
}

const MANIFEST_SOURCE = read('public/manifest.webmanifest');
const manifest = JSON.parse(MANIFEST_SOURCE) as Manifest;
const INDEX_HTML = read('index.html');
const OFFLINE_HTML = read('public/offline.html');
const CSS = read('src/index.css');
const SW_SOURCE = read('src/pwa/sw.ts');

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Variables de color del design system tal como las expone `index.css` (`--bp-nombre: #rrggbb`). */
function cssTokens(): Record<string, string> {
  const tokens: Record<string, string> = {};
  for (const [, name, value] of CSS.matchAll(/--bp-([a-z-]+):\s*(#[0-9a-fA-F]{6});/g)) {
    tokens[name!] = value!.toLowerCase();
  }
  return tokens;
}

function luminance(hex: string): number {
  const channel = (offset: number): number => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

/** Ancho y alto de un PNG, leídos de su cabecera IHDR (sin dependencias). */
function pngSize(relative: string): { width: number; height: number; signature: boolean } {
  const bytes = readFileSync(join(ROOT, relative));
  const signature = bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), signature };
}

describe('manifest: campos obligatorios', () => {
  it('identifica la aplicación en español', () => {
    expect(manifest.name).toBe('BienestarPro');
    expect(manifest.short_name).toBeTruthy();
    // Android recorta el nombre bajo el icono por encima de ~12 caracteres.
    expect(manifest.short_name.length).toBeLessThanOrEqual(12);
    expect(manifest.description).toMatch(/Bienestar al Aprendiz/);
    expect(manifest.description.length).toBeGreaterThan(20);
    expect(manifest.lang).toBe('es');
    expect(manifest.id).toBe('/');
    expect(manifest.categories.length).toBeGreaterThan(0);
    for (const category of manifest.categories) {
      expect(category).toMatch(/^[a-z]+$/);
    }
  });

  it('se abre como aplicación independiente desde la raíz', () => {
    expect(manifest.start_url).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url.startsWith(manifest.scope)).toBe(true);
  });

  it('no deja la API dentro del manifest: ni inicio, ni alcance, ni accesos directos, ni nada que apunte a /api', () => {
    expect(MANIFEST_SOURCE.toLowerCase()).not.toContain('/api');
    expect(manifest.start_url.toLowerCase()).not.toMatch(/^\/api/);
    expect(manifest.scope.toLowerCase()).not.toMatch(/^\/api/);
    for (const forbidden of ['shortcuts', 'share_target', 'protocol_handlers', 'file_handlers', 'scope_extensions']) {
      expect(manifest, forbidden).not.toHaveProperty(forbidden);
    }
  });

  it('no fija la orientación (el design system exige orientación libre, WCAG 1.3.4)', () => {
    expect(manifest).not.toHaveProperty('orientation');
  });
});

describe('manifest: colores de marca', () => {
  it('son colores hexadecimales válidos', () => {
    expect(manifest.theme_color).toMatch(HEX);
    expect(manifest.background_color).toMatch(HEX);
  });

  it('salen de los tokens del design system: verde institucional y fondo de la aplicación', () => {
    const tokens = cssTokens();

    expect(manifest.theme_color.toLowerCase()).toBe(tokens['primary']);
    expect(manifest.background_color.toLowerCase()).toBe(tokens['surface-alt']);
  });

  it('el isotipo blanco se lee sobre el color de marca (contraste AA, 4.5:1)', () => {
    expect(contrast('#ffffff', manifest.theme_color)).toBeGreaterThanOrEqual(4.5);
  });

  it('los iconos usan el mismo color de marca que el manifest', () => {
    const generator = read('scripts/generate-pwa-icons.mjs');
    const primary = /const PRIMARY = '(#[0-9A-Fa-f]{6})'/.exec(generator)?.[1];

    expect(primary?.toLowerCase()).toBe(manifest.theme_color.toLowerCase());
  });
});

describe('manifest: iconos', () => {
  it('declara 192 y 512 para cualquier uso y un 512 «maskable» aparte', () => {
    const find = (sizes: string, purpose: string) =>
      manifest.icons.find((icon) => icon.sizes === sizes && icon.purpose === purpose);

    expect(find('192x192', 'any')).toBeDefined();
    expect(find('512x512', 'any')).toBeDefined();
    expect(find('512x512', 'maskable')).toBeDefined();
    // Un mismo archivo no debe servir a la vez para ambos propósitos.
    for (const icon of manifest.icons) {
      expect(icon.purpose, icon.src).not.toMatch(/any\s+maskable|maskable\s+any/);
    }
  });

  it.each(manifest.icons.map((icon) => [icon.src, icon] as const))(
    '%s existe, es un PNG y mide exactamente lo que declara',
    (src, icon) => {
      const file = `public${src}`;

      expect(src.startsWith('/')).toBe(true);
      expect(icon.type).toBe('image/png');
      expect(exists(file), `${file} no existe`).toBe(true);
      const { width, height, signature } = pngSize(file);
      expect(signature).toBe(true);
      expect(`${width}x${height}`).toBe(icon.sizes);
      expect(statSync(join(ROOT, file)).size).toBeLessThan(100 * 1024);
    },
  );
});

describe('index.html: enlaces de la PWA', () => {
  it('enlaza el manifest, el color de tema y los iconos (también los de Apple)', () => {
    expect(INDEX_HTML).toMatch(/<html lang="es">/);
    expect(INDEX_HTML).toMatch(/<link rel="manifest" href="\/manifest\.webmanifest"\s*\/>/);
    const theme = /<meta name="theme-color" content="(#[0-9A-Fa-f]{6})"/.exec(INDEX_HTML)?.[1];
    expect(theme?.toLowerCase()).toBe(manifest.theme_color.toLowerCase());
    expect(INDEX_HTML).toMatch(/<link rel="apple-touch-icon" href="\/icons\/apple-touch-icon\.png"\s*\/>/);
    expect(INDEX_HTML).toMatch(/<meta name="apple-mobile-web-app-capable" content="yes"\s*\/>/);
    expect(INDEX_HTML).toMatch(/<meta name="apple-mobile-web-app-title" content="BienestarPro"\s*\/>/);
    expect(INDEX_HTML).toMatch(/<link rel="icon" type="image\/svg\+xml" href="\/favicon\.svg"\s*\/>/);
  });

  it('el icono de Apple existe, mide 180 × 180 y los demás enlaces apuntan a archivos reales', () => {
    expect(exists('public/icons/apple-touch-icon.png')).toBe(true);
    expect(pngSize('public/icons/apple-touch-icon.png')).toMatchObject({ width: 180, height: 180 });
    expect(exists('public/favicon.svg')).toBe(true);
    expect(exists('public/manifest.webmanifest')).toBe(true);
  });

  it('el favicon es el isotipo de BienestarPro, no el logotipo de plantilla de Vite', () => {
    const favicon = read('public/favicon.svg');

    expect(favicon).toContain('<title>BienestarPro</title>');
    expect(favicon.toLowerCase()).not.toContain('#863bff');
  });
});

describe('offline.html: página sin conexión', () => {
  it('dice en español simple qué pasa y ofrece un botón «Reintentar»', () => {
    expect(OFFLINE_HTML).toMatch(/<html lang="es">/);
    expect(OFFLINE_HTML).toContain('<h1>Sin conexión</h1>');
    expect(OFFLINE_HTML).toContain('Revisa tu internet e inténtalo de nuevo.');
    expect(OFFLINE_HTML).toMatch(/<button type="submit">Reintentar<\/button>/);
  });

  it('el botón mide 48 px de alto y el texto nunca baja de 16 px', () => {
    const buttonRule = /\n\s*button \{([^}]*)\}/.exec(OFFLINE_HTML)?.[1] ?? '';
    expect(buttonRule).toMatch(/min-height:\s*48px/);

    const rootSize = Number(/:root \{[^}]*font-size:\s*(\d+)px/.exec(OFFLINE_HTML)?.[1]);
    expect(rootSize).toBeGreaterThanOrEqual(16);
    for (const [, value, unit] of OFFLINE_HTML.matchAll(/font-size:\s*([\d.]+)(rem|px)/g)) {
      const px = unit === 'rem' ? Number(value) * rootSize : Number(value);
      expect(px, `font-size ${value}${unit}`).toBeGreaterThanOrEqual(16);
    }
  });

  it('es autónoma: sin scripts, hojas de estilo ni imágenes externas, para funcionar con lo único que haya en caché', () => {
    expect(OFFLINE_HTML).not.toMatch(/<script/i);
    expect(OFFLINE_HTML).not.toMatch(/<link\b/i);
    expect(OFFLINE_HTML).not.toMatch(/<img\b/i);
    expect(OFFLINE_HTML).not.toMatch(/@import|url\(/i);
    const addresses = [...OFFLINE_HTML.matchAll(/https?:\/\/[^\s"')]+/g)].map((match) => match[0]);
    expect(addresses.filter((address) => address !== 'http://www.w3.org/2000/svg')).toEqual([]);
    expect(OFFLINE_HTML.toLowerCase()).not.toContain('/api');
  });

  it('solo usa colores del design system', () => {
    const palette = new Set(Object.values(cssTokens()));
    const used = new Set([...OFFLINE_HTML.matchAll(/#[0-9a-fA-F]{6}\b/g)].map((match) => match[0].toLowerCase()));

    expect(used.size).toBeGreaterThan(0);
    for (const color of used) {
      expect(palette.has(color), `${color} no es un token del design system`).toBe(true);
    }
  });
});

describe('estilos de la PWA (index.css)', () => {
  const PWA_CSS = CSS.slice(CSS.indexOf('PWA: aviso de versión nueva e instalación (P1'));

  it('los botones de los avisos son .btn, que mide 48 px de alto', () => {
    expect(/\n\.btn \{([^}]*)\}/.exec(CSS)?.[1]).toMatch(/min-height:\s*48px/);
    expect(PWA_CSS).toContain('.btn--tertiary {');
  });

  it('solo usa tokens del design system y nada baja de 16 px', () => {
    const withoutComments = PWA_CSS.replace(/\/\*[\s\S]*?\*\//g, '');

    expect(withoutComments).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
    for (const [, value, unit] of withoutComments.matchAll(/font-size:\s*([\d.]+)(rem|px)/g)) {
      const px = unit === 'rem' ? Number(value) * 18 : Number(value);
      expect(px, `font-size ${value}${unit}`).toBeGreaterThanOrEqual(16);
    }
  });

  it('el aviso de versión nueva flota sin tapar la página cuando está vacío', () => {
    const rule = /\n\.pwa-notice \{([^}]*)\}/.exec(PWA_CSS)?.[1] ?? '';

    expect(rule).toMatch(/position:\s*fixed/);
    expect(rule).toMatch(/pointer-events:\s*none/);
  });
});

describe('compilación del service worker (config/pwa.ts)', () => {
  it('usa injectManifest con actualización por aviso, sin manifest generado y sin service worker en desarrollo', () => {
    expect(pwaOptions.strategies).toBe('injectManifest');
    expect(pwaOptions.registerType).toBe('prompt');
    expect(pwaOptions.injectRegister).toBe(false);
    expect(pwaOptions.manifest).toBe(false);
    expect(pwaOptions.devOptions?.enabled).toBe(false);
    expect(exists(`${pwaOptions.srcDir}/${pwaOptions.filename}`)).toBe(true);
  });

  it('la precaché admite solo recursos estáticos públicos de la compilación', () => {
    expect(pwaOptions.injectManifest?.globPatterns).toEqual(SHELL_GLOB_PATTERNS);
    for (const pattern of SHELL_GLOB_PATTERNS) {
      const extensions = /^\*\*\/\*\.\{([a-z,]+)\}$/.exec(pattern)?.[1]?.split(',');
      expect(extensions, pattern).toBeDefined();
      for (const extension of extensions!) {
        // Nada de datos (json), manifest ni mapas de código: solo cascarón.
        expect(['js', 'css', 'html', 'svg'], `${pattern}: .${extension}`).toContain(extension);
      }
      expect(pattern.toLowerCase()).not.toContain('api');
    }
  });

  it('el service worker solo importa Workbox para el cascarón y la red, y de las estrategias solo NetworkOnly', () => {
    const imports = new Set([...SW_SOURCE.matchAll(/^import[^;]*from '([^']+)';/gm)].map((match) => match[1]));
    expect([...imports].sort()).toEqual(
      ['./sw-policy', 'workbox-core', 'workbox-precaching', 'workbox-routing', 'workbox-strategies'].sort(),
    );
    const strategies = /import \{([^}]*)\} from 'workbox-strategies'/.exec(SW_SOURCE)?.[1]?.trim();
    expect(strategies).toBe('NetworkOnly');
    expect(SW_SOURCE).not.toMatch(/CacheFirst|StaleWhileRevalidate|NetworkFirst|CacheOnly|workbox-expiration|workbox-recipes/);
  });
});

describe('scripts del paquete', () => {
  it('los comandos de iconos y de humo existen en package.json y apuntan a archivos reales', () => {
    const scripts = (JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts;

    expect(scripts['pwa:icons']).toBe('node scripts/generate-pwa-icons.mjs');
    expect(scripts['pwa:smoke']).toBe('node scripts/pwa-smoke.mjs');
    expect(exists('scripts/generate-pwa-icons.mjs')).toBe(true);
    expect(exists('scripts/pwa-smoke.mjs')).toBe(true);
  });
});
