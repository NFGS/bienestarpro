"""Hoja de contacto: cada panel sobre el recorte de la onda de image4.png en su posición real (ZC x 0,60 · y 1,55 in; P8 y P10 con su origen).
Los marcadores punteados indican dónde van los videos (V4 en P10; V7 en P8; V5 sobre P13). -> build/panels/_contacto.jpg"""
import json
from pathlib import Path
from PIL import Image, ImageDraw
root = Path(__file__).resolve().parents[3]
names = ['P4-objetivos','P5-justificacion','P6-marco','P7-metodologia','P8-diagnostico','P9-modulos','P10-pilares','P11-rag','P12-ux','P13-entregables','P14-impactos','P15-conclusiones']
bgw = Image.open(root/'build/assets/plantilla-desempacada/ppt/media/image4.png').convert('RGB').resize((2667,1500), Image.LANCZOS)
tw, th = 1000, 444
rows = (len(names)+1)//2
sheet = Image.new('RGB', (tw*2+30, (th+10)*rows+10), '#c9c9c9')
def dashed(d, box, color='#9a9a9a', w=4, dash=18):
    x0,y0,x1,y1 = box
    for x in range(x0, x1, dash*2): d.line([(x,y0),(min(x+dash,x1),y0)], fill=color, width=w); d.line([(x,y1),(min(x+dash,x1),y1)], fill=color, width=w)
    for y in range(y0, y1, dash*2): d.line([(x0,y),(x0,min(y+dash,y1))], fill=color, width=w); d.line([(x1,y),(x1,min(y+dash,y1))], fill=color, width=w)
for i, n in enumerate(names):
    k = n.split('-')[0]
    meta = json.loads((root/f'build/panels/{k}/layers.json').read_text())
    ox, oy = meta.get('origin', [0, 0])
    zc = bgw.crop((120, 310, 120+2426, 310+1080)).convert('RGBA')
    d = ImageDraw.Draw(zc)
    if k == 'P10': dashed(d, (0, 112, 1360, 112+856))          # V4: 1360x856 px centrado en vertical
    if k == 'P8': dashed(d, (0, 90, 1320, 90+990))               # V7: 1320x990 px (x 0,60 in · y 2,00 in)
    if k == 'P13': dashed(d, (0, 0, 2426, 500))                  # V5: franja superior de cifras
    p = Image.open(root/f'build/panels/{n}.png').convert('RGBA')
    zc.alpha_composite(p, (ox, oy))
    sheet.paste(zc.convert('RGB').resize((tw, th), Image.LANCZOS), (10+(i%2)*(tw+10), 10+(i//2)*(th+10)))
sheet.save(root/'build/panels/_contacto.jpg', quality=90)
print(root/'build/panels/_contacto.jpg', sheet.size)
