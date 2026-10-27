"""Compone un panel sobre el recorte de la onda de la plantilla (image4.png, 200 ppi) en su posición real dentro de la ZC.
Uso: python3 preview.py P4-objetivos [salida.png]   (por defecto /tmp/prev-<panel>.png). Todos los paneles son transparentes y van sobre fondo claro."""
import sys, json
from pathlib import Path
from PIL import Image
root = Path(__file__).resolve().parents[3]
name = sys.argv[1]
out = sys.argv[2] if len(sys.argv) > 2 else f'/tmp/prev-{name}.png'
bg = Image.open(root/'build/assets/plantilla-desempacada/ppt/media/image4.png').convert('RGB').resize((2667, 1500), Image.LANCZOS)
meta = json.loads((root/f'build/panels/{name.split("-")[0]}/layers.json').read_text())
ox, oy = meta.get('origin', [0, 0])
zc = bg.crop((120, 310, 120 + 2426, 310 + 1080))               # ZC: x 0,60 in · y 1,55 in
p = Image.open(root/f'build/panels/{name}.png').convert('RGBA')
zc.paste(p, (ox, oy), p)
zc.save(out)
print(out, p.size, p.mode, 'origen', (ox, oy))
