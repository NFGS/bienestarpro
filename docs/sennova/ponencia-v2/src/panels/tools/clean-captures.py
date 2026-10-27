"""Copias limpias de las 4 capturas reales de P12 (docs/04-construccion/evidencias/rebanada-{2-fichas,4-preferencias,6-noticias,8-gestion}.png).
Las capturas traen franjas de color del suavizado de subpíxel (LCD) en los bordes del texto (azules y anaranjadas). La interfaz solo usa verde y grises:
todo píxel con matiz fuera de 70°–180° se pasa a gris (misma luminosidad). El contenido no cambia. Los originales NO se tocan.
Salida: build/assets/capturas/<nombre>.png"""
import colorsys, sys
from pathlib import Path
import numpy as np
from PIL import Image
root = Path(__file__).resolve().parents[3]
ev = root.parent.parent/'04-construccion/evidencias'
out = root/'build/assets/capturas'; out.mkdir(parents=True, exist_ok=True)
for n in ('rebanada-2-fichas', 'rebanada-4-preferencias', 'rebanada-6-noticias', 'rebanada-8-gestion'):
    im = Image.open(ev/f'{n}.png').convert('RGB'); a = np.asarray(im).astype(np.float32)/255.0
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a.max(-1), a.min(-1); d = mx - mn
    h = np.zeros_like(mx)
    m = d > 1e-6
    rc = np.where(m, (mx - r)/np.where(m, d, 1), 0); gc = np.where(m, (mx - g)/np.where(m, d, 1), 0); bc = np.where(m, (mx - b)/np.where(m, d, 1), 0)
    h = np.where(mx == r, bc - gc, np.where(mx == g, 2.0 + rc - bc, 4.0 + gc - rc))
    h = (h/6.0) % 1.0 * 360.0
    chroma = d > 0.02
    fuera_verde = chroma & ((h < 70) | (h > 180))
    gray = (0.299*r + 0.587*g + 0.114*b)[..., None]
    res = np.where(fuera_verde[..., None], gray, a)
    Image.fromarray((res*255 + 0.5).astype(np.uint8)).save(out/f'{n}.png')
    print(f'{n}: {int(fuera_verde.sum())} px neutralizados de {fuera_verde.size} ({100*fuera_verde.mean():.2f} %)')
