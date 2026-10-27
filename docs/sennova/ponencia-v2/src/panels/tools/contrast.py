"""Genera CONTRASTE.md a partir de las mediciones del DOM renderizado (_dist/<ID>.report.json): para cada texto, color efectivo vs. fondo efectivo
(mezclando transparencias sobre blanco, que es el fondo de la diapositiva). Umbral: texto ≥ 4,5 : 1; gráficos (íconos) ≥ 3 : 1."""
import json
from pathlib import Path
here = Path(__file__).resolve().parent
dist = here.parent/'_dist'
rows = []; fails = 0; total = 0
for f in sorted(dist.glob('P*.report.json'), key=lambda p: int(p.stem.split('.')[0][1:])):
    r = json.loads(f.read_text()); k = f.stem.split('.')[0]
    for p in sorted(r['pairs'], key=lambda q: q['ratio']):
        need = 4.5 if p['kind'] == 'texto' else 3.0
        ok = p['ratio'] >= need; total += 1; fails += (not ok)
        rows.append((k, p['kind'], p['fg'], p['bg'], p['ratio'], need, ok, p['n'], (p['sample'].get('baseVal', '') if isinstance(p['sample'], dict) else str(p['sample'])).replace('|', '/')))
out = ['# CONTRASTE — verificación WCAG 2.1 AA de los paneles', '',
 'Medido en el DOM renderizado por `build-panels.mjs` (color efectivo del texto contra el fondo efectivo; las transparencias se mezclan sobre blanco, el fondo de la diapositiva). '
 'Umbrales: texto ≥ 4,5 : 1 (se aplica este valor aunque todo el texto sea «grande» según WCAG); íconos y gráficos ≥ 3 : 1. '
 'Paleta única: navy `#00304D`, verde `#39A900` / `#007832`, superficies `#FFFFFF` / `#F6F6F6`, ámbar `#FDC300` solo para estados «En curso» y «Por medir», tinta `#202A19`.', '',
 '| Panel | Tipo | Primer plano | Fondo | Relación | Mínimo | Resultado | Usos | Ejemplo |', '|---|---|---|---|---|---|---|---|---|']
for k, kind, fg, bg, ratio, need, ok, n, sample in rows:
    out.append(f'| {k} | {kind} | {fg} | {bg} | {ratio:.2f} : 1 | {need:.1f} : 1 | {"Cumple" if ok else "NO CUMPLE"} | {n} | {sample} |')
tmin = min((r[4] for r in rows if r[1] == 'texto'), default=0); gmin = min((r[4] for r in rows if r[1] == 'gráfico'), default=0)
out += ['', f'**Resultado: {total - fails} de {total} pares cumplen AA ({100*(total-fails)/total:.0f} %).** Mínimo en texto: {tmin:.2f} : 1; mínimo en gráficos: {gmin:.2f} : 1.', '',
 'Regenerar: `node build-panels.mjs && python3 tools/contrast.py`.']
(here.parent/'CONTRASTE.md').write_text('\n'.join(out) + '\n')
print(f'{total - fails}/{total} pares cumplen; texto mín {tmin:.2f}; gráfico mín {gmin:.2f}')
