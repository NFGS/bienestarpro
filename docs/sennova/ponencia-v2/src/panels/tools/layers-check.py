"""Comprueba que base + capas (en orden) reproducen el panel completo. Diferencia media absoluta (0-255) sobre fondo blanco y sobre navy."""
import json, sys
from pathlib import Path
from PIL import Image, ImageChops, ImageStat
root = Path(__file__).resolve().parents[3]; pan = root/'build/panels'
res = {}
for d in sorted([p for p in pan.iterdir() if p.is_dir()], key=lambda p: int(p.name[1:])):
    meta = json.loads((d/'layers.json').read_text())
    W, H = meta['size']
    comp = Image.open(d/meta['base']).convert('RGBA')
    for L in sorted(meta['layers'], key=lambda l: l['order']):  # estable: conserva orden DOM dentro de cada N
        im = Image.open(d/L['file']).convert('RGBA'); assert im.size == (L['w'], L['h']), (L['file'], im.size)
        comp.alpha_composite(im, (L['x'], L['y']))
    full = Image.open(pan/f"{meta['panel']}.png").convert('RGBA')
    diffs = []
    for bgc in ('#FFFFFF', '#00304D'):
        a = Image.new('RGBA', (W, H), bgc); a.alpha_composite(comp)
        b = Image.new('RGBA', (W, H), bgc); b.alpha_composite(full)
        diffs.append(sum(ImageStat.Stat(ImageChops.difference(a.convert('RGB'), b.convert('RGB'))).mean) / 3)
    mx = ImageChops.difference(a.convert('RGB'), b.convert('RGB')).getextrema()
    res[d.name] = (len(meta['layers']), max(diffs))
    print(f"{d.name:4} capas={len(meta['layers']):2}  dif. media blanco={diffs[0]:.4f} navy={diffs[1]:.4f} (/255)  {'OK' if max(diffs) < 1 else 'FALLA'}")
