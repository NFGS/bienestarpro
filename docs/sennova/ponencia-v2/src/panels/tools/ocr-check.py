"""OCR (tesseract spa, psm 3 y 11) vs. texto del guion: recall de palabras por bloque + barrido de términos prohibidos."""
import json, re, subprocess, unicodedata
from pathlib import Path
from PIL import Image
here = Path(__file__).resolve().parent; root = here.parent.parent.parent
exp = json.loads((here/'expected.json').read_text())
FORB = re.compile(r'refrigerio|cafeter[ií]a|porter[ií]a|vigilante|visitante|port[aá]til|kiosco|qr de entrega|planilla de entrega|desperdicio|sobreproducci[oó]n|\bfilas\b', re.I)
def words(s): return re.findall(r'[a-záéíóúñü0-9]+', unicodedata.normalize('NFKC', s).lower())
tot_w = tot_ok = 0; forb_total = 0
for name, items in exp.items():
    if name.startswith('_'): continue
    im = Image.open(root/f'build/panels/{name}.png').convert('RGBA')
    bg = Image.new('RGB', im.size, '#FFFFFF'); bg.paste(im, (0,0), im)
    tmp = f'/tmp/ocr2-{name}.png'; bg.save(tmp)
    txt = ''
    for psm in ('3','11'):
        txt += ' ' + subprocess.run(['tesseract', tmp, '-', '-l', 'spa', '--psm', psm], capture_output=True, text=True).stdout
    # P11 y tarjetas navy: repetir en negativo para mejorar el OCR
    from PIL import ImageOps
    ImageOps.invert(bg).save(tmp)
    txt += ' ' + subprocess.run(['tesseract', tmp, '-', '-l', 'spa', '--psm', '11'], capture_output=True, text=True).stdout
    pool = set(words(txt))
    bad = []; w_all = w_ok = 0
    for e in items:
        ws = words(e); ok = [w for w in ws if w in pool or len(w) < 3]
        w_all += len(ws); w_ok += len(ok)
        if len(ok)/max(1,len(ws)) < 0.85: bad.append((e[:48], f'{len(ok)}/{len(ws)}'))
    f = sorted(set(m.group(0).lower() for m in FORB.finditer(txt))); forb_total += len(f)
    tot_w += w_all; tot_ok += w_ok
    print(f'{name:18} palabras reconocidas {w_ok}/{w_all} ({100*w_ok/w_all:.1f} %)  prohibidos OCR={f or 0}')
    for b in bad: print('    revisar:', b)
print(f'GLOBAL {tot_ok}/{tot_w} = {100*tot_ok/tot_w:.1f} %  | prohibidos OCR: {forb_total}')
