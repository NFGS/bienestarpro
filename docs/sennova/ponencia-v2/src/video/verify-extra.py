#!/usr/bin/env python3
"""Verificaciones adicionales: (1) color retirado de la paleta = 0 px, (2) costura de V4 y V7 con image4.png."""
import os, re, glob, json, subprocess
import numpy as np
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(os.path.join(H, '..', '..')); VID = os.path.join(R, 'build', 'video'); FR = os.path.join(VID, '_frames')
NAMES = {'V1': 'hero-portada', 'V2': 'caos-a-sistema', 'V3': 'arquitectura-flujo', 'V4': 'ia-local-demo', 'V5': 'cifras', 'V6': 'cierre', 'V7': 'diagnostico-inicial'}
def decode(vid, fps=2):
    d = os.path.join(FR, '_x', vid); os.makedirs(d, exist_ok=True)
    for f in glob.glob(os.path.join(d, 's*.png')): open(f, 'wb').close()   # se sobrescriben abajo (sin borrar)
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', os.path.join(VID, f'{vid}-{NAMES[vid]}.mp4'), '-vf', f'fps={fps}', os.path.join(d, 's%03d.png')], check=True)
    return sorted(glob.glob(os.path.join(d, 's*.png')))
def rgb(p): return np.asarray(Image.open(p).convert('RGB')).astype(np.int16)

# ---------- (1) barrido del color retirado ----------
RET = (80, 229, 249)   # el azul-verdoso claro que se retiró de la paleta (R, G, B)
print('== (1) Barrido del color retirado, RGB%s ± 40, y de tonos azul-verdosos (muestras cada 0,5 s del MP4 decodificado + póster)' % (RET,))
res = {}
for vid in NAMES:
    files = decode(vid) + [os.path.join(VID, f'{vid}-{NAMES[vid]}-poster.png')]
    n_cy = n_tq = tot = 0
    for f in files:
        a = rgb(f); r, g, b = a[..., 0], a[..., 1], a[..., 2]
        cy = (np.abs(r - RET[0]) <= 40) & (np.abs(g - RET[1]) <= 40) & (np.abs(b - RET[2]) <= 40)
        mx = a.max(axis=2).astype(float); mn = a.min(axis=2).astype(float)
        sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1), 0)
        # matiz 160–192° (azul-verdoso; el navy #00304D está en 204° y queda fuera), saturación > 0,35 y valor > 0,45
        hue = np.zeros_like(mx)
        d = np.maximum(mx - mn, 1)
        hue = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
        tq = (hue >= 160) & (hue <= 192) & (sat > 0.35) & (mx / 255 > 0.45)
        n_cy += int(cy.sum()); n_tq += int(tq.sum()); tot += a.shape[0] * a.shape[1]
    res[vid] = (len(files), n_cy, n_tq)
    print(f'  {vid}: {len(files)} imágenes | píxeles RGB{RET}±40 = {n_cy} | píxeles de matiz azul-verdoso (160–192°, S>0,35) = {n_tq}')

# ---------- (2) costura ----------
print('== (2) Costura de V4 y V7 con image4.png (marco de 8 px)')
img4 = Image.open(os.path.join(R, 'build', 'assets', 'plantilla-desempacada', 'ppt', 'media', 'image4.png')).convert('RGB')
PPI = 2880 / (40 / 3)
SPEC = {'V4': (0.60, 1.95, 6.80, 4.28, 1360, 856), 'V7': (0.60, 2.00, 6.60, 4.95, 1320, 990)}
def ring(a, m): 
    mask = np.ones(a.shape[:2], bool); mask[m:-m, m:-m] = False; return mask
for vid, (x, y, w, h, pw, ph) in SPEC.items():
    bg = np.asarray(img4.resize((pw, ph), Image.LANCZOS, box=(x * PPI, y * PPI, (x + w) * PPI, (y + h) * PPI))).astype(np.int16)   # recorte independiente
    m8, m24 = ring(bg, 8), ring(bg, 24)
    fpng = sorted(glob.glob(os.path.join(FR, vid, 'f*.png')))
    dmax = 0.0; dsum = 0.0
    for p in fpng:
        d = np.abs(rgb(p) - bg)[m8].mean(); dmax = max(dmax, d); dsum += d
    print(f'  {vid} PNG renderizados ({len(fpng)} cuadros): diferencia media en el marco de 8 px: media {dsum / len(fpng):.4f}, máxima {dmax:.4f}')
    dec = decode(vid, 2)
    ds8 = [np.abs(rgb(p) - bg)[m8].mean() for p in dec]; ds24 = [np.abs(rgb(p) - bg)[m24].mean() for p in dec]
    mx8 = [np.abs(rgb(p) - bg)[m8].max() for p in dec]
    print(f'  {vid} MP4 decodificado ({len(dec)} muestras): marco 8 px media {np.mean(ds8):.3f} (peor muestra {np.max(ds8):.3f}; máx. de un píxel {int(np.max(mx8))}); marco 24 px media {np.mean(ds24):.3f}')
    # nivel de fondo en el mismo borde: ¿hay desplazamiento sistemático de color?
    sh = np.mean([ (rgb(p) - bg)[m8].mean(axis=0) for p in dec ], axis=0)
    print(f'  {vid} corrimiento medio de color RGB en el marco (MP4 − recorte): {np.round(sh, 3).tolist()}')
    # el póster
    pst = rgb(os.path.join(VID, f'{vid}-{NAMES[vid]}-poster.png'))
    print(f'  {vid} póster: dif. media en el marco de 8 px = {np.abs(pst - bg)[m8].mean():.4f}')
