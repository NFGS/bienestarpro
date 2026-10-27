"""Verificación completa de los paneles (sale con código 1 si falla algo duro).
Uso: python3 tools/verify.py            (después de `node build-panels.mjs`)
Comprueba por panel: dimensiones/modo, extensión del alfa (contenido de y≈12 a y≈1068; P13 libre arriba), texto literal (DOM y OCR),
textos que no deben aparecer, términos prohibidos (OCR + HTML + md), cian (archivos y píxeles), paréntesis en cursiva, justificado,
viudas/fragmentos, fuente mínima y contraste (estos últimos desde _dist/<ID>.report.json, medidos en el DOM)."""
import json, re, subprocess, sys, unicodedata
from pathlib import Path
import numpy as np
from PIL import Image

here = Path(__file__).resolve().parent
pan = here.parent                      # src/panels
srcdir = pan.parent                    # src
root = srcdir.parent                   # ponencia-v2
exp = json.loads((here/'expected.json').read_text())
ausentes = exp.pop('_ausentes', {})
SIZES = {'P8': (1056, 1080), 'P10': (1040, 1080)}
FORB = re.compile(r'refrigerio|cafeter[ií]a|porter[ií]a|vigilante|visitante|port[aá]til|kiosco|qr de entrega|planilla de entrega|desperdicio|sobreproducci[oó]n|\bfilas\b|consolidado para cafeter', re.I)

def norm(s):
    s = unicodedata.normalize('NFKC', s).replace('\u00a0', ' ').replace('\u00ad', '')
    return re.sub(r'\s+', ' ', s).strip()
def words(s): return re.findall(r'[a-záéíóúñü0-9]+', unicodedata.normalize('NFKC', s).lower())

def ocr_text(im, tag):
    bg = Image.new('RGB', im.size, '#FFFFFF'); bg.paste(im, (0, 0), im)
    tmp = f'/tmp/vfy-{tag}.png'; bg.save(tmp)
    return ' '.join(subprocess.run(['tesseract', tmp, '-', '-l', 'spa', '--psm', psm], capture_output=True, text=True).stdout for psm in ('3', '11'))

# ---- cian en archivos fuente (CSS/SVG/HTML/JS/PY/MD/JSON) ----
CYAN_HEX = '50e5' + 'f9'          # se arma así para que este archivo no contenga la clave literal
cyan_files = []
for p in list(pan.rglob('*')) + [srcdir/'02-direccion-de-arte.md']:
    if not p.is_file() or 'node_modules' in p.parts or p.suffix.lower() in ('.png', '.jpg', '.jpeg', '.ttf', '.mp4'): continue
    try: t = p.read_text(errors='ignore').lower()
    except Exception: continue
    if CYAN_HEX in t and p.name != 'verify.py': cyan_files.append(str(p.relative_to(root)))
for p in (root/'build/assets/icons').glob('*.svg'):
    if CYAN_HEX in p.read_text(errors='ignore').lower(): cyan_files.append(str(p.relative_to(root)))

def cyan_pixels(arr):
    r, g, b, a = (arr[..., i].astype(int) for i in range(4))
    dist = np.sqrt((r - 80) ** 2 + (g - 229) ** 2 + (b - 249) ** 2)
    return int(((dist < 70) & (a >= 128)).sum()), int(((g > 185) & (b > 200) & (r < 140) & (b >= g - 40) & (a >= 128)).sum())

# ---- md a barrer por términos prohibidos ----
md_files = [pan/'ALT-TEXTOS.md', pan/'CONTRASTE.md', pan/'PROGRESO.md', srcdir/'02-direccion-de-arte.md', root/'build/assets/icons/INDEX.md']
md_hits = {str(p.relative_to(root)): sorted(set(m.group(0).lower() for m in FORB.finditer(p.read_text()))) for p in md_files if p.exists()}
html_files = sorted(pan.glob('*.html')) + sorted(pan.glob('_dist/*.html'))
html_hits = {p.name: sorted(set(m.group(0).lower() for m in FORB.finditer(p.read_text()))) for p in html_files}

hard_fail = 0
rows = []
tot_w = tot_ok = 0
for name, items in exp.items():
    if name.startswith('_'): continue
    k = name.split('-')[0]
    png = root/f'build/panels/{name}.png'
    im = Image.open(png).convert('RGBA') if Image.open(png).mode == 'RGBA' else None
    raw = Image.open(png)
    exp_size = SIZES.get(k, (2426, 1080))
    ok_dim = raw.size == exp_size and raw.mode == 'RGBA'
    arr = np.array(raw.convert('RGBA'))
    bbox = raw.getchannel('A').getbbox()
    top, bottom, left, right = bbox[1], bbox[3], bbox[0], bbox[2]
    ok_top = (top >= 500) if k == 'P13' else (top <= 16)
    # texto literal en el DOM
    dom = norm((pan/'_dist'/f'{name}.txt').read_text())
    miss_dom = [e for e in items if norm(e) not in dom]
    present = [e for e in ausentes.get(name, []) if norm(e) in dom]
    # OCR
    ocr = ocr_text(raw, name)
    pool = set(words(ocr)); w_all = w_ok = 0; weak = []
    for e in items:
        ws = words(e); ok = [w for w in ws if w in pool or len(w) < 3]
        w_all += len(ws); w_ok += len(ok)
        if len(ok) / max(1, len(ws)) < 0.85: weak.append(e[:36])
    tot_w += w_all; tot_ok += w_ok
    forb = sorted(set(m.group(0).lower() for m in FORB.finditer(ocr)))
    forb_html = html_hits.get(f'{name}.html', [])
    # cian en píxeles: panel completo, base y todas las capas
    cy_strict = cy_loose = 0
    for f in [png] + sorted((root/f'build/panels/{k}').glob('*.png')):
        c1, c2 = cyan_pixels(np.array(Image.open(f).convert('RGBA'))); cy_strict += c1; cy_loose += c2
    rep = json.loads((pan/'_dist'/f'{k}.report.json').read_text())
    stats = rep['stats']
    last_min = min([s['lastLen'] for s in stats] or [99]); frag_min = min([min(s['fragLeft'], s['fragRight']) for s in stats] or [99])
    fragL_min = min([s['fragLeft'] for s in stats] or [99])
    worst = rep['worst']['ratio']; minsp = min([s['minRatio'] for s in stats if s['lines'] > 1] or [99])
    tmin = min([p['ratio'] for p in rep['pairs'] if p['kind'] == 'texto'] or [99]); gmin = min([p['ratio'] for p in rep['pairs'] if p['kind'] == 'gráfico'] or [99])
    fails = []
    if not ok_dim: fails.append(f'dimensiones {raw.size} {raw.mode}')
    if not ok_top: fails.append(f'contenido arranca en y={top}')
    if miss_dom: fails.append('DOM faltan: ' + '; '.join(m[:30] for m in miss_dom))
    if present: fails.append('aparece texto que debe estar ausente: ' + '; '.join(present))
    if forb or forb_html: fails.append(f'prohibidos {forb + forb_html}')
    if cy_strict or cy_loose: fails.append(f'píxeles cian {cy_strict}/{cy_loose}')
    if rep['parenDom'] != rep['wrapped']: fails.append('paréntesis sin envolver')
    if worst > 2.2: fails.append(f'justificado {worst:.2f}×')
    if minsp < 0.8: fails.append(f'espacio cerrado {minsp:.2f}×')
    if last_min < 8: fails.append(f'viuda: última línea de {last_min} caracteres')
    if frag_min < 3: fails.append(f'fragmento de {frag_min} letras')
    if tmin < 4.5 or gmin < 3: fails.append(f'contraste {tmin:.2f}/{gmin:.2f}')
    if rep['problems']: fails.append('build: ' + '; '.join(rep['problems']))
    hard_fail += len(fails)
    rows.append(dict(name=name, k=k, dim=f'{raw.size[0]}×{raw.size[1]} {raw.mode}', alpha=f'y {top}–{bottom}, x {left}–{right}', dom=f'{len(items) - len(miss_dom)}/{len(items)}',
                     ocr=f'{100 * w_ok / max(1, w_all):.1f} %', weak=weak, forb=len(forb) + len(forb_html), cy=f'{cy_strict}/{cy_loose}',
                     par=f"{rep['wrapped']}={rep['parenDom']}", just=f'{worst:.2f}×', minsp=f'{minsp:.2f}×', last=last_min, frag=('—' if frag_min == 99 else frag_min),
                     fragL=('—' if fragL_min == 99 else fragL_min), font=rep['min'], tmin=f'{tmin:.2f}', gmin=f'{gmin:.2f}', fails=fails, emfonts=rep['emFonts']))

print(f"{'panel':16} {'dim/modo':16} {'alfa (contenido)':26} {'DOM':7} {'OCR':8} {'proh':4} {'cian px':8} {'( )=em':8} {'just':6} {'espmin':6} {'últ':4} {'frag':5} {'font':5} {'cont.txt':8}")
for r in rows:
    print(f"{r['name']:16} {r['dim']:16} {r['alpha']:26} {r['dom']:7} {r['ocr']:8} {r['forb']:<4} {r['cy']:8} {r['par']:8} {r['just']:6} {r['minsp']:6} {r['last']:<4} {str(r['frag']):5} {r['font']:<5} {r['tmin']:8}")
print()
print('OCR global:', f'{tot_ok}/{tot_w} palabras = {100 * tot_ok / tot_w:.1f} %')
for r in rows:
    if r['weak']: print('  OCR bajo (<85 %) en', r['name'], '->', r['weak'])
print('cian en archivos fuente:', cyan_files or 0)
print('prohibidos en md:', {k: v for k, v in md_hits.items() if v} or 0)
print('prohibidos en HTML (fuente y _dist):', {k: v for k, v in html_hits.items() if v} or 0)
print('cursiva real (fuentes usadas por <em>):', sorted({f for r in rows for f in r['emfonts']}))
tot_par = sum(int(r['par'].split('=')[0]) for r in rows); print('paréntesis envueltos en total:', tot_par)
for r in rows:
    for f in r['fails']: print('FALLA', r['name'], '->', f)
md_bad = [k for k, v in md_hits.items() if v]
if cyan_files: hard_fail += 1
if md_bad: hard_fail += 1; print('FALLA md con términos prohibidos:', md_bad)
if any(html_hits.values()): hard_fail += 1
print('\nRESULTADO:', 'TODO OK' if not hard_fail else f'{hard_fail} fallo(s)')
json.dump(rows, open('/tmp/verify-rows.json', 'w'), ensure_ascii=False, indent=1)
sys.exit(1 if hard_fail else 0)
