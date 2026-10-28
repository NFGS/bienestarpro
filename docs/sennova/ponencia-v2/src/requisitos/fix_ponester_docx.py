#!/usr/bin/env python3
"""Actualiza el texto del póster y del proyecto .docx al alcance vigente (v2).

Conserva el formato: se sustituye el texto DENTRO de los runs existentes, sin tocar sus
propiedades (tamaño, color, fuente). Cuando un párrafo necesita más texto del que cabía,
se reparte entre los runs contiguos que lo componían.
"""
from __future__ import annotations

import re
import shutil
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[5]
POSTER = ROOT / "Póster - Encuentro de Investigación 2026 | BienestarPro.pptx"
DOCX = ROOT / "Proyecto de Investigación | BienestarPro.docx"
WORK = Path("/tmp/opencode/docfix")

# ─────────────────────────────────────────────────────── póster: reemplazos por run
# (índice de run, texto nuevo). Los runs no listados se conservan intactos.
POSTER_RUNS: dict[int, str] = {
    1: "El área de Bienestar al Aprendiz opera con planillas manuales y mensajería informal: "
       "reprocesos en la documentación, avisos que no llegan y registros dispersos sin trazabilidad. "
       "Pregunta: ¿De qué manera una PWA multicanal con aplicación de IA Local puede mejorar la "
       "gestión operativa y la comunicación del área frente al proceso manual actual?",
    3: "Desarrollar una plataforma web progresiva (",
    5: ") que centralice la gestión del área de Bienestar al Aprendiz del Centro de Comercio y Turismo, "
       "incorporando una aplicación de IA Local que permita la consulta y el conocimiento institucional, "
       "con potencial de replicación multi-centro.",
    7: "Documentadas las fases de discovery, requisitos y arquitectura (14 ADR redactados).",
    8: "Implementados y verificados 8 módulos de gestión del piloto: administración con TOTP, directorio "
       "multi-tenant, notificaciones con acuses, contactos de emergencia, noticias, encuestas y reuniones con RSVP; "
       "en desarrollo el módulo de informes y la aplicación de IA Local.",
    9: "La plataforma sigue en desarrollo; el piloto de 1–2 fichas aún no ha comenzado.",
    10: "Pendiente: informes, aplicación de IA Local, línea base y piloto.",
    12: "Servicio Nacional de Aprendizaje — Centro de Comercio y Turismo (Armenia, Quindío) — Tecnólogo en "
        "Análisis y Desarrollo de Software (ADSO) — Semillero de investigación E-QUID",
    14: "Investigación aplicada, método inductivo y enfoque mixto (variables cuantitativas y cualitativas). "
        "DSR en 6 fases: problema (AS-IS y línea base), objetivos (requisitos trazables), diseño y desarrollo, "
        "demostración (piloto con 1–2 fichas), evaluación (SUS y pre/post) y comunicación.",
    17: "Charland, A. y Leroux, B. (2011). Mobile application development: Web vs. native. Communications of the ACM, 54(5), ",
    22: "• Levantar y caracterizar el proceso actual (",
    23: "AS-IS",
    24: ") con entrevistas, observación y una línea base de indicadores antes del piloto.",
    25: "• Diseñar y desarrollar la arquitectura multi-tenant, la experiencia de usuario para baja "
        "alfabetización digital y los módulos de gestión, notificaciones, contactos, noticias, encuestas, "
        "reuniones e informes, documentado con decisiones de arquitectura.",
    26: "• Integrar una aplicación de IA Local basada en ",
    27: "RAG, con datos que no salen del equipo",
    28: ").",
    29: "• Validar con el área: pruebas de usabilidad (",
    30: "SUS",
    31: ") y comparación pre/post de indicadores.",
    32: "• Aplicar la solución en el piloto (",
    33: "1–2 fichas con la información representativa entregada por el área",
    34: ").",
    35: "• Documentar los productos comprometidos con sus medios de verificación.",
    37: "Bienestar al aprendiz; PWA; notificaciones multicanal; IA local; RAG; multi-tenant; usabilidad; "
        "Design Science Research.",
    39: "Técnica: arquitectura modular multi-tenant (RLS), hub multicanal con patrón outbox, aplicación de IA Local "
        "en la infraestructura del área y componentes de código abierto.",
    40: "Social: menos filas y desinformación, mejor experiencia para aprendices e instructores.",
    41: "Económica: menor sobreproducción y costo directo de operación mínimo.",
    42: "Institucional: alineada con la transformación digital del SENA (",
    44: ") y la apropiación social del conocimiento del Semillero E-QUID.",
    46: "Design Science Research para artefactos tecnológicos evaluados (Hevner et al., 2004; Peffers et al., 2007); "
        "PWA para conecta; IA local con RAG sobre documentos propios (Lewis et al., 2020).",
    50: "Económico y ambiental: menos reprocesos y papel.",
    51: "Académico y tecnológico: DSR aplicado con trazabilidad documental y arquitectura diseñada para escalar.",
}
# 48 y 49: los impactos se alinean con la presentación
POSTER_RUNS[48] = ("Institucional: gestión centralizada con trazabilidad e indicadores para decidir; "
                   "replicable a otros centros.")
POSTER_RUNS[49] = ("Social: información oportuna, canales claros, interfaces para baja alfabetización digital y "
                   "formación en alfabetización digital para el equipo del área y los aprendices.")
# 40: la palabra «filas» está prohibida
POSTER_RUNS[40] = ("Social: menos desinformación y esperas, mejor experiencia para aprendices e instructores.")
POSTER_RUNS[41] = "Económica: menor sobreproducción y costo directo de operación mínimo."

# ─────────────────────────────────────────────────────── .docx: reemplazos por párrafo
DOCX_REPL: dict[int, str] = {
    0: "BienestarPro: plataforma de gestión integral del bienestar al aprendiz con notificaciones multicanal "
       "y aplicación de IA Local — caso Centro de Comercio y Turismo (SENA, Armenia)",
    2: "[1] Servicio Nacional de Aprendizaje — Centro de Comercio y Turismo (Armenia, Quindío) — Tecnólogo en "
       "Análisis y Desarrollo de Software (ADSO) — Semillero de investigación E-QUID — correo: ",
    4: "El área de Bienestar al Aprendiz del Centro de Comercio y Turismo (SENA, Armenia) administra beneficios y "
       "servicios para una población numerosa de aprendices con un equipo reducido de funcionarios que cumplen "
       "múltiples funciones simultáneas: comunicación con las fichas, noticias y campañas, encuestas, reuniones y "
       "directorio de contactos de emergencia.",
    5: "La operación actual se sostiene con herramientas manuales (planillas en Excel, cuadernos físicos) y "
       "comunicación informal (mensajes individuales de WhatsApp), sin un sistema centralizado que garantice "
       "trazabilidad, consistencia y oportunidad de la información. Esta dispersión genera reprocesos, avisos "
       "tardíos y pérdida de registros.",
    6: "En este contexto, el proyecto BienestarPro propone una plataforma web progresiva (PWA; Charland y Leroux, "
       "2011), multicanal y multi-centro que centraliza la gestión operativa y la comunicación del área, e "
       "incorpora una aplicación de IA Local que permite consultar el conocimiento institucional con citas, "
       "sin que los datos salgan de la infraestructura del área.",
    8: "La gestión operativa del área de Bienestar al Aprendiz presenta cuellos de botella documentados en el "
       "levantamiento inicial: la información queda dispersa entre planillas, documentos y mensajería informal; los "
       "avisos llegan tarde o no llegan, lo que genera consultas repetitivas; los registros se dependizan a mano y "
       "se reprocesan; y el conocimiento del área depende de la memoria de una sola persona.",
    9: "A esta situación se suma la baja alfabetización digital de parte de la población usuaria, que exige interfaces "
       "simples, operables en equipos básicos y con conectividad intermitente.",
    10: "En este contexto surge la siguiente pregunta de investigación: ¿De qué manera una plataforma web progresiva "
        "(PWA), multicanal y con aplicación de IA Local, puede mejorar la gestión operativa y la comunicación del "
        "área de Bienestar al Aprendiz del Centro de Comercio y Turismo del SENA, en comparación con el proceso "
        "manual anterior?",
    12: "Técnicamente, el proyecto adopta una arquitectura modular multi-tenant con aislamiento de datos por centro "
        "(Row-Level Security en PostgreSQL), un hub de notificaciones multicanal con patrón outbox, una aplicación de "
        "IA Local que se ejecuta en la infraestructura del área, y automatización 100 % en código. Esto garantiza "
        "replicabilidad y control total del software con tecnologías de código abierto.",
    13: "Socialmente reduce la desinformación y las esperas, mejorando la experiencia de aprendices, instructores y "
        "funcionarios, con formación en alfabetización digital para el equipo del área y los aprendices; "
        "económicamente opera con costo directo mínimo (componentes de código abierto y capas gratuitas durante el "
        "piloto) y sin cobro por consulta en la IA Local; e institucionalmente se alinea con la transformación "
        "digital del SENA y con la apropiación social del conocimiento del Semillero E-QUID.",
    14: "Desde lo investigativo, aplica Design Science Research (DSR) para generar un artefacto tecnológico evaluado "
        "con evidencia empírica (métricas pre/post y SUS), aportando conocimiento aplicable a procesos "
        "institucionales similares en múltiples centros de formación.",
    17: "Desarrollar una plataforma web progresiva (PWA) que centralice la gestión del área de Bienestar al Aprendiz "
        "del Centro de Comercio y Turismo, incorporando una aplicación de IA Local que permita la consulta y "
        "conocimiento institucional, con potencial de replicación multi-centro.",
    19: "Levantar y caracterizar el proceso actual (AS-IS) con entrevistas, observación y una línea base de "
        "indicadores, antes del piloto.",
    20: "Diseñar y desarrollar la arquitectura multi-tenant, la experiencia de usuario para baja alfabetización "
        "digital y los módulos de gestión, notificaciones, contactos, noticias, encuestas, reuniones e informes, "
        "documentado con decisiones de arquitectura (ADR).",
    21: "Implementar los módulos del piloto (administración, fichas, notificaciones, contactos de emergencia, "
        "noticias, encuestas, reuniones e informes) con pruebas automatizadas cuando apliquen.",
    22: "Integrar una aplicación de IA Local basada en RAG (Lewis et al., 2020), con datos que no salen del equipo.",
    23: "Validar con el área: pruebas de usabilidad SUS (Brooke, 1996) y comparación pre/post de indicadores.",
    24: "Aplicar la solución en el piloto de 1–2 fichas con la información representativa entregada por el área.",
    25: "Documentar los productos comprometidos con sus medios de verificación.",
    28: "El presente proyecto es una investigación aplicada, pues su propósito principal es generar una solución "
        "tecnológica (artefacto) que centralice la gestión operativa y la comunicación del área de Bienestar al "
        "Aprendiz, e incorpore una aplicación de IA Local que permita consultar el conocimiento institucional con "
        "citas. Su construcción y evaluación se rigen por el ciclo de Design Science Research (Hevner et al., 2004; "
        "Peffers et al., 2007), y su alcance se delimita al Centro de Comercio y Turismo del SENA, en Armenia.",
    30: "El enfoque es mixto: el componente cualitativo comprende las experiencias, percepciones y necesidades de "
        "aprendices, instructores y funcionarios; el cuantitativo mide tiempos, reprocesos, consultas repetitivas y "
        "satisfacción con la escala SUS (Brooke, 1996) antes y después del piloto.",
    32: "El método es inductivo: se parte de la observación y de las interviews con el área para construir los "
        "requisitos, que después se consolidan en casos de uso e historias de usuario trazables. El diseño de la "
        "investigación sigue las seis fases de Peffers et al. (2007), y las técnicas e instrumentos de recolección "
        "son los que define la Especificación de Requisitos de Software (ERS v0.2).",
    34: "La población de estudio está conformada por los actores del Centro de Comercio y Turismo (SENA, Armenia): "
        "aprendices activos, instructores, funcionarios del área de Bienestar al Aprendiz y voceros. La muestra es la "
        "información representativa entregada por el área de 1–2 fichas para hacer el piloto, con un tamaño no "
        "probabilístico; por ello los resultados se reportan de forma descriptiva, sin inferencia estadística.",
    38: "Observación directa: ficha de observación durante la operación habitual del área y la atención al aprendiz.",
    40: "Métricas operativas: tiempos, reprocesos, consultas repetitivas y satisfacción (formato de línea base).",
    46: "Formato de captura de métricas operativas (C1–C4, P1–P3, S1–S2).",
    51: "A la fecha, el proyecto documentó la Fase 0 (AS-IS, instrumentos de línea base listos y consentimientos "
        "informados), los requisitos del piloto (ERS, casos de uso e historias de usuario con matrices de trazabilidad "
        "entre requisito, caso de uso, historia y prueba) y la arquitectura de referencia, con sus decisiones de "
        "arquitectura documentadas. El alcance vigente son nueve módulos: 34 requisitos funcionales, 30 casos de "
        "uso, 31 historias de usuario, 12 requisitos no funcionales y 14 decisiones de arquitectura (ADR).",
    52: "En la construcción se implementaron y verificaron los módulos de gestión del piloto: Administración "
        "(identidad con Argon2id, RBAC, auditoría y doble factor TOTP obligatorio para roles administrativos), "
        "directorio multi-tenant, notificaciones multicanal con acuses, contactos de emergencia con acceso restringido "
        "y lecturas auditadas, noticias y campañas segmentadas, encuestas anónimas con resultados agregados y "
        "reuniones con convocatoria, confirmación, recordatorios y acta. La aplicación de IA Local se encuentra en "
        "desarrollo, con su sidecar en Python y la base documental local del área como insumo.",
    53: "La calidad se sostiene con las suites automatizadas de integración (API contra PostgreSQL y Redis reales) y de "
        "interfaz web, ejecutadas en integración continua, y con la trazabilidad documental entre requisito, caso de "
        "uso, historia de usuario y prueba.",
    54: "El trabajo restante corresponde al módulo de informes, a la finalización de la aplicación de IA Local, a la "
        "captura de la línea base con el área y al piloto de 1–2 fichas, donde se medirán los indicadores pre/post "
        "(reprocesos, tiempos, consultas repetitivas y satisfacción) y la escala SUS.",
    57: "El proyecto opera con costo directo mínimo (componentes de código abierto y capas gratuitas durante el "
        "piloto), con potencial de ahorro al replicarse, y sin cobro por consulta en la IA Local, que se ejecuta sobre "
        "el equipo del área.",
    59: "Mejora la transparencia de la gestión, reduce la desinformación y mejora la experiencia de aprendices e "
        "instructores, con interfaces diseñadas para usuarios de baja alfabetización digital y formación en "
        "alfabetización digital para el equipo del área y los aprendices, con valor agregado a la comunidad SENA.",
    61: "La digitalización de planillas, avisos y carteleras reduce el uso de papel y materiales físicos en la operación "
        "del área.",
    63: "Arquitectura modular multi-tenant documentada con decisiones de arquitectura, diseñada para escalar a otros "
        "contextos institucionales; el semillerista apropia prácticas de ingeniería de calidad (pruebas automatizadas, "
        "trazabilidad y revisiones de código) y de ciencia de diseño, con aplicación de IA Local en la propia "
        "infrastructura del área.",
    70: "Servicio Nacional de Aprendizaje (SENA). (2023–2026). Plan Estratégico de Tecnologías de la Información y las "
        "Comunicaciones (PETIC) 2023–2026.",
    72: "Bienestar al aprendiz; PWA; notificaciones multicanal; IA local; RAG; multi-tenant; usabilidad; Design "
        "Science Research.",
}
# Párrafos que se eliminan por completo (índices sobre el documento original, antes de
# cualquier sustitución). El 21 es el objetivo «Implementar los módulos del piloto», que la
# unificación de objetivos (2 y 3 del protocolo) convirtió en parte del objetivo 2; el
# proyecto de investigación debe quedar con los mismos cinco objetivos que el protocolo de
# investigación, la ficha de registro y el póster.
DOCX_DEL: set[int] = {21}

# renumerar la fila del cronograma (96) puede no coincidir con el índice real: se ajusta tras inspeccionar


def fix_poster():
    WORK.mkdir(parents=True, exist_ok=True)
    src = WORK / "poster.pptx"
    shutil.copyfile(POSTER, src)
    with zipfile.ZipFile(src) as z:
        items = {i.filename: z.read(i.filename) for i in z.infolist()}
    x = items["ppt/slides/slide1.xml"].decode("utf8")
    runs = list(re.finditer(r"<a:r>(?:(?!</a:r>).)*?</a:r>", x, re.S))
    out = []
    cursor = 0
    for i, m in enumerate(runs):
        out.append(x[cursor:m.start()])
        r = m.group(0)
        if i in POSTER_RUNS:
            texto = POSTER_RUNS[i]
            rt = re.search(r"<a:t>(.*?)</a:t>", r, re.S)
            if rt is None:
                raise SystemExit(f"run {i} sin a:t")
            r = r[: rt.start(1)] + texto + r[rt.end(1):]
        out.append(r)
        cursor = m.end()
    out.append(x[cursor:])
    items["ppt/slides/slide1.xml"] = "".join(out).encode("utf8")
    with zipfile.ZipFile(POSTER, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in items.items():
            z.writestr(name, data)
    print(f"póster: {len(POSTER_RUNS)} runs actualizados")


def fix_docx():
    WORK.mkdir(parents=True, exist_ok=True)
    src = WORK / "proyecto.docx"
    shutil.copyfile(DOCX, src)
    with zipfile.ZipFile(src) as z:
        items = {i.filename: z.read(i.filename) for i in z.infolist()}
    x = items["word/document.xml"].decode("utf8")
    paras = list(re.finditer(r"<w:p[ >].*?</w:p>", x, re.S))
    # Guarda de idempotencia: si el objetivo eliminado ya no está, la corrección ya se
    # aplicó y volver a ejecutarla desplazaría los índices de los demás párrafos.
    texto_documento = " ".join(
        "".join(re.findall(r"<w:t[^>]*>([^<]*)</w:t>", m.group(0))) for m in paras
    )
    if "Implementar los módulos del piloto" not in texto_documento:
        print(".docx: la lista de objetivos ya está corregida; no se vuelve a aplicar")
        return

    out, cursor, n = [], 0, 0
    for m in paras:
        texto_crudo = x[cursor:m.start()]
        p = m.group(0)
        texto = "".join(re.findall(r"<w:t[^>]*>([^<]*)</w:t>", p))
        if n in DOCX_DEL:
            # se omite el párrafo (con su sangría y su estilo)
            cursor = m.end()
            n += 1
            continue
        out.append(texto_crudo)
        if n in DOCX_REPL and texto.strip():
            nuevo = DOCX_REPL[n]
            # conserva el formato del primer run con texto; sustituye el contenido
            runs = list(re.finditer(r"<w:r[ >].*?</w:r>", p, re.S))
            if not runs:
                raise SystemExit(f"párrafo {n} sin runs")
            r0 = runs[0].group(0)
            t0 = re.search(r"<w:t([^>]*)>(.*?)</w:t>", r0, re.S)
            if t0 is None:
                raise SystemExit(f"párrafo {n}: primer run sin w:t")
            esc = (nuevo.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))
            nuevo_run = r0[: t0.start(2)] + esc + r0[t0.end(2):]
            # se quitan los runs siguientes (el texto va en el primero, con su formato)
            fin = runs[-1].end()
            p = p[: runs[0].start()] + nuevo_run + p[fin:]
        out.append(p)
        cursor = m.end()
        n += 1
    out.append(x[cursor:])
    doc = "".join(out)
    # la ficha final (w:tbl): semillero E-QUID y casillas del grupo
    doc = doc.replace("<w:t>SENNOVA</w:t>", "<w:t>E-QUID</w:t>")
    doc = doc.replace("[por confirmar con el grupo SENNOVA]", "[por confirmar con el grupo de investigación]")
    doc = doc.replace("[por confirmar con el Semillero E-QUID]", "[por confirmar con el Semillero E-QUID]")
    items["word/document.xml"] = doc.encode("utf8")
    with zipfile.ZipFile(DOCX, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in items.items():
            z.writestr(name, data)
    print(f".docx: {len(DOCX_REPL)} párrafos actualizados y {len(DOCX_DEL)} eliminado(s) "
          f"(de {n} existentes) + ficha del semillero E-QUID")


if __name__ == "__main__":
    fix_poster()
    fix_docx()
