#!/usr/bin/env python3
"""Verificación de los videos: faststart, muestreo 1 cada 0,5 s -> OCR (spa) -> términos prohibidos, y diferencia de bucle."""
import subprocess, re, os, sys, json, glob
import numpy as np
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
VID = os.path.join(ROOT, 'build', 'video'); TMP = os.path.join(VID, '_frames', '_ocr'); os.makedirs(TMP, exist_ok=True)
FORB = ['refrigerio', 'cafeter', 'porter', 'vigilante', 'visitante', 'portátil', 'portatil', 'kiosco', 'planilla', 'desperdicio', 'sobreproducci', 'filas', 'qr de entrega']
LOOPS = {'V1', 'V3', 'V6'}
def norm(s): return re.sub(r'\s+', ' ', s.lower())
out = {}
for mp4 in sorted(f for f in glob.glob(os.path.join(VID, 'V?-*.mp4')) if '_v1-opaco' not in f):
    vid = os.path.basename(mp4)[:2]
    d = os.path.join(TMP, vid); os.makedirs(d, exist_ok=True)
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', mp4, '-vf', 'fps=2', os.path.join(d, 's%03d.png')], check=True)
    texts = []
    files = sorted(glob.glob(os.path.join(d, 's*.png')))
    for f in files + [mp4.replace('.mp4', '-poster.png')]:
        im = Image.open(f).convert('RGB')
        if im.size[0] < 1500: im = im.resize((im.size[0] * 2, im.size[1] * 2))
        # navy/verde: invertir si el fondo es oscuro para mejorar OCR
        if np.asarray(im).mean() < 110: im = Image.fromarray(255 - np.asarray(im))
        im.save('/tmp/_ocr.png')
        t = subprocess.run(['tesseract', '/tmp/_ocr.png', '-', '-l', 'spa', '--psm', '11'], capture_output=True, text=True).stdout
        texts.append(norm(t))
    alltext = ' '.join(texts)
    hits = [w for w in FORB if w in alltext]
    r = {'samples': len(files), 'forbidden_hits': hits, 'ocr_text': alltext}
    # faststart: moov antes que mdat
    b = open(mp4, 'rb').read(4096 * 16); r['faststart'] = b.find(b'moov') != -1 and (b.find(b'mdat') == -1 or b.find(b'moov') < b.find(b'mdat'))
    # bucle: diferencia último vs primero comparada con la diferencia entre cuadros consecutivos
    fr = sorted(glob.glob(os.path.join(VID, '_frames', vid, 'f*.png')))
    if vid in LOOPS and fr:
        a = lambda p: np.asarray(Image.open(p).convert('L'), dtype=np.float32)
        last, first = a(fr[-1]), a(fr[0])
        cons = [np.abs(a(fr[i]) - a(fr[i + 1])).mean() for i in range(0, len(fr) - 1, max(1, len(fr) // 40))]
        r['loop'] = {'mean_abs_diff_last_first': round(float(np.abs(last - first).mean()), 4), 'mean_abs_diff_consecutive_avg': round(float(np.mean(cons)), 4), 'consecutive_max': round(float(np.max(cons)), 4),
                     'pct_pixels_diff_gt8': round(float((np.abs(last - first) > 8).mean() * 100), 4)}
    out[vid] = r
json.dump(out, open(os.path.join(VID, '_frames', 'verify.json'), 'w'), ensure_ascii=False, indent=1)
for k, v in out.items():
    print(k, 'muestras', v['samples'], '| prohibidos:', v['forbidden_hits'] or 'ninguno', '| faststart:', v['faststart'], '|', v.get('loop', ''))
