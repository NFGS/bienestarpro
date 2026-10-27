# CONTRASTE — verificación WCAG 2.1 AA de los paneles

Medido en el DOM renderizado por `build-panels.mjs` (color efectivo del texto contra el fondo efectivo; las transparencias se mezclan sobre blanco, el fondo de la diapositiva). Umbrales: texto ≥ 4,5 : 1 (se aplica este valor aunque todo el texto sea «grande» según WCAG); íconos y gráficos ≥ 3 : 1. Paleta única: navy `#00304D`, verde `#39A900` / `#007832`, superficies `#FFFFFF` / `#F6F6F6`, ámbar `#FDC300` solo para estados «En curso» y «Por medir», tinta `#202A19`.

| Panel | Tipo | Primer plano | Fondo | Relación | Mínimo | Resultado | Usos | Ejemplo |
|---|---|---|---|---|---|---|---|---|
| P4 | gráfico | #FFFFFF | #248B4F | 4.31 : 1 | 3.0 : 1 | Cumple | 1 | ic on-dark |
| P4 | gráfico | #007832 | #DFF1D6 | 4.75 : 1 | 3.0 : 1 | Cumple | 5 | ic |
| P4 | texto | #FFFFFF | #007832 | 5.63 : 1 | 4.5 : 1 | Cumple | 6 | Objetivos específicos |
| P4 | gráfico | #FFFFFF | #007832 | 5.63 : 1 | 3.0 : 1 | Cumple | 4 | ic solid |
| P4 | gráfico | #FFFFFF | #244D66 | 9.03 : 1 | 3.0 : 1 | Cumple | 1 | ic on-dark |
| P4 | texto | #FFFFFF | #00304D | 13.73 : 1 | 4.5 : 1 | Cumple | 39 | Objetivo general |
| P4 | texto | #202A19 | #FFFFFF | 14.93 : 1 | 4.5 : 1 | Cumple | 96 | Diagnos­ |
| P5 | gráfico | #FFFFFF | #248B4F | 4.31 : 1 | 3.0 : 1 | Cumple | 1 | ic on-dark |
| P5 | gráfico | #007832 | #D8EACF | 4.43 : 1 | 3.0 : 1 | Cumple | 3 | ic  |
| P5 | texto | #FFFFFF | #007832 | 5.63 : 1 | 4.5 : 1 | Cumple | 20 | Económica |
| P5 | gráfico | #FFFFFF | #244D66 | 9.03 : 1 | 3.0 : 1 | Cumple | 1 | ic on-dark |
| P5 | texto | #FFFFFF | #00304D | 13.73 : 1 | 4.5 : 1 | Cumple | 30 | Técnica |
| P5 | texto | #202A19 | #F6F6F6 | 13.81 : 1 | 4.5 : 1 | Cumple | 56 | Social |
| P6 | gráfico | #007832 | #D8EACF | 4.43 : 1 | 3.0 : 1 | Cumple | 7 | ic |
| P6 | texto | #007832 | #DCEBD4 | 4.52 : 1 | 4.5 : 1 | Cumple | 21 | En |
| P6 | texto | #007832 | #F6F6F6 | 5.21 : 1 | 4.5 : 1 | Cumple | 7 | Fuentes |
| P6 | texto | #202A19 | #DCEBD4 | 12.00 : 1 | 4.5 : 1 | Cumple | 40 | Ciclo |
| P6 | texto | #202A19 | #F6F6F6 | 13.81 : 1 | 4.5 : 1 | Cumple | 99 | Ciencia de Diseño ( |
| P7 | gráfico | #007832 | #D8EACF | 4.43 : 1 | 3.0 : 1 | Cumple | 3 | ic |
| P7 | texto | #007832 | #F6F6F6 | 5.21 : 1 | 4.5 : 1 | Cumple | 3 | Tipo de investigación |
| P7 | texto | #FFFFFF | #007832 | 5.63 : 1 | 4.5 : 1 | Cumple | 3 | 1 |
| P7 | gráfico | #FFFFFF | #007832 | 5.63 : 1 | 3.0 : 1 | Cumple | 2 | ic solid |
| P7 | texto | #202A19 | #F6F6F6 | 13.81 : 1 | 4.5 : 1 | Cumple | 79 | Aplicada |
| P7 | texto | #002C45 | #FFFFFF | 14.52 : 1 | 4.5 : 1 | Cumple | 1 | Técnicas de recolección de información |
| P7 | texto | #202A19 | #FFFFFF | 14.93 : 1 | 4.5 : 1 | Cumple | 6 | ( |
| P8 | gráfico | #007832 | #D4E8CA | 4.34 : 1 | 3.0 : 1 | Cumple | 2 | svg |
| P8 | texto | #FFFFFF | #007832 | 5.63 : 1 | 4.5 : 1 | Cumple | 1 | Realizada |
| P8 | gráfico | #FFFFFF | #007832 | 5.63 : 1 | 3.0 : 1 | Cumple | 5 | ic solid |
| P8 | texto | #202A19 | #FDC300 | 9.23 : 1 | 4.5 : 1 | Cumple | 1 | Por medir |
| P8 | gráfico | #202A19 | #FDC300 | 9.23 : 1 | 3.0 : 1 | Cumple | 1 | svg |
| P8 | texto | #202A19 | #D4E8CA | 11.52 : 1 | 4.5 : 1 | Cumple | 2 | Instrumento elaborado |
| P8 | texto | #202A19 | #F6F6F6 | 13.81 : 1 | 4.5 : 1 | Cumple | 48 | Reunión con el área |
| P8 | texto | #202A19 | #FFFFFF | 14.93 : 1 | 4.5 : 1 | Cumple | 1 | Elaboración propia a partir de la reunió |
| P9 | texto | #FFFFFF | #007832 | 5.63 : 1 | 4.5 : 1 | Cumple | 9 | 1 |
| P9 | gráfico | #FFFFFF | #007832 | 5.63 : 1 | 3.0 : 1 | Cumple | 9 | ic solid |
| P9 | texto | #202A19 | #F6F6F6 | 13.81 : 1 | 4.5 : 1 | Cumple | 88 | Administración |
| P10 | texto | #007832 | #FFFFFF | 5.63 : 1 | 4.5 : 1 | Cumple | 1 | hace |
| P10 | gráfico | #FFFFFF | #007832 | 5.63 : 1 | 3.0 : 1 | Cumple | 3 | ic solid |
| P10 | texto | #202A19 | #F6F6F6 | 13.81 : 1 | 4.5 : 1 | Cumple | 22 | Responde |
| P10 | texto | #002C45 | #FFFFFF | 14.52 : 1 | 4.5 : 1 | Cumple | 1 | Qué |
| P11 | texto | #007832 | #F6F6F6 | 5.21 : 1 | 4.5 : 1 | Cumple | 6 | 1 |
| P11 | gráfico | #FFFFFF | #007832 | 5.63 : 1 | 3.0 : 1 | Cumple | 11 | ic solid |
| P11 | texto | #202A19 | #DFF1D6 | 12.61 : 1 | 4.5 : 1 | Cumple | 1 | Todo ocurre dentro de la infraestructura |
| P11 | texto | #202A19 | #F6F6F6 | 13.81 : 1 | 4.5 : 1 | Cumple | 33 | Documentos |
| P11 | texto | #202A19 | #FFFFFF | 14.93 : 1 | 4.5 : 1 | Cumple | 7 | RAG: |
| P12 | gráfico | #FFFFFF | #007832 | 5.63 : 1 | 3.0 : 1 | Cumple | 9 | ic solid badge |
| P12 | texto | #202A19 | #F6F6F6 | 13.81 : 1 | 4.5 : 1 | Cumple | 5 | Texto base de 18 px |
| P13 | gráfico | #FFFFFF | #007832 | 5.63 : 1 | 3.0 : 1 | Cumple | 3 | ic solid |
| P13 | gráfico | #202A19 | #DEAE04 | 7.20 : 1 | 3.0 : 1 | Cumple | 1 | ic on-amber |
| P13 | texto | #202A19 | #FDC300 | 9.23 : 1 | 4.5 : 1 | Cumple | 3 | Evaluación en curso: SUS y comparación p |
| P13 | texto | #202A19 | #F6F6F6 | 13.81 : 1 | 4.5 : 1 | Cumple | 38 | Plataforma amigable para todos |
| P14 | gráfico | #FFFFFF | #248B4F | 4.31 : 1 | 3.0 : 1 | Cumple | 1 | ic on-dark big |
| P14 | texto | #FFFFFF | #007832 | 5.63 : 1 | 4.5 : 1 | Cumple | 7 | Ambiental |
| P14 | gráfico | #FFFFFF | #007832 | 5.63 : 1 | 3.0 : 1 | Cumple | 4 | ic solid big |
| P14 | gráfico | #FFFFFF | #244D66 | 9.03 : 1 | 3.0 : 1 | Cumple | 1 | ic on-dark big |
| P14 | texto | #FFFFFF | #00304D | 13.73 : 1 | 4.5 : 1 | Cumple | 12 | Institucional |
| P14 | texto | #202A19 | #F6F6F6 | 13.81 : 1 | 4.5 : 1 | Cumple | 95 | Académico |
| P15 | texto | #FFFFFF | #007832 | 5.63 : 1 | 4.5 : 1 | Cumple | 3 | 1 |
| P15 | gráfico | #FFFFFF | #007832 | 5.63 : 1 | 3.0 : 1 | Cumple | 6 | ic solid |
| P15 | gráfico | #FFFFFF | #244D66 | 9.03 : 1 | 3.0 : 1 | Cumple | 1 | ic on-dark |
| P15 | texto | #FFFFFF | #00304D | 13.73 : 1 | 4.5 : 1 | Cumple | 14 | Limitaciones |
| P15 | texto | #202A19 | #F6F6F6 | 13.81 : 1 | 4.5 : 1 | Cumple | 51 | La |
| P15 | texto | #202A19 | #FFFFFF | 14.93 : 1 | 4.5 : 1 | Cumple | 37 | Próximos pasos |

**Resultado: 63 de 63 pares cumplen AA (100 %).** Mínimo en texto: 4.52 : 1; mínimo en gráficos: 4.31 : 1.

Regenerar: `node build-panels.mjs && python3 tools/contrast.py`.
