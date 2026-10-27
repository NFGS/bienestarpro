"""Genera ALT-TEXTOS.md: texto alternativo + texto íntegro (desde expected.json, en orden de lectura) de TODOS los paneles + texto de notas no dibujado."""
import json
from pathlib import Path
here = Path(__file__).resolve().parent
exp = json.loads((here/'expected.json').read_text())
notes = json.loads((here/'notes.json').read_text())
ALT = {
'P4-objetivos': 'Panel de objetivos. Arriba, una banda azul oscuro a todo el ancho con el objetivo general y una ilustración de cinco nodos (documento, chat, calendario, contacto de emergencia y campana) que convergen en un nodo verde central. Debajo, un bloque verde con los cinco objetivos específicos: dos tarjetas arriba (diagnóstico; diseño y desarrollo) y tres abajo (IA Local, validación y piloto), cada una con ícono en círculo y número. Al pie, cuatro resultados esperados unidos por un hilo punteado.',
'P5-justificacion': 'Panel de justificación: cinco tarjetas en tres hileras. Arriba, Técnica a todo el ancho, en azul oscuro; en medio, Social e Institucional; abajo, Investigativa y Económica, esta en verde. Cada una lleva ícono en círculo, título y texto.',
'P6-marco': 'Panel del marco teórico y legal: siete tarjetas en tres hileras (tres, dos y dos). Cada tarjeta muestra el eje, sus fuentes y, en una pastilla verde clara, dónde se ve en el sistema: Ciencia de Diseño, Requisitos y Usabilidad y UX; PWA y transformación digital y Recordatorios por mensajería; IA Local y RAG y Marco legal.',
'P7-metodologia': 'Panel de metodología. Arriba, tres tarjetas de atributos (Tipo de investigación: Aplicada; Método: Inductivo; Enfoque: Mixto, con variables cuantitativas y cualitativas), cada una con su cita en cursiva. En el centro, el título Técnicas de recolección de información con su cita y tres pasos numerados unidos por flechas verdes: levantamiento de la información, caracterización de la información y técnicas de análisis. Abajo, una tarjeta ancha con la muestra.',
'P8-diagnostico': 'Panel de diagnóstico inicial: cuatro tarjetas apiladas con ícono, título, texto y una etiqueta de estado en su propia línea (Realizada, en verde; Instrumento elaborado, dos veces, en verde claro con ícono de documento; Por medir, en ámbar con reloj de arena). Al pie, la nota Elaboración propia a partir de la reunión con el área. Un hilo punteado vertical une los íconos.',
'P9-modulos': 'Panel de módulos: cuadrícula de 3×3 con nueve tarjetas iguales numeradas del 1 al 9 en el orden de lectura; el módulo 9, IA Local, es idéntico a los demás. Debajo, una leyenda con ocho puntos verdes llenos y uno hueco: 8 módulos de gestión más IA Local.',
'P10-pilares': 'Panel a la derecha del video de la IA Local. Arriba, el título Qué hace con un recuadro de dos frases. Debajo, tres tarjetas con ícono verde unidas por un hilo punteado: escudo con candado (tus datos no salen del equipo), moneda tachada (sin cobro por consulta) y wifi tachado (funciona sin internet).',
'P11-rag': 'Panel sobre fondo claro: un marco punteado verde contiene seis pasos numerados en dos hileras de tres (documentos del área; fragmentos y embeddings locales; índice en pgvector; pregunta de la persona; recuperación de los fragmentos más relevantes; modelo local que redacta con citas), unidos por flechas, y una franja con la frase Todo ocurre dentro de la infraestructura del área. Debajo, cuatro principios en pastillas y la cita de Lewis et al. (2020).',
'P12-ux': 'Panel de experiencia de usuario: cuatro capturas reales del sistema con datos sintéticos, dentro de marcos de celular oscuros y escalonados: fichas, preferencias de notificación, noticias y campañas, y reuniones y agenda. Cada celular lleva un ícono en círculo verde. Debajo, en dos hileras, cinco pastillas con los principios de diseño de la interfaz.',
'P13-entregables': 'Panel de resultados parciales. La franja superior queda libre para las cifras animadas del video. Debajo, tres tarjetas: Plataforma amigable para todos, con su texto; IA Local en desarrollo para consultar manuales y normativa; y Documentación técnica del sistema. Al pie, una pastilla ámbar con reloj de arena que indica evaluación en curso.',
'P14-impactos': 'Panel de impactos parciales: seis tarjetas en tres hileras de dos, con anchos alternos (corta y larga). Arriba, Institucional (azul oscuro) y Académico; en medio, Social y Económico; abajo, Tecnológico y Ambiental (verde). Cada tarjeta lleva su ícono en círculo, el título y el texto justificado.',
'P15-conclusiones': 'Panel de conclusiones parciales: tres conclusiones numeradas, una tarjeta azul oscuro de limitaciones con ícono de advertencia y, abajo, la línea de cinco próximos pasos (completar SUS y pre/post, ampliar la base de conocimiento de la IA, capacitar al personal, mejora continua y replicar en otros centros) unidos por un hilo punteado.',
}
out = ['# ALT-TEXTOS — texto alternativo y texto íntegro de los paneles', '',
 'Para el ensamblador: copiar **Texto alternativo** al campo `descr` de la imagen y **Texto íntegro** a las notas del orador. Orden de lectura = orden lógico del panel. '
 'Los títulos de diapositiva son texto vivo y no están en los paneles. Los textos entre paréntesis van en cursiva en el panel (el contenido en cursiva, los paréntesis en redonda).', '']
for n, items in exp.items():
    if n.startswith('_'): continue
    k = n.split('-')[0]
    size = {'P8': '1056 × 1080', 'P10': '1040 × 1080'}.get(k, '2426 × 1080')
    out += [f'## {k} — {n}.png ({size} px)', '', '**Texto alternativo**', '', ALT[n], '', '**Texto íntegro del panel (orden de lectura)**', '']
    out += [f'- {t}' for t in items] + ['']
out += ['---', '', '## Texto para las notas del orador que NO está dibujado en los paneles', '']
for k, v in notes.items():
    out += [f'### {k} — {v["titulo"]}', ''] + [f'- {t}' for t in v['items']] + ['']
(here.parent/'ALT-TEXTOS.md').write_text('\n'.join(out))
print(len(out), 'líneas; paneles:', len([n for n in exp if not n.startswith('_')]))
