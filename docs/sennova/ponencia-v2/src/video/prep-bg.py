#!/usr/bin/env python3
"""Recortes de fondo para los videos que se colocan sobre la onda de las diapositivas de contenido (image4.png de la plantilla).
La imagen de 2880x1620 cubre la diapositiva de 13,333 x 7,5 in (216 px/in). El video se exporta a 200 ppi.
Se recorta, con coordenadas fraccionarias, exactamente la región que queda bajo el video y se remuestrea al tamaño del video."""
import os, sys, json
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
SRC = os.path.join(ROOT, 'build', 'assets', 'plantilla-desempacada', 'ppt', 'media', 'image4.png')
im = Image.open(SRC).convert('RGB'); assert im.size == (2880, 1620)
PPI_SRC = 2880 / 13.333333333333334   # 216 px/in
# (nombre, x in, y in, ancho in, alto in, ancho px, alto px)
PIECES = [('V4', 0.60, 1.95, 6.80, 4.28, 1360, 856), ('V7', 0.60, 2.00, 6.60, 4.95, 1320, 990)]
os.makedirs(os.path.join(HERE, 'assets'), exist_ok=True)
info = {}
for n, x, y, w, h, pw, ph in PIECES:
    box = (x * PPI_SRC, y * PPI_SRC, (x + w) * PPI_SRC, (y + h) * PPI_SRC)
    assert abs(w * 200 - pw) < 1e-6 and abs(h * 200 - ph) < 1e-6
    out = im.resize((pw, ph), Image.LANCZOS, box=box)
    out.save(os.path.join(HERE, 'assets', f'bg-{n}.png'))
    info[n] = {'box_src_px': [round(v, 2) for v in box], 'size': [pw, ph], 'slide_in': [x, y, w, h]}
    print(n, 'caja origen (px):', info[n]['box_src_px'], '->', (pw, ph))
json.dump(info, open(os.path.join(HERE, 'assets', 'bg-info.json'), 'w'), indent=1)
