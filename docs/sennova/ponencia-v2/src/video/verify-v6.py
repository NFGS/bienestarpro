#!/usr/bin/env python3
"""V6: diferencia media entre cada fotograma y image5 (escalada) DENTRO de la máscara de exclusión; debe ser 0 en los PNG de salida."""
import numpy as np, glob, os, subprocess
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(os.path.join(H, '..', '..'))
base = np.asarray(Image.open(os.path.join(H, 'assets', 'base-1920x1080.png')).convert('RGB')).astype(np.int16)
excl = np.asarray(Image.open(os.path.join(H, 'assets', 'mask-excluded.png'))) > 0
fr = sorted(glob.glob(os.path.join(R, 'build', 'video', '_frames', 'V6', 'f*.png')))
def d(p):
    a = np.asarray(Image.open(p).convert('RGB')).astype(np.int16)
    return np.abs(a - base)[excl].mean(), np.abs(a - base)[excl].max(), np.abs(a - base)[~excl].mean()
res = [d(p) for p in fr]
print('PNG renderizados:', len(fr), 'cuadros | máscara excluida: %.2f%% de la imagen' % (excl.mean() * 100))
print('  primer cuadro  dif media en máscara = %.4f (máx %d)' % res[0][:2])
print('  último cuadro  dif media en máscara = %.4f (máx %d)' % res[-1][:2])
print('  TODOS los cuadros: dif media máx en máscara = %.4f | dif máx absoluta = %d' % (max(r[0] for r in res), max(r[1] for r in res)))
print('  dif media FUERA de la máscara (nodos): primero %.3f, último %.3f' % (res[0][2], res[-1][2]))
mp4 = os.path.join(R, 'build', 'video', 'V6-cierre.mp4')
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', mp4, '-vf', 'select=eq(n\\,0)', '-frames:v', '1', '/tmp/_m0.png'], check=True)
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-sseof', '-0.1', '-i', mp4, '-update', '1', '-frames:v', '1', '/tmp/_m1.png'], check=True)
for n, p in (('primero', '/tmp/_m0.png'), ('último', '/tmp/_m1.png')):
    a = d(p); print('MP4 decodificado, %s: dif media en máscara = %.3f (compresión H.264), máx %d' % (n, a[0], a[1]))
