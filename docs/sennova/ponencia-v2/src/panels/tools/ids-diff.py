"""Compara los ids de capa actuales con DOS líneas base:
  A) respaldo del autor: build/panels_v2_backup_20261027/<ID>/layers.json
  B) entrega anterior a esta tarea: tools/ids-previos.json
Salida: por panel, ids nuevos, eliminados y con orden distinto. Uso: python3 tools/ids-diff.py"""
import json
from pathlib import Path
root = Path(__file__).resolve().parents[3]; here = Path(__file__).resolve().parent
cur_dir, old_dir = root/'build/panels', root/'build/panels_v2_backup_20261027'
prev = json.loads((here/'ids-previos.json').read_text())          # {ID: [[orden, id], ...]}
cur = {}
for d in sorted([p for p in cur_dir.iterdir() if p.is_dir()], key=lambda p: int(p.name[1:])):
    cur[d.name] = json.loads((d/'layers.json').read_text())
def cmp(label, base):
    print(f'\n== {label}'); print('panel | capas (antes → ahora) | nuevos | eliminados | orden distinto'); tot = [0, 0, 0]
    for k, m in cur.items():
        cl = {l['id']: l['order'] for l in m['layers']}
        ol = base.get(k)
        if ol is None:
            print(f'{k} | — → {len(cl)} | PANEL NUEVO ({", ".join(cl)}) | — | —'); tot[0] += len(cl); continue
        nuevos = [i for i in cl if i not in ol]; elim = [i for i in ol if i not in cl]; ordc = [f'{i} {ol[i]}→{cl[i]}' for i in cl if i in ol and ol[i] != cl[i]]
        tot[0] += len(nuevos); tot[1] += len(elim); tot[2] += len(ordc)
        print(f"{k} | {len(ol)} → {len(cl)} | {', '.join(nuevos) or '—'} | {', '.join(elim) or '—'} | {', '.join(ordc) or '—'}")
    print(f'TOTAL nuevos={tot[0]} eliminados={tot[1]} orden={tot[2]}')
A = {}
for k in cur:
    f = old_dir/k/'layers.json'
    if f.exists(): A[k] = {l['id']: l['order'] for l in json.loads(f.read_text())['layers']}
cmp('A) respaldo del autor (build/panels_v2_backup_20261027)', A)
B = {k: {i: o for o, i in v} for k, v in prev.items()}
cmp('B) entrega anterior a esta tarea (tools/ids-previos.json)', B)
print('\norigin / tamaño:', {k: (m['size'], m.get('origin')) for k, m in cur.items() if k in ('P8', 'P10')})
