#!/usr/bin/env python3
# HISTÓRICO: no ejecutar en la v4; la fuente vigente es 03-historias-usuario.md.
"""HISTÓRICO — reescribía la matriz al corte de 31 HU. No ejecutar.

Se ancla por el encabezado `### HU-NN:` y su bloque, no por número de línea: si un ancla no se
encuentra, el script aborta sin tocar el archivo.
"""
import re
from pathlib import Path

DOC = Path(__file__).resolve().parents[5] / "docs/01-requisitos/03-historias-usuario.md"

RETIRADOS = {
    10: "Crear evento de refrigerio", 11: "Calcular cupos por reglas",
    12: "Convocar aprendices al evento", 13: "Confirmar asistencia",
    14: "Ajustar cupos manualmente", 15: "Entregar refrigerio con QR",
    16: "Registrar entrega manual (excepción)", 17: "Generar consolidado para cafetería",
    18: "Cerrar evento de refrigerio", 19: "Consultar historial de entregas",
    25: "Programar recordatorios de evento", 37: "Generar planilla de entrega exportable",
}

NUEVOS = {
    40: ("Consultar la normativa del área con la IA Local", 5, 37),
    41: ("Clasificar mensajes por tema y tono", 3, 38),
    42: ("Indexar la base documental local", 5, 39),
    43: ("Administrar la base de conocimiento de la IA Local", 3, 40),
}

HISTORIA = {
    40: ("Coordinación de Bienestar",
          "consultar la normativa y los manuales del área con la IA Local",
          "responder con la fuente a la que puedo remitir"),
    41: ("Coordinación de Bienestar",
          "que los mensajes se clasifiquen por tema y tono",
          "saber en qué se concentra la conversación del área"),
    42: ("Coordinación de Bienestar",
          "indexar la base documental local del área",
          "que el asistente responda con base en nuestros documentos"),
    43: ("Coordinación de Bienestar",
          "administrar la base de conocimiento de la IA Local",
          "mantenerla vigente y auditable"),
}

CRITERIOS = {
    40: ["**Dado** que el área ha cargado sus manuales y normativa en la base local, **Cuando** un funcionario pregunta algo del área, **Entonces** el asistente responde con la cita del documento del que proviene.",
          "**Dado** que un documento tiene varias secciones, **Cuando** el asistente responde, **Entonces** la cita señala el fragmento exacto, no solo el archivo.",
          "**Dado** que la consulta se hace en el equipo del área, **Cuando** termina, **Entonces** ni la pregunta ni la respuesta salen a un servicio externo."],
    41: ["**Dado** que llega un mensaje sobre la operación del área, **Cuando** se clasifica, **Entonces** queda con un tema y un tono.",
          "**Dado** que un mensaje es ambiguo, **Cuando** se clasifica, **Entonces** la clasificación queda pendiente de revisión humana, no se asigna por defecto.",
          "**Dado** que se revisa una clasificación, **Cuando** se corrige, **Entonces** el cambio queda registrado para poder auditarlo."],
    42: ["**Dado** que el área tiene manuales y normativa en documentos, **Cuando** se indexa la base, **Entonces** cada documento queda dividido en fragmentos con su vector.",
          "**Dado** que un documento contiene datos personales, **Cuando** se indexa, **Entonces** se excluye del índice.",
          "**Dado** que se agrega un documento nuevo, **Cuando** se indexa, **Entonces** el índice queda actualizado sin intervención del área."],
    43: ["**Dado** que el responsable designa un documento o lo retira, **Cuando** actualiza la base, **Entonces** el índice refleja el cambio en la siguiente consulta.",
          "**Dado** que se revisan las consultas del asistente, **Cuando** una respuesta no sirve, **Entonces** se puede quitar el documento de la base.",
          "**Dado** que la base documental está bajo control del área, **Cuando** se audita, **Entonces** se puede revisar qué documentos y qué consultas hubo."],
}

MODULO = "M11 IA Local"


def main():
    text = DOC.read_text(encoding="utf8")
    matches = list(re.finditer(r"(?m)^### HU-(\d+): (.+)$", text))
    if not matches:
        raise SystemExit("no se encontraron encabezados HU")
    pre = text[: matches[0].start()]
    blocks = []
    for i, m in enumerate(matches):
        end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        blocks.append((int(m.group(1)), m.group(2), text[m.start():end]))

    for hid, titulo in RETIRADOS.items():
        f = [b for b in blocks if b[0] == hid]
        if not f:
            raise SystemExit(f"ancla no encontrada: HU-{hid}")
        if titulo.lower() not in f[0][1].lower():
            raise SystemExit(f"título inesperado en HU-{hid}: {f[0][1]!r}")
    for hid in NUEVOS:
        if any(b[0] == hid for b in blocks):
            raise SystemExit(f"HU-{hid} ya existe")

    conservados = [b for b in blocks if b[0] not in RETIRADOS]
    por_id = {b[0]: b[2] for b in conservados}

    def nuevo(num):
        titulo, sp, cu = NUEVOS[num]
        rol, quiero, para = HISTORIA[num]
        crit = "\n".join(f"{k}. {c}" for k, c in enumerate(CRITERIOS[num], 1))
        return (f"### HU-{num}: {titulo}\n\n"
                f"**Como** {rol}\n"
                f"**Quiero** {quiero}\n"
                f"**Para** {para}\n\n"
                f"#### Criterios de aceptación\n{crit}\n\n"
                f"#### Metadata\n"
                f"- **CU asociado**: CU-{cu}\n"
                f"- **Módulo**: {MODULO}\n"
                f"- **Story points**: {sp}\n"
                f"- **Prioridad**: Media\n\n"
                f"---\n\n")

    # ── limpiar el cuerpo: se quitan los bloques retirados y se reconstruyen las secciones por módulo
    # 1) se localizan los encabezados de módulo (## Mx ...) y de los apartados de cola
    cuerpo = "".join(b[2].rstrip() + "\n" for b in conservados)

    # 2) se reescriben los títulos de los módulos que cambian
    cuerpo = cuerpo.replace("## M1 Refrigerios\n", "")  # por si quedara el encabezado suelto

    # 3) tabla resumen de story points
    nueva_tabla = (
        "## Resumen de story points por módulo\n\n"
        "| Módulo | HU | Story points |\n|---|---|---|\n"
        "| M4 Administración | HU-01 a HU-05 | 17 |\n"
        "| M9 Fichas por jornada | HU-06 a HU-09 | 13 |\n"
        "| M2 Notificaciones | HU-20 a HU-24 | 18 |\n"
        "| M10 Contactos de emergencia | HU-26, HU-27 | 6 |\n"
        "| M6 Noticias y campañas | HU-28, HU-29 | 8 |\n"
        "| M7 Encuestas | HU-30 a HU-32 | 9 |\n"
        "| M8 Reuniones y agenda | HU-33 a HU-36 | 11 |\n"
        "| M5 Informes | HU-38, HU-39 | 10 |\n"
        "| M11 IA Local | HU-40 a HU-43 | 16 |\n"
        "| **Total** | **31 HU** | **108** |\n"
    )
    cuerpo = re.sub(r"## Resumen de story points por módulo\n.*?(?=\n## |\Z)", nueva_tabla, cuerpo, flags=re.S)

    # 4) los HU nuevos van al final, antes de la tabla resumen
    idx = cuerpo.find("## Resumen de story points por módulo")
    if idx < 0:
        raise SystemExit("no se encontró la tabla resumen")
    bloque_nuevos = "## M11 IA Local\n\n" + "".join(nuevo(n) for n in sorted(NUEVOS))
    cuerpo = cuerpo[:idx] + bloque_nuevos + cuerpo[idx:]

    # 5) encabezado y registro de cambios
    texto = pre + cuerpo
    texto = re.sub(r"(?m)^# Historias de Usuario.*$",
                   "# Historias de Usuario (Borrador v0.2) — BienestarPro", texto, count=1)
    texto = re.sub(r"(?m)^(\| 0\.1 \| 2026-10-09 \| Creación del borrador a partir del ERS y los CU v0\.1)$",
                   r"\1\n| 0.2 | 2026-10-27 | Alcance ajustado tras la reunión con el área de Bienestar al Aprendiz: "
                   r"se retiran los requisitos de alimentación del área y de control de equipos (congelados, no se borran) "
                   r"y se incorporan cuatro historias de la IA Local (HU-40 a HU-43). Conteo: 31 HU |",
                   texto, count=1)

    DOC.write_text(texto, encoding="utf8")
    print(f"HU: retiradas {len(RETIRADOS)} → {len(conservados)} conservadas; añadidas {len(NUEVOS)} → {len(conservados) + len(NUEVOS)} vigentes")


if __name__ == "__main__":
    main()
