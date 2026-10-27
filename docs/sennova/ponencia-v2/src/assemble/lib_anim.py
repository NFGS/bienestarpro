"""Generador de <p:timing> (animaciones de entrada y reproducción de medios) para PowerPoint.

Modelo: una lista de *pasos*. Cada paso es una lista de efectos; el primero es «después de anterior»
(afterEffect) y los demás «con anterior» (withEffect). Todo arranca solo al entrar la diapositiva
(sin clic): el <p:par> externo lleva evt="onBegin" sobre el nodo mainSeq.
Efectos:
  ("fade", spid, delay_ms)  -> Flotar hacia dentro (presetID 42): fundido + desplazamiento vertical ≤ 24 px
  ("media", spid, loop)     -> mediacall playFrom(0.0), mudo
"""
from __future__ import annotations

from lxml import etree

NS_P = "http://schemas.openxmlformats.org/presentationml/2006/main"
NS_A = "http://schemas.openxmlformats.org/drawingml/2006/main"

DUR_MS = 350
STAGGER_MS = 120
# 12 px sobre una diapositiva de 720 px de alto (7,5 in a 96 ppp) = 0,0167 de la altura
FLOAT_FRAC = ".0167"


class _Ids:
    def __init__(self):
        self.n = 0

    def __call__(self) -> int:
        self.n += 1
        return self.n


def _fade(ids: _Ids, spid: int, node_type: str, delay: int) -> str:
    a, b, c, d = ids(), ids(), ids(), ids()
    return (
        f'<p:par><p:cTn id="{a}" presetID="42" presetClass="entr" presetSubtype="0" fill="hold" nodeType="{node_type}">'
        f'<p:stCondLst><p:cond delay="{delay}"/></p:stCondLst><p:childTnLst>'
        f'<p:set><p:cBhvr><p:cTn id="{b}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>'
        f'<p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr>'
        f'<p:to><p:strVal val="visible"/></p:to></p:set>'
        f'<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="{c}" dur="{DUR_MS}"/>'
        f'<p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl></p:cBhvr></p:animEffect>'
        f'<p:anim calcmode="lin" valueType="num"><p:cBhvr additive="base"><p:cTn id="{d}" dur="{DUR_MS}" fill="hold"/>'
        f'<p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl><p:attrNameLst><p:attrName>ppt_y</p:attrName></p:attrNameLst></p:cBhvr>'
        f'<p:tavLst><p:tav tm="0"><p:val><p:strVal val="#ppt_y+{FLOAT_FRAC}"/></p:val></p:tav>'
        f'<p:tav tm="100000"><p:val><p:strVal val="#ppt_y"/></p:val></p:tav></p:tavLst></p:anim>'
        f'</p:childTnLst></p:cTn></p:par>'
    )


def _media_call(ids: _Ids, spid: int, node_type: str) -> str:
    a, b = ids(), ids()
    return (
        f'<p:par><p:cTn id="{a}" presetID="1" presetClass="mediacall" presetSubtype="0" fill="hold" nodeType="{node_type}">'
        f'<p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>'
        f'<p:cmd type="call" cmd="playFrom(0.0)"><p:cBhvr><p:cTn id="{b}" dur="1" fill="hold"/>'
        f'<p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl></p:cBhvr></p:cmd>'
        f'</p:childTnLst></p:cTn></p:par>'
    )


def _media_node(ids: _Ids, spid: int, loop: bool) -> str:
    a = ids()
    rep = ' repeatCount="indefinite"' if loop else ""
    return (
        f'<p:video><p:cMediaNode vol="0" showWhenStopped="1"><p:cTn id="{a}"{rep} fill="hold" display="0">'
        f'<p:stCondLst><p:cond delay="indefinite"/></p:stCondLst>'
        f'<p:endCondLst><p:cond evt="onStopAudio" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:endCondLst></p:cTn>'
        f'<p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl></p:cMediaNode></p:video>'
    )


def build_steps_from_groups(groups: list[list[int]]) -> list[list[tuple]]:
    """groups: lista de listas de spid. Cada sublista = un paso (el 1.º después de anterior, el resto con anterior)."""
    return [[("fade", s, 0) for s in g] for g in groups]


def build_timing(steps: list[list[tuple]], media: list[tuple[int, bool]] | None = None):
    """steps: lista de pasos; media: [(spid, loop)] -> el primer vídeo arranca con el primer paso.
    Devuelve el elemento <p:timing> (lxml) o None si no hay nada que animar."""
    media = media or []
    if not steps and not media:
        return None
    steps = [list(s) for s in steps]
    if media:
        # los medios arrancan con el primer paso (withEffect) o solos
        first_media = [("media", sp, lp) for sp, lp in media]
        if steps:
            steps[0] = steps[0] + first_media
        else:
            steps = [first_media[:1]]
            # vídeos adicionales (no ocurre en este proyecto) irían como withEffect
            steps[0] += first_media[1:]
    ids = _Ids()
    ids()  # 1 tmRoot
    ids()  # 2 mainSeq
    outer = ids()  # 3
    body = []
    t_cursor = 0
    for si, step in enumerate(steps):
        inner = ids()
        effs = []
        step_dur = 0
        for ei, e in enumerate(step):
            nt = "afterEffect" if ei == 0 else "withEffect"
            if e[0] == "fade":
                delay = STAGGER_MS if si > 0 and ei == 0 else (e[2] if len(e) > 2 else 0)
                effs.append(_fade(ids, e[1], nt, delay))
                step_dur = max(step_dur, delay + DUR_MS)
            else:
                effs.append(_media_call(ids, e[1], nt))
                step_dur = max(step_dur, 1)
        body.append(
            f'<p:par><p:cTn id="{inner}" fill="hold"><p:stCondLst><p:cond delay="{t_cursor}"/></p:stCondLst>'
            f'<p:childTnLst>{"".join(effs)}</p:childTnLst></p:cTn></p:par>'
        )
        t_cursor += step_dur
    media_nodes = "".join(_media_node(ids, sp, lp) for sp, lp in media)
    xml = (
        f'<p:timing xmlns:p="{NS_P}" xmlns:a="{NS_A}"><p:tnLst><p:par>'
        f'<p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>'
        f'<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>'
        f'<p:par><p:cTn id="{outer}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/>'
        f'<p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst><p:childTnLst>'
        f'{"".join(body)}</p:childTnLst></p:cTn></p:par>'
        f'</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>'
        f'<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>'
        f'{media_nodes}'
        f'</p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>'
    )
    return etree.fromstring(xml)
