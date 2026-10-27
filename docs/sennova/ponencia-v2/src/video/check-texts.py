#!/usr/bin/env python3
"""Comprueba por OCR (tesseract -l spa) que el texto exigido aparece en los fotogramas muestreados cada 0,5 s y en el póster.
Nivel 'exacto' = la frase aparece contigua (normalizada); nivel 'palabras' = todas sus palabras aparecen aunque el OCR las haya separado."""
import os, re, glob, subprocess, json, sys
import numpy as np
from PIL import Image, ImageOps
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(os.path.join(H, '..', '..')); VID = os.path.join(R, 'build', 'video'); FR = os.path.join(VID, '_frames')
NAMES = {'V2': 'caos-a-sistema', 'V3': 'arquitectura-flujo', 'V4': 'ia-local-demo', 'V5': 'cifras', 'V7': 'diagnostico-inicial'}
REQ = {
 'V4': ['Simulación con datos sintéticos', '¿Cómo convoco a una reunión con los voceros de ficha?', 'Abre Reuniones y agenda en el menú.', 'Crea la convocatoria y selecciona a los voceros.',
        'Envía la convocatoria y revisa las confirmaciones.', 'Manual Reuniones y agenda', 'Clasificar un mensaje', 'No me llegó el aviso de la reunión', 'Tema: Notificaciones', 'Tono: Queja',
        'Funciona sin internet', 'Sigo respondiendo con los manuales guardados en este equipo.', 'Asistente de IA Local'],
 'V5': ['módulos', 'requisitos funcionales', 'casos de uso', 'historias de usuario', 'requisitos no funcionales', 'decisiones de arquitectura (ADR)'],
 'V7': ['Representación ilustrativa · elaboración propia a partir de la reunión con el área', 'Proceso anterior', 'Diagnóstico', 'Hallazgos preliminares', 'Funcionarios', 'Instructores', 'Aprendices',
        'Reunión', 'Entrevistas', 'Observación', 'Línea base', 'Realizada', 'Instrumento elaborado', 'Por medir', 'Información dispersa', 'Avisos tardíos', 'Gestión manual',
        'Conocimiento sin organizar', 'Requisitos de BienestarPro'],
 'V3': ['PWA', 'React 19', 'API modular', 'NestJS', 'PostgreSQL', 'RLS por centro', 'Redis + BullMQ', 'Hub de notificaciones', 'outbox', 'Correo', 'operativo', 'WhatsApp', 'Push', 'adaptador conectable',
        'Servicio de IA', 'Python · FastAPI', 'Modelo local', 'Ollama', 'pgvector', 'Frontera local', 'Gestión y notificaciones', 'Consulta de IA local', 'Operativo', 'Adaptador conectable'],
 'V2': ['BienestarPro', 'Administración', 'Fichas por jornada', 'Notificaciones', 'Contactos de emergencia', 'Noticias y campañas', 'Encuestas', 'Reuniones y agenda', 'Informes', 'IA Local'],
}
def norm(s):
    s = s.lower().replace('|', 'i')
    s = re.sub(r'[^\wáéíóúñü ]', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()
def ocr(im, psm):
    im.save('/tmp/_o.png')
    return subprocess.run(['tesseract', '/tmp/_o.png', '-', '-l', 'spa', '--psm', str(psm)], capture_output=True, text=True).stdout
def text_of(vid):
    d = os.path.join(FR, '_x', vid); files = sorted(glob.glob(os.path.join(d, 's*.png'))) + [os.path.join(VID, f'{vid}-{NAMES[vid]}-poster.png')]
    acc = []
    for f in files:
        im = Image.open(f).convert('RGB')
        for variant in (im, ImageOps.invert(im)):
            for psm in (11, 6):
                acc.append(norm(ocr(variant, psm)))
    return ' '.join(acc), len(files)
out = {}
for vid, phrases in REQ.items():
    txt, n = text_of(vid); words = set(txt.split())
    res = {'exacto': [], 'palabras': [], 'ausente': []}
    for ph in phrases:
        k = norm(ph)
        if k in txt: res['exacto'].append(ph)
        elif all(w in words for w in k.split()): res['palabras'].append(ph)
        else: res['ausente'].append(ph)
    out[vid] = res
    print(f'{vid}: {n} imágenes (cada 0,5 s + póster, OCR normal e invertido) | exactas {len(res["exacto"])}/{len(phrases)} | solo por palabras {len(res["palabras"])} {res["palabras"]} | ausentes {res["ausente"]}')
json.dump(out, open(os.path.join(FR, 'check-texts.json'), 'w'), ensure_ascii=False, indent=1)
