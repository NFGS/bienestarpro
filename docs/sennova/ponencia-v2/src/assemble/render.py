#!/usr/bin/env python3
"""Render de control: .pptx -> PDF (LibreOffice, vía el envoltorio de la skill) -> JPG por diapositiva + contacto.

    python3 render.py <archivo.pptx> <etiqueta> [dpi]
Escribe en build/render/: <etiqueta>.pdf, <etiqueta>-NN.jpg y <etiqueta>-contacto.jpg (sobrescribe).
"""
import shutil
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).parent))
import core as C

src = Path(sys.argv[1])
tag = sys.argv[2]
dpi = sys.argv[3] if len(sys.argv) > 3 else "80"
C.RENDER.mkdir(parents=True, exist_ok=True)
tmp = Path("/tmp/opencode") / f"{tag}.pptx"
shutil.copyfile(src, tmp)
env = dict(__import__("os").environ)
env["PYTHONPATH"] = str(C.SKILL)
subprocess.run([sys.executable, str(C.SKILL / "office/soffice.py"), "--headless", "--convert-to", "pdf",
                "--outdir", str(C.RENDER), str(tmp)], check=True, capture_output=True, env=env)
pdf = C.RENDER / f"{tag}.pdf"
subprocess.run(["pdftoppm", "-jpeg", "-r", dpi, str(pdf), str(C.RENDER / tag)], check=True)
pages = sorted(p for p in C.RENDER.glob(f"{tag}-[0-9]*.jpg") if p.stat().st_size > 0)
ims = [Image.open(p) for p in pages]
w, h = ims[0].size
tw = 480
th = int(h * tw / w)
cols = 4
rows = (len(ims) + cols - 1) // cols
sheet = Image.new("RGB", (cols * tw, rows * th), "white")
for i, im in enumerate(ims):
    t = im.resize((tw, th))
    d = ImageDraw.Draw(t)
    d.rectangle((0, 0, 28, 18), fill="black")
    d.text((4, 3), str(i + 1), fill="white")
    sheet.paste(t, ((i % cols) * tw, (i // cols) * th))
sheet.save(C.RENDER / f"{tag}-contacto.jpg", quality=88)
print(len(pages), "páginas;", C.RENDER / f"{tag}-contacto.jpg")
