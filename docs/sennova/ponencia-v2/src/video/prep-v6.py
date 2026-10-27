#!/usr/bin/env python3
"""Prepara la base de V6: image5.png -> 1920x1080 y la máscara de zonas excluidas.
Contenido = píxeles que difieren del verde base más que TH (texto, logo, redes, pie). Se dilata 24 px (disco).
Las ondas tenues de la plantilla (diferencia pequeña) NO cuentan como contenido: los nodos pueden pasar sobre ellas."""
import numpy as np, json, os, sys
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
SRC = os.path.join(ROOT, 'build', 'assets', 'plantilla-desempacada', 'ppt', 'media', 'image5.png')
TH = int(sys.argv[1]) if len(sys.argv) > 1 else 60; R = 24
base = Image.open(SRC).convert('RGB').resize((1920, 1080), Image.LANCZOS)
base.save(os.path.join(HERE, 'assets', 'base-1920x1080.png'))
a = np.asarray(base).astype(int)
bg = np.array([0, 173, 0]); d = np.abs(a - bg).max(axis=2)
content = d > TH
def dilate(m, r):
    out = np.zeros_like(m)
    H, W = m.shape
    for dy in range(-r, r + 1):
        w = int(np.floor(np.sqrt(r * r - dy * dy)))
        c = np.pad(m.astype(np.int32), ((0, 0), (w + 1, w)), mode='constant').cumsum(axis=1)
        row = (c[:, 2 * w + 1:2 * w + 1 + W] - c[:, 0:W]) > 0     # máximo horizontal en ventana 2w+1
        if dy >= 0: out[dy:] |= row[:H - dy]
        else: out[:H + dy] |= row[-dy:]
    return out
excl = dilate(content, R)
# Franja inferior del pie completa: desde la primera fila de contenido del pie (y >= 800) menos 24 px, a todo el ancho.
foot_rows = np.where(content[800:].any(axis=1))[0]
band_top = int(800 + foot_rows.min()) - R
excl[band_top:, :] = True
Image.fromarray(((~excl) * 255).astype(np.uint8), 'L').save(os.path.join(HERE, 'assets', 'mask-allowed.png'))
Image.fromarray((excl * 255).astype(np.uint8), 'L').save(os.path.join(HERE, 'assets', 'mask-excluded.png'))
ys, xs = np.where(content)
# componentes gruesos: cajas por bloques
print('umbral', TH, '| contenido %.2f%% | excluido %.2f%% | permitido %.2f%%' % (content.mean() * 100, excl.mean() * 100, (~excl).mean() * 100))
print('máx. diferencia fuera de lo excluido (ondas tenues):', int(d[~excl].max()), '| p99.9:', int(np.percentile(d[~excl], 99.9)))
for name, (x0, y0, x1, y1) in {'logo': (800, 150, 1120, 440), 'GRACIAS': (700, 500, 1220, 640), 'pie': (0, 850, 1920, 1080), 'centro 1000x500': (460, 290, 1460, 790)}.items():
    print(f'  {name:16s} excluido en la caja: %.1f%%' % (excl[y0:y1, x0:x1].mean() * 100))
print('franja del pie excluida desde y =', band_top)
json.dump({'threshold': TH, 'dilate_px': R, 'footer_band_top': band_top, 'excluded_pct': round(float(excl.mean() * 100), 2)}, open(os.path.join(HERE, 'assets', 'mask-info.json'), 'w'))

# Rejilla de 4 px (celda excluida si algún píxel lo está) empaquetada en hex, para que V6 evite la máscara al colocar nodos
C = 4
g = excl.reshape(1080 // C, C, 1920 // C, C).any(axis=(1, 3))
rows = []
for r in g:
    bits = ''.join('1' if v else '0' for v in r)
    rows.append(''.join('%x' % int(bits[i:i + 4], 2) for i in range(0, len(bits), 4)))
open(os.path.join(HERE, 'assets', 'mask-grid.js'), 'w').write('window.MASK = ' + json.dumps({'cell': C, 'w': 1920 // C, 'h': 1080 // C, 'rows': rows}) + ';\n')
