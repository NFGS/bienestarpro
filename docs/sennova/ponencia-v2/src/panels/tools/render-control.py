"""Render de control: compone P13 y P15 sobre la onda real de la plantilla (image4.png) en la zona de contenido
(x 0,60 in · y 1,55 in · 12,13 x 5,40 in), a la resolución real del fondo (216 ppi), como los monta el ensamblador.
Salida: build/render/control_p13_p15_corregidos.jpg (los dos paneles apilados) + PNG individuales a 1:1.
Uso: python3 tools/render-control.py [P13-entregables P15-conclusiones]"""
import sys
from pathlib import Path
from PIL import Image
root = Path(__file__).resolve().parents[3]
out = root/'build/render'; out.mkdir(parents=True, exist_ok=True)
TPL = root/'build/assets/plantilla-desempacada/ppt/media/image4.png'
SLIDE_W, SLIDE_H = 13.3333, 7.5
ZC = (0.60, 1.55, 12.13, 5.40)          # x, y, w, h en pulgadas
names = sys.argv[1:] or ['P13-entregables', 'P15-conclusiones']
tpl = Image.open(TPL).convert('RGB')
PPI = tpl.width / SLIDE_W                 # ppi real del fondo de la plantilla (216)
sl = []
for n in names:
    img = tpl.copy()
    p = Image.open(root/f'build/panels/{n}.png').convert('RGBA')
    pw, ph = int(ZC[2] * PPI), int(ZC[3] * PPI)
    p = p.resize((pw, ph), Image.LANCZOS)
    img.paste(p, (int(ZC[0] * PPI), int(ZC[1] * PPI)), p)
    img.save(out/f'control-{n}.png')
    sl.append(img)
    print('render', out/f'control-{n}.png', img.size, f'({PPI:.1f} ppi, panel {pw}x{ph})')
if len(sl) > 1:
    sheet = Image.new('RGB', (sl[0].width, sum(s.height for s in sl)), '#ffffff')
    y = 0
    for s in sl:
        sheet.paste(s, (0, y)); y += s.height
    name = 'control_' + '_'.join(n.split('-')[0].lower() for n in names) + '_final.jpg'
    sheet.save(out/name, quality=92)
    print('hoja', out/name, sheet.size)
