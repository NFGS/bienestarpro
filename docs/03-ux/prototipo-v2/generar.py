#!/usr/bin/env python3
"""Genera el prototipo de los flujos críticos del alcance vigente (A′, B′, C′).

El archivo es autocontenido (sin CDN, sin fuentes externas): el CSS se toma del
prototipo de la Fase 3, que ya implementa los tokens verificados de
`docs/03-ux/02-design-system.md` v0.2 y el reflujo de tabla a tarjetas en móvil
(WCAG 1.4.10). El cuerpo se construye aquí, para que las pantallas del alcance
vigente y su prototipo no puedan quedar desalineados.

Salida: docs/03-ux/prototipo-v2/index.html
"""
from __future__ import annotations

from pathlib import Path

# docs/03-ux/prototipo-v2/generar.py -> la raíz del repositorio está 3 niveles arriba
ROOT = Path(__file__).resolve().parents[3]
ORIGEN = ROOT / "docs/03-ux/prototipo/index.html"
DESTINO = ROOT / "docs/03-ux/prototipo-v2/index.html"

# ─────────────────────────────────────────────────────────────── datos del prototipo
# Datos sintéticos de ejemplo (nombres, documentos y fichas ficticios).
FICHAS = [
    ("2847012", "Aprendiz de Ejemplo 1", "Tecnología en Gestión de Empresas", "Mañana", "Activo"),
    ("2847013", "Aprendiz de Ejemplo 2", "Tecnología en Gestión de Empresas", "Mañana", "Activo"),
    ("2847021", "Aprendiz de Ejemplo 3", "Técnico en Electromecánica", "Tarde", "Activo"),
    ("2847034", "Aprendiz de Ejemplo 4", "Técnico en Electromecánica", "Tarde", "Inactivo"),
    ("2847050", "Aprendiz de Ejemplo 5", "Tecnología en Gestión de Empresas", "Mañana", "Activo"),
    ("2847063", "Aprendiz de Ejemplo 6", "Técnico en Gestión de Servicios", "Tarde", "Activo"),
]

PLANTILLAS = [
    ("Convocatoria a reunión", "v3", "2 usages", "En uso"),
    ("Aviso de cierre de jornada", "v2", "1 uso", "En uso"),
    ("Recordatorio de encuesta", "v1", "—", "Borrador"),
]

ACUSES = [
    ("Reunión de cierre de trimestre", "Correo", "Entregado", "12 oct, 9:14"),
    ("Reunión de cierre de trimestre", "WhatsApp", "Entregado", "12 oct, 9:16"),
    ("Aviso de jornada", "Correo", "Fallido", "12 oct, 10:02"),
    ("Convocatoria a encuesta de bienestar", "Correo", "Pendiente", "12 oct, 11:30"),
    ("Recordatorio de encuesta", "Push", "Entregado", "12 oct, 13:45"),
    ("Aviso de jornada", "WhatsApp", "Reintentado", "12 oct, 15:10"),
]


def celda_tabla(valores: list[str], etiquetas: list[str]) -> str:
    return "\n".join(
        f'                <td data-label="{et}">{v}</td>' for v, et in zip(valores, etiquetas)
    )


def filas_directorio() -> str:
    partes = []
    for ficha, nombre, programa, jornada, estado in FICHAS:
        chip = (
            '<span class="chip chip--success"><svg class="ic" aria-hidden="true"><use href="#i-check"/></svg>Activo</span>'
            if estado == "Activo"
            else '<span class="chip chip--neutral"><svg class="ic" aria-hidden="true"><use href="#i-info"/></svg>Inactivo</span>'
        )
        partes.append(f"""            <li class="list-row">
              <span class="list-row__id">{ficha}</span>
              <span class="list-row__name">{nombre}</span>
              <span class="list-row__meta">{programa} · Jornada {jornada}</span>
              {chip}
            </li>""")
    return "\n".join(partes)


def filas_plantillas() -> str:
    partes = []
    for titulo, version, usos, estado in PLANTILLAS:
        chip = (
            '<span class="chip chip--success"><svg class="ic" aria-hidden="true"><use href="#i-check"/></svg>En uso</span>'
            if estado == "En uso"
            else '<span class="chip chip--warning"><svg class="ic" aria-hidden="true"><use href="#i-clock"/></svg>Borrador</span>'
        )
        partes.append(f"""            <li class="list-row">
              <span class="list-row__name">{titulo}</span>
              <span class="list-row__meta">Versión {version} · {usos}</span>
              {chip}
            </li>""")
    return "\n".join(partes)


def filas_acuses() -> str:
    partes = []
    for notif, canal, estado, fecha in ACUSES:
        chip = {
            "Entregado": '<span class="chip chip--success"><svg class="ic" aria-hidden="true"><use href="#i-check"/></svg>Entregado</span>',
            "Fallido": '<span class="chip chip--error"><svg class="ic" aria-hidden="true"><use href="#i-alert"/></svg>Fallido</span>',
            "Pendiente": '<span class="chip chip--warning"><svg class="ic" aria-hidden="true"><use href="#i-clock"/></svg>Pendiente</span>',
            "Reintentado": '<span class="chip chip--info"><svg class="ic" aria-hidden="true"><use href="#i-send"/></svg>Reintentado</span>',
        }[estado]
        partes.append(f"""              <tr>
                <td data-label="Notificación">{notif}</td>
                <td data-label="Canal">{canal}</td>
                <td data-label="Fecha y hora">{fecha}</td>
                <td data-label="Estado">{chip}</td>
              </tr>""")
    return "\n".join(partes)


def construir() -> str:
    css = ORIGEN.read_text(encoding="utf8")
    css = css[css.find("<style>") + 7:css.find("</style>")]
    fuente = ORIGEN.read_text(encoding="utf8")
    i = fuente.find('<svg class="sprite"')
    j = fuente.find("</svg>", i) + 6
    sprite = fuente[i:j]

    cuerpo = f"""
  <!-- ==================== ÍNDICE DEL PROTOTIPO ==================== -->
  <section class="screen" id="inicio">
    <div class="doc">
      <header class="doc__header">
        <h1 class="doc__title">BienestarPro</h1>
        <p class="doc__intro">Prototipo de los flujos críticos del <strong>alcance vigente</strong> (nueve módulos), para la validación con usuarios en el piloto. Baja-media fidelidad, en un solo archivo: funciona sin conexión y sin instalación.</p>
      </header>
      <ul class="doc__notes">
        <li>Los nombres, documentos, fichas y mensajes son datos sintéticos de ejemplo.</li>
        <li>La franja gris del final de cada pantalla es navegación del prototipo; no es parte del producto.</li>
        <li>Los destinos del menú que no tienen pantalla en este prototipo no cambian de pantalla.</li>
        <li>En la implementación las acciones serán botones; en este prototipo toda interacción navega con enlaces.</li>
        <li>El prototipo de la Fase 3, sobre los flujos que quedaron fuera del alcance, se conserva en <code>docs/03-ux/prototipo/index.html</code> como evidencia de diseño ya validado; estos tres flujos son los del alcance vigente.</li>
      </ul>

      <section class="card flow-card" aria-labelledby="flujo-a">
        <h2 class="flow-card__title" id="flujo-a">Flujo A′ — Consultar el directorio de fichas</h2>
        <p class="flow-card__meta">Rol: Instructor · Caso de uso CU-08 · Historia HU-08 · Escritorio y móvil</p>
        <ul class="flow-links">
          <li><a href="#a1"><span class="flow-links__code">A1</span><span class="flow-links__name">Directorio de fichas</span><svg class="ic flow-links__chev" aria-hidden="true"><use href="#i-chev"/></svg></a></li>
          <li><a href="#a2"><span class="flow-links__code">A2</span><span class="flow-links__name">Filtros por jornada y programa</span><svg class="ic flow-links__chev" aria-hidden="true"><use href="#i-chev"/></svg></a></li>
          <li><a href="#a3"><span class="flow-links__code">A3</span><span class="flow-links__name">Sin fichas asignadas</span><svg class="ic flow-links__chev" aria-hidden="true"><use href="#i-chev"/></svg></a></li>
        </ul>
      </section>

      <section class="card flow-card" aria-labelledby="flujo-b">
        <h2 class="flow-card__title" id="flujo-b">Flujo B′ — Notificaciones: plantillas, preferencias y acuses</h2>
        <p class="flow-card__meta">Rol: Coordinación de Bienestar · Casos de uso CU-19, CU-20, CU-21 · Historias HU-21, HU-22, HU-24 · Escritorio</p>
        <ul class="flow-links">
          <li><a href="#b1"><span class="flow-links__code">B1</span><span class="flow-links__name">Plantillas de mensajes</span><svg class="ic flow-links__chev" aria-hidden="true"><use href="#i-chev"/></svg></a></li>
          <li><a href="#b2"><span class="flow-links__code">B2</span><span class="flow-links__name">Editor de plantilla con variables</span><svg class="ic flow-links__chev" aria-hidden="true"><use href="#i-chev"/></svg></a></li>
          <li><a href="#b3"><span class="flow-links__code">B3</span><span class="flow-links__name">Preferencias y horario silencioso</span><svg class="ic flow-links__chev" aria-hidden="true"><use href="#i-chev"/></svg></a></li>
          <li><a href="#b4"><span class="flow-links__code">B4</span><span class="flow-links__name">Acuses de entrega</span><svg class="ic flow-links__chev" aria-hidden="true"><use href="#i-chev"/></svg></a></li>
          <li><a href="#b5"><span class="flow-links__code">B5</span><span class="flow-links__name">Detalle de un envío fallido</span><svg class="ic flow-links__chev" aria-hidden="true"><use href="#i-chev"/></svg></a></li>
        </ul>
      </section>

      <section class="card flow-card" aria-labelledby="flujo-c">
        <h2 class="flow-card__title" id="flujo-c">Flujo C′ — IA Local: normativa y clasificación de mensajes</h2>
        <p class="flow-card__meta">Rol: Coordinación de Bienestar · Casos de uso CU-37, CU-38 · Historias HU-40, HU-41 · Escritorio</p>
        <ul class="flow-links">
          <li><a href="#c1"><span class="flow-links__code">C1</span><span class="flow-links__name">Consulta a la IA Local con citas</span><svg class="ic flow-links__chev" aria-hidden="true"><use href="#i-chev"/></svg></a></li>
          <li><a href="#c2"><span class="flow-links__code">C2</span><span class="flow-links__name">Clasificación por tema y tono</span><svg class="ic flow-links__chev" aria-hidden="true"><use href="#i-chev"/></svg></a></li>
          <li><a href="#c3"><span class="flow-links__code">C3</span><span class="flow-links__name">Revisión de una clasificación ambigua</span><svg class="ic flow-links__chev" aria-hidden="true"><use href="#i-chev"/></svg></a></li>
        </ul>
      </section>

      <p class="doc__sources">Design system: <a href="../02-design-system.md">docs/03-ux/02-design-system.md</a> (v0.2) · Casos de uso: <a href="../../01-requisitos/02-casos-de-uso.md">docs/01-requisitos/02-casos-de-uso.md</a> (CU-08, CU-19, CU-20, CU-21, CU-37, CU-38) · Generado por <code>docs/03-ux/prototipo-v2/generar.py</code></p>
    </div>
  </section>

  <!-- ==================== FLUJO A′ — INSTRUCTOR (CU-08) ==================== -->

  <!-- A1: Directorio de fichas -->
  <section class="screen" id="a1">
    <div class="container">
      <header class="topbar">
        <h1 class="page-head__title">Directorio de fichas</h1>
      </header>
      <div class="page-head">
        <div class="page-head__row">
          <p class="page-head__sub">Fichas de los grupos asignados a Instructor de Ejemplo 1</p>
          <a class="btn btn--secondary" href="#a2"><svg class="ic" aria-hidden="true"><use href="#i-sliders"/></svg>Filtrar</a>
        </div>
      </div>
      <div class="stats">
        <div class="stats-card"><span class="stat">6</span><span class="meta">Fichas asignadas</span></div>
        <div class="stats-card"><span class="stat">2</span><span class="meta">Jornadas</span></div>
        <div class="stats-card"><span class="stat">3</span><span class="meta">Programas</span></div>
      </div>
      <ul class="list">
{filas_directorio()}
      </ul>
      <footer class="proto">
        <p class="proto__label">Prototipo · Flujo A′ (Instructor) · Pantalla A1 de 3 · datos de ejemplo</p>
        <nav class="proto__nav" aria-label="Navegación del prototipo">
          <a class="proto__link" href="#inicio">Índice</a>
          <a class="proto__link" href="#a2">A2 · Filtros →</a>
        </nav>
      </footer>
    </div>
  </section>

  <!-- A2: Filtros por jornada y programa -->
  <section class="screen" id="a2">
    <div class="container">
      <header class="topbar">
        <a class="appbar__back" href="#a1" aria-label="Volver al directorio"><svg class="ic" aria-hidden="true"><use href="#i-back"/></svg></a>
        <h1 class="page-head__title">Filtrar fichas</h1>
      </header>
      <div class="phone__content">
        <div class="field">
          <label class="field__label" for="f-jornada">Jornada</label>
          <select class="field__input" id="f-jornada">
            <option>Todas las jornadas</option>
            <option selected>Mañana</option>
            <option>Tarde</option>
          </select>
        </div>
        <div class="field">
          <label class="field__label" for="f-programa">Programa</label>
          <select class="field__input" id="f-programa">
            <option>Todos los programas</option>
            <option selected>Tecnología en Gestión de Empresas</option>
            <option>Técnico en Electromecánica</option>
            <option>Técnico en Gestión de Servicios</option>
          </select>
        </div>
        <div class="field">
          <label class="field__label" for="f-buscar">Buscar por nombre o ficha</label>
          <input class="field__input" id="f-buscar" type="search" placeholder="Nombre o número de ficha" autocomplete="off">
          <p class="field__help">Solo se muestran las fichas de los grupos asignados a Instructor de Ejemplo 1.</p>
        </div>
        <div class="actions">
          <a class="btn btn--primary btn--block" href="#a1">Ver 3 fichas</a>
          <a class="btn btn--tertiary btn--block" href="#a1">Limpiar filtros</a>
        </div>
      </div>
      <footer class="proto">
        <p class="proto__label">Prototipo · Flujo A′ (Instructor) · Pantalla A2 de 3 · datos de ejemplo</p>
        <nav class="proto__nav" aria-label="Navegación del prototipo">
          <a class="proto__link" href="#a1">← A1 · Directorio</a>
          <a class="proto__link" href="#inicio">Índice</a>
          <a class="proto__link" href="#a3">A3 · Sin fichas →</a>
        </nav>
      </footer>
    </div>
  </section>

  <!-- A3: Sin fichas asignadas -->
  <section class="screen" id="a3">
    <div class="container">
      <header class="topbar">
        <h1 class="page-head__title">Directorio de fichas</h1>
      </header>
      <div class="doc">
        <div class="banner banner--neutral" role="status">
          <svg class="ic" aria-hidden="true"><use href="#i-info"/></svg>
          <div class="banner__body">
            <p class="banner__lead">No tienes fichas asignadas</p>
            <p class="banner__text">Cuando te asignen un grupo, sus fichas aparecerán aquí. Si crees que falta algo, comunícate con la coordinación del área de Bienestar al Aprendiz.</p>
          </div>
        </div>
        <div class="actions">
          <a class="btn btn--secondary" href="#a1">Volver al directorio</a>
        </div>
      </div>
      <footer class="proto">
        <p class="proto__label">Prototipo · Flujo A′ (Instructor) · Pantalla A3 de 3 · datos de ejemplo</p>
        <nav class="proto__nav" aria-label="Navegación del prototipo">
          <a class="proto__link" href="#a2">← A2 · Filtros</a>
          <a class="proto__link" href="#inicio">Índice</a>
        </nav>
      </footer>
    </div>
  </section>

  <!-- ==================== FLUJO B′ — COORDINACIÓN (CU-19, CU-20, CU-21) ==================== -->

  <!-- B1: Plantillas de mensajes -->
  <section class="screen" id="b1">
    <div class="container">
      <header class="topbar">
        <h1 class="page-head__title">Notificaciones</h1>
      </header>
      <div class="page-head">
        <div class="page-head__row">
          <p class="page-head__sub">Plantillas, preferencias y acuses de entrega</p>
          <a class="btn btn--primary" href="#b2"><svg class="ic" aria-hidden="true"><use href="#i-doc"/></svg>Nueva plantilla</a>
        </div>
      </div>
      <ul class="list">
{filas_plantillas()}
      </ul>
      <div class="actions">
        <a class="btn btn--secondary" href="#b3"><svg class="ic" aria-hidden="true"><use href="#i-sliders"/></svg>Preferencias de notificación</a>
        <a class="btn btn--tertiary" href="#b4"><svg class="ic" aria-hidden="true"><use href="#i-check"/></svg>Acuses de entrega</a>
      </div>
      <footer class="proto">
        <p class="proto__label">Prototipo · Flujo B′ (Coordinación) · Pantalla B1 de 5 · datos de ejemplo</p>
        <nav class="proto__nav" aria-label="Navegación del prototipo">
          <a class="proto__link" href="#inicio">Índice</a>
          <a class="proto__link" href="#b2">B2 · Editor →</a>
        </nav>
      </footer>
    </div>
  </section>

  <!-- B2: Editor de plantilla con variables -->
  <section class="screen" id="b2">
    <div class="container">
      <header class="topbar">
        <a class="appbar__back" href="#b1" aria-label="Volver a plantillas"><svg class="ic" aria-hidden="true"><use href="#i-back"/></svg></a>
        <h1 class="page-head__title">Editar plantilla</h1>
      </header>
      <div class="phone__content">
        <div class="field">
          <label class="field__label" for="t-nombre">Nombre de la plantilla</label>
          <input class="field__input" id="t-nombre" type="text" value="Convocatoria a reunión">
        </div>
        <div class="field">
          <label class="field__label" for="t-asunto">Asunto</label>
          <input class="field__input" id="t-asunto" type="text" value="Reunión de cierre de trimestre — {{jornada}}">
        </div>
        <div class="field">
          <label class="field__label" for="t-cuerpo">Mensaje</label>
          <textarea class="field__input" id="t-cuerpo" rows="6">Estimado aprendiz, nos reunimos el {{fecha}} a las {{hora}} para el cierre de trimestre. Su asistencia es importante.</textarea>
          <p class="field__help">Variables disponibles: <code>{{nombre}}</code>, <code>{{jornada}}</code>, <code>{{fecha}}</code>, <code>{{hora}}</code>, <code>{{ficha}}</code>.</p>
        </div>
        <div class="banner banner--error" role="alert">
          <svg class="ic" aria-hidden="true"><use href="#i-alert"/></svg>
          <div class="banner__body">
            <p class="banner__lead">No se puede publicar todavía</p>
            <p class="banner__text">La variable <code>{{reunion}}</code> no existe. Revise el mensaje o use una de las variables disponibles.</p>
          </div>
        </div>
        <div class="actions">
          <a class="btn btn--primary btn--block" href="#b1">Publicar como versión 4</a>
          <a class="btn btn--secondary btn--block" href="#b1">Guardar como borrador</a>
        </div>
        <p class="meta"><svg class="ic" aria-hidden="true"><use href="#i-info"/></svg>Al publicar se crea una versión nueva; los envíos ya realizados no cambian.</p>
      </div>
      <footer class="proto">
        <p class="proto__label">Prototipo · Flujo B′ (Coordinación) · Pantalla B2 de 5 · datos de ejemplo</p>
        <nav class="proto__nav" aria-label="Navegación del prototipo">
          <a class="proto__link" href="#b1">← B1 · Plantillas</a>
          <a class="proto__link" href="#inicio">Índice</a>
        </nav>
      </footer>
    </div>
  </section>

  <!-- B3: Preferencias y horario silencioso -->
  <section class="screen" id="b3">
    <div class="container">
      <header class="topbar">
        <a class="appbar__back" href="#b1" aria-label="Volver a notificaciones"><svg class="ic" aria-hidden="true"><use href="#i-back"/></svg></a>
        <h1 class="page-head__title">Preferencias de notificación</h1>
      </header>
      <div class="phone__content">
        <div class="banner banner--info" role="status">
          <svg class="ic" aria-hidden="true"><use href="#i-bell"/></svg>
          <div class="banner__body">
            <p class="banner__lead">Canales por los que recibes avisos</p>
            <p class="banner__text">Los avisos críticos se envían siempre, aunque los desactives.</p>
          </div>
        </div>
        <ul class="list">
          <li class="list-row">
            <span class="list-row__name">Correo electrónico</span>
            <span class="list-row__meta">coordinacion@ejemplo.edu</span>
            <span class="chip chip--success"><svg class="ic" aria-hidden="true"><use href="#i-check"/></svg>Activo</span>
          </li>
          <li class="list-row">
            <span class="list-row__name">WhatsApp</span>
            <span class="list-row__meta">+57 300 000 0000</span>
            <span class="chip chip--success"><svg class="ic" aria-hidden="true"><use href="#i-check"/></svg>Activo</span>
          </li>
          <li class="list-row">
            <span class="list-row__name">Notificación en la plataforma</span>
            <span class="list-row__meta">Push</span>
            <span class="chip chip--neutral"><svg class="ic" aria-hidden="true"><use href="#i-x"/></svg>Desactivado</span>
          </li>
        </ul>
        <div class="field">
          <label class="field__label" for="p-silencioso">Horario silencioso</label>
          <select class="field__input" id="p-silencioso">
            <option selected>Sin horario silencioso</option>
            <option>20:00 a 6:00</option>
            <option>22:00 a 5:00</option>
          </select>
          <p class="field__help">En el horario silencioso no se envían avisos no críticos. Los críticos sí llegan.</p>
        </div>
        <div class="banner banner--warning" role="alert">
          <svg class="ic" aria-hidden="true"><use href="#i-alert"/></svg>
          <div class="banner__body">
            <p class="banner__lead">No recibirá avisos no críticos</p>
            <p class="banner__text">Con los canales desactivados solo recibirá avisos críticos, como el bloqueo de una ficha o una alerta de seguridad.</p>
          </div>
        </div>
        <div class="actions">
          <a class="btn btn--primary btn--block" href="#b1">Guardar preferencias</a>
        </div>
      </div>
      <footer class="proto">
        <p class="proto__label">Prototipo · Flujo B′ (Coordinación) · Pantalla B3 de 5 · datos de ejemplo</p>
        <nav class="proto__nav" aria-label="Navegación del prototipo">
          <a class="proto__link" href="#b1">← B1 · Notificaciones</a>
          <a class="proto__link" href="#inicio">Índice</a>
        </nav>
      </footer>
    </div>
  </section>

  <!-- B4: Acuses de entrega -->
  <section class="screen" id="b4">
    <div class="container">
      <header class="topbar">
        <a class="appbar__back" href="#b1" aria-label="Volver a notificaciones"><svg class="ic" aria-hidden="true"><use href="#i-back"/></svg></a>
        <h1 class="page-head__title">Acuses de entrega</h1>
      </header>
      <div class="page-head">
        <div class="page-head__row">
          <p class="page-head__sub">6 envíos del 12 de octubre de 2026</p>
          <a class="btn btn--secondary" href="#b1"><svg class="ic" aria-hidden="true"><use href="#i-sliders"/></svg>Filtrar</a>
        </div>
      </div>
      <div class="table-wrap">
        <table class="tabla">
          <caption class="sr-only">Estado de entrega de las notificaciones enviadas el 12 de octubre de 2026</caption>
          <thead>
            <tr>
              <th scope="col">Notificación</th>
              <th scope="col">Canal</th>
              <th scope="col">Fecha y hora</th>
              <th scope="col">Estado</th>
            </tr>
          </thead>
          <tbody>
{filas_acuses()}
          </tbody>
        </table>
      </div>
      <p class="table-note">En pantallas estrechas la tabla se convierte en tarjetas, una por envío (WCAG 1.4.10).</p>
      <footer class="proto">
        <p class="proto__label">Prototipo · Flujo B′ (Coordinación) · Pantalla B4 de 5 · datos de ejemplo</p>
        <nav class="proto__nav" aria-label="Navegación del prototipo">
          <a class="proto__link" href="#b1">← B1 · Notificaciones</a>
          <a class="proto__link" href="#inicio">Índice</a>
          <a class="proto__link" href="#b5">B5 · Envío fallido →</a>
        </nav>
      </footer>
    </div>
  </section>

  <!-- B5: Detalle de un envío fallido -->
  <section class="screen" id="b5">
    <div class="container">
      <header class="topbar">
        <a class="appbar__back" href="#b4" aria-label="Volver a los acuses"><svg class="ic" aria-hidden="true"><use href="#i-back"/></svg></a>
        <h1 class="page-head__title">Detalle del envío</h1>
      </header>
      <div class="phone__content">
        <div class="event-head">
          <span class="chip chip--error"><svg class="ic" aria-hidden="true"><use href="#i-alert"/></svg>Fallido</span>
          <h2 class="event-head__title">Aviso de jornada</h2>
        </div>
        <dl class="details">
          <div class="details__row">
            <dt><svg class="ic" aria-hidden="true"><use href="#i-send"/></svg>Canal</dt>
            <dd>Correo electrónico</dd>
          </div>
          <div class="details__row">
            <dt><svg class="ic" aria-hidden="true"><use href="#i-cal"/></svg>Enviado</dt>
            <dd>12 de octubre de 2026, 10:02</dd>
          </div>
          <div class="details__row">
            <dt><svg class="ic" aria-hidden="true"><use href="#i-alert"/></svg>Motivo del fallo</dt>
            <dd>La dirección de correo no existe (error 550 del servidor de correo).</dd>
          </div>
          <div class="details__row">
            <dt><svg class="ic" aria-hidden="true"><use href="#i-list"/></svg>Destinatarios</dt>
            <dd>18 fichas de la jornada Tarde</dd>
          </div>
        </dl>
        <div class="banner banner--info" role="status">
          <svg class="ic" aria-hidden="true"><use href="#i-info"/></svg>
          <div class="banner__body">
            <p class="banner__lead">Canal alternativo sugerido</p>
            <p class="banner__text">16 de esos 18 aprendices tienen WhatsApp verificado. Puede reenviar por ese canal.</p>
          </div>
        </div>
        <div class="actions">
          <a class="btn btn--primary btn--block" href="#b4">Reenviar por WhatsApp</a>
          <a class="btn btn--secondary btn--block" href="#b4">Ver los 18 destinatarios</a>
        </div>
      </div>
      <footer class="proto">
        <p class="proto__label">Prototipo · Flujo B′ (Coordinación) · Pantalla B5 de 5 · datos de ejemplo</p>
        <nav class="proto__nav" aria-label="Navegación del prototipo">
          <a class="proto__link" href="#b4">← B4 · Acuses</a>
          <a class="proto__link" href="#inicio">Índice</a>
        </nav>
      </footer>
    </div>
  </section>

  <!-- ==================== FLUJO C′ — IA LOCAL (CU-37, CU-38) ==================== -->

  <!-- C1: Consulta a la IA Local con citas -->
  <section class="screen" id="c1">
    <div class="container">
      <header class="topbar">
        <h1 class="page-head__title">IA Local — Consulta</h1>
      </header>
      <div class="page-head">
        <div class="page-head__row">
          <p class="page-head__sub">Normativa y manuales del área, indexados en este equipo</p>
          <span class="chip chip--success"><svg class="ic" aria-hidden="true"><use href="#i-check"/></svg>Ejecución local</span>
        </div>
      </div>
      <div class="phone__content">
        <div class="field">
          <label class="field__label" for="q-pregunta">Escriba su pregunta</label>
          <textarea class="field__input" id="q-pregunta" rows="3">¿Cuál es el procedimiento para reportar la ausencia de un aprendiz?</textarea>
        </div>
        <div class="actions">
          <a class="btn btn--primary btn--block" href="#c1">Consultar</a>
        </div>
        <article class="card result-card" aria-labelledby="c1-resp">
          <h2 class="result-card__name" id="c1-resp">La ausencia se reporta a la coordinación del área el mismo día, con el motivo y la evidencia.</h2>
          <p class="result-card__meta">Respuesta de la IA Local · 3 documentos consultados</p>
          <ul class="citas">
            <li><strong>Manual de procedimiento del área</strong>, sección 3.2 «Reportes de inasistencia» — «La inasistencia se informa por el canal institucional el mismo día en que se detecta.»</li>
            <li><strong>Reglamento del Aprendiz</strong> (Acuerdo 9 de 2024), artículo 14 — «Las justificaciones se presentan dentro de los cinco (5) días hábiles siguientes.»</li>
            <li><strong>Manual de Convivencia del centro</strong>, capítulo 2 — «El reporte debe incluir la ficha, la jornada y el motivo.»</li>
          </ul>
        </article>
        <div class="banner banner--neutral" role="status">
          <svg class="ic" aria-hidden="true"><use href="#i-info"/></svg>
          <div class="banner__body">
            <p class="banner__text">Ni la pregunta ni la respuesta salen de este equipo: la IA Local se ejecuta en la infraestructura del área.</p>
          </div>
        </div>
      </div>
      <footer class="proto">
        <p class="proto__label">Prototipo · Flujo C′ (Coordinación) · Pantalla C1 de 3 · datos de ejemplo</p>
        <nav class="proto__nav" aria-label="Navegación del prototipo">
          <a class="proto__link" href="#inicio">Índice</a>
          <a class="proto__link" href="#c2">C2 · Clasificación →</a>
        </nav>
      </footer>
    </div>
  </section>

  <!-- C2: Clasificación por tema y tono -->
  <section class="screen" id="c2">
    <div class="container">
      <header class="topbar">
        <a class="appbar__back" href="#c1" aria-label="Volver a la consulta"><svg class="ic" aria-hidden="true"><use href="#i-back"/></svg></a>
        <h1 class="page-head__title">Clasificación de mensajes</h1>
      </header>
      <div class="phone__content">
        <article class="card event-card" aria-labelledby="c2-msg">
          <div class="event-card__head">
            <h3 class="event-card__title" id="c2-msg">Mensaje recibido</h3>
            <span class="chip chip--info"><svg class="ic" aria-hidden="true"><use href="#i-news"/></svg>Sin clasificar</span>
          </div>
          <p class="event-card__status">«Buenos días. Queda lista la limpieza del salón de computadores. Hace días reporté el equipo que llegó plegado y sigue ahí en la sala. Alguien debería recogerlo.»</p>
        </article>
        <div class="field">
          <label class="field__label" for="cl-tema">Tema</label>
          <select class="field__input" id="cl-tema">
            <option selected>Operación del área</option>
            <option>Convocatorias y reuniones</option>
            <option>Bienestar y beneficios</option>
            <option>Reclamos y seguimiento</option>
          </select>
        </div>
        <div class="field">
          <label class="field__label" for="cl-tono">Tono</label>
          <select class="field__input" id="cl-tono">
            <option selected>Informativo</option>
            <option>Solicitud</option>
            <option>Reclamo</option>
            <option>Agradecimiento</option>
          </select>
        </div>
        <div class="banner banner--warning" role="alert">
          <svg class="ic" aria-hidden="true"><use href="#i-alert"/></svg>
          <div class="banner__body">
            <p class="banner__lead">Clasificación ambigua</p>
            <p class="banner__text">La confianza del modelo es baja (0,42). Queda pendiente de revisión humana; no se asigna por defecto.</p>
          </div>
        </div>
        <div class="actions">
          <a class="btn btn--primary btn--block" href="#c3">Revisar y confirmar</a>
        </div>
      </div>
      <footer class="proto">
        <p class="proto__label">Prototipo · Flujo C′ (Coordinación) · Pantalla C2 de 3 · datos de ejemplo</p>
        <nav class="proto__nav" aria-label="Navegación del prototipo">
          <a class="proto__link" href="#c1">← C1 · Consulta</a>
          <a class="proto__link" href="#inicio">Índice</a>
        </nav>
      </footer>
    </div>
  </section>

  <!-- C3: Revisión de una clasificación ambigua -->
  <section class="screen" id="c3">
    <div class="container">
      <header class="topbar">
        <a class="appbar__back" href="#c2" aria-label="Volver a la clasificación"><svg class="ic" aria-hidden="true"><use href="#i-back"/></svg></a>
        <h1 class="page-head__title">Revisión de la clasificación</h1>
      </header>
      <div class="phone__content">
        <div class="banner banner--info" role="status">
          <svg class="ic" aria-hidden="true"><use href="#i-info"/></svg>
          <div class="banner__body">
            <p class="banner__lead">Propuesta del modelo</p>
            <p class="banner__text">Tema «Operación del área» · Tono «Informativo» · Confianza 0,42.</p>
          </div>
        </div>
        <div class="field">
          <label class="field__label" for="r-tema">Tema confirmado</label>
          <select class="field__input" id="r-tema">
            <option>Operación del área</option>
            <option selected>Reclamos y seguimiento</option>
            <option>Convocatorias y reuniones</option>
          </select>
        </div>
        <div class="field">
          <label class="field__label" for="r-tono">Tono confirmado</label>
          <select class="field__input" id="r-tono">
            <option selected>Reclamo</option>
            <option>Informativo</option>
            <option>Solicitud</option>
          </select>
        </div>
        <div class="field">
          <label class="field__label" for="r-nota">Nota de la corrección (opcional)</label>
          <textarea class="field__input" id="r-nota" rows="2">El mensaje reporta un AIA Fold plegado, no un problema de limpieza. Se clasifica como reclamo.</textarea>
        </div>
        <div class="actions">
          <a class="btn btn--primary btn--block" href="#c2">Guardar la corrección</a>
        </div>
        <p class="meta"><svg class="ic" aria-hidden="true"><use href="#i-info"/></svg>La corrección queda registrada para poder auditarla.</p>
      </div>
      <footer class="proto">
        <p class="proto__label">Prototipo · Flujo C′ (Coordinación) · Pantalla C3 de 3 · datos de ejemplo</p>
        <nav class="proto__nav" aria-label="Navegación del prototipo">
          <a class="proto__link" href="#c2">← C2 · Clasificación</a>
          <a class="proto__link" href="#inicio">Índice</a>
        </nav>
      </footer>
    </div>
  </section>
"""

    # Las citas de la IA Local son una lista de referencias: se alinean a la izquierda,
    # no centradas como el pie de fuentes del design system.
    css_extra = """
/* ---- citas de la IA Local (complemento del design system) ---- */
.citas { text-align: left; margin: var(--space-4) 0 0; padding: 0; list-style: none; }
.citas li { border-left: 3px solid var(--color-success); padding: var(--space-2) 0 var(--space-2) var(--space-3);
  margin-bottom: var(--space-2); font: var(--text-small); color: var(--color-text-secondary); }
.citas strong { color: var(--color-text-primary); }
"""

    html = f"""<!DOCTYPE html>
<!-- BienestarPro — Prototipo de los flujos críticos del alcance vigente (A′, B′, C′).
     Tokens: docs/03-ux/02-design-system.md v0.2. Casos de uso: CU-08, CU-19, CU-20,
     CU-21, CU-37, CU-38. Datos sintéticos de ejemplo. Archivo autocontenido: sin CDN,
     sin fuentes externas. Generado por docs/03-ux/prototipo-v2/generar.py. -->
<html lang="es-CO">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="Prototipo estático de baja-media fidelidad de los tres flujos críticos del alcance vigente de BienestarPro: directorio de fichas (Instructor), notificaciones (Coordinación) e IA Local (Coordinación).">
<meta name="color-scheme" content="light">
<title>BienestarPro — Prototipo de los flujos del alcance vigente</title>
<style>
{css}{css_extra}</style>
</head>
<body>
{sprite}
{cuerpo}
</body>
</html>
"""
    DESTINO.parent.mkdir(parents=True, exist_ok=True)
    DESTINO.write_text(html, encoding="utf8")
    return DESTINO


if __name__ == "__main__":
    ruta = construir()
    print(f"✓ {ruta.relative_to(ROOT)} generado ({ruta.stat().st_size // 1024} KB)")
