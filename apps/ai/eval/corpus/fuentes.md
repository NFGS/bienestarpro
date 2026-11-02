# Fuentes del corpus del banco de pruebas

El banco evalúa la recuperación y las respuestas citadas sobre **normativa pública** que el
área de Bienestar al Aprendiz consulta de verdad. Los textos **no se versionan**: se
descargan a `~/.cache/bienestarpro-eval/corpus` con `python3 -m eval.fetch_corpus` y el
script se niega a escribir dentro del repositorio. Aquí solo quedan las URL y las huellas
SHA-256 para poder comprobar que dos personas evaluaron el mismo texto.

No contiene datos personales: son normas, un acuerdo, una circular y un documento de
política nacional. Los 24 mensajes de clasificación (`mensajes.jsonl`) son sintéticos,
escritos para este banco; no provienen de aprendices reales.

## Documentos

| `id` | Documento | Emisor | Unidad citable | Fuente |
|---|---|---|---|---|
| `reglamento-aprendiz` | Reglamento del Aprendiz SENA (anexo del Acuerdo 9 de 2024) | SENA, Consejo Directivo Nacional | Artículo (53) | <https://normograma.sena.edu.co/compilacion/docs/acuerdo_sena_0009_2024.htm> |
| `acuerdo-009-2024` | Acuerdo 9 de 2024, parte resolutiva | SENA, Consejo Directivo Nacional | Artículo (4 + preámbulo) | misma URL |
| `circular-285-2024` | Circular 285 de 2024 (comunicación del Acuerdo 9) | SENA, Dirección de Formación Profesional | Documento (1) | <https://normograma.sena.edu.co/compilacion/docs/circular_sena_0285_2024.htm> |
| `ley-1581-2012` | Ley Estatutaria 1581 de 2012 (protección de datos personales) | Congreso de la República | Artículo (30 + preámbulo) | <https://normograma.sena.edu.co/compilacion/docs/ley_1581_2012.htm> |
| `decreto-1377-2013` | Decreto 1377 de 2013 (reglamenta parcialmente la Ley 1581) | Presidencia de la República | Artículo (28 + preámbulo) | <https://normograma.sena.edu.co/compilacion/docs/decreto_1377_2013.htm> |
| `ley-1618-2013` | Ley Estatutaria 1618 de 2013 (derechos de las personas con discapacidad) | Congreso de la República | Artículo (32 + preámbulo) | <https://normograma.sena.edu.co/compilacion/docs/ley_1618_2013.htm> |
| `conpes-4144-2025` | CONPES 4144 de 2025, Política Nacional de Inteligencia Artificial | CONPES / DNP | Página (102; PDF páginas 12 a 113) | <https://colaboracion.dnp.gov.co/CDT/Conpes/Econ%C3%B3micos/4144.pdf> |

Descargados el 2026-10-30. Las fuentes del Normograma del SENA son compilaciones jurídicas
oficiales de la entidad; la compilación puede traer notas editoriales (por ejemplo, «Artículo
modificado por el artículo 1 del Acuerdo 2 de 2026»), que se conservan cuando están dentro del
artículo.

## Qué se extrae del HTML

`eval/htmltext.py` conserva el texto normativo y descarta lo que no es norma:
menús, tablas ocultas de «Notas de vigencia» y concordancias, y las anotaciones de
jurisprudencia (`<span class="i_aj">`), que llenarían el índice de citas de sentencias. El
corte de inicio y fin de cada documento está en `eval/fetch_corpus.py` (`Fuente.inicio` y
`Fuente.fin`).

El PDF del CONPES se convierte con `pdftotext` (paquete `poppler-utils`). Se indexan las
páginas 12 a 113 (de la Introducción a las recomendaciones, sin anexos ni bibliografía) y la
«Página N» es la numeración del PDF.

El servidor del DNP envía una cadena TLS incompleta. La verificación TLS **nunca** se
desactiva: se completa la cadena con el certificado intermedio oficial de GlobalSign
(`gsrsaovsslca2018.crt`), descargado de su URL AIA y comprobado por huella SHA-256 antes de
usarlo.

## Huellas (para verificar que se evaluó el mismo texto)

SHA-256 de los bytes descargados (`origen`) y del texto extraído (`texto`).

| `id` | origen | texto |
|---|---|---|
| `reglamento-aprendiz` | `debfc3ba0553e822721df146d09d6cd02b223e4d07f3d13c6ef9e26a44c31ff5` | `415953484744c5138ecb6cd5ee6b08a5aa2c6b62669950b56c6f725b1393e1a7` |
| `acuerdo-009-2024` | `debfc3ba0553e822721df146d09d6cd02b223e4d07f3d13c6ef9e26a44c31ff5` | `a60798cb7785adccf3f46c78ac409faee5ec72b85ae3fd03951beca9a91db926` |
| `circular-285-2024` | `3a6cae673144b94a8e58572c39a4663b775686a82366fa94acb9db262e683374` | `c7d2356a2e00629ccca87c976e67a281c7582c761c026d35c776e6528f84e4f5` |
| `ley-1581-2012` | `23fdba9bf940eb9377d8f077fada8245d1daf33690ea7f1d80dfd09dbf1f7e30` | `49e52ea7ae4908ec906db8cccc1213ff6823e7f73b1bc825dafb4789ec1c5e4d` |
| `decreto-1377-2013` | `4dd36397a1125a060369bfa19f21851be06d3703ca99d6d5277b5fcbe5ace376` | `fdad11e397896d02f4fbfbbcf7f181599d7b53f91f3d069d0511406dd902ccfa` |
| `ley-1618-2013` | `195abafed46abb5d01d488941a8d0fbb9ec12b1781afec5b460c2cdf8bf6bb42` | `ebbf8a3f481340ae2e601ed3d6501be8838fdba6a49fe2acfd26967f952a9064` |
| `conpes-4144-2025` | `e43ef66a1b155cb6dee467704c90ed848e57e568f16d1bae5f0bcbd78bdd218b` | `29e396741d37772ef0709edf407250ce094b0c85940d1445c9de5a4531c6289b` |

Si la fuente cambia (el Normograma se actualiza con cada modificación de la norma), las
huellas dejan de coincidir. En ese caso hay que volver a verificar la referencia de oro:

```bash
cd apps/ai
python3 -m eval.fetch_corpus --force      # vuelve a descargar
python3 -m eval.run_bakeoff --accion verificar
```

`verificar` comprueba, contra el texto descargado, que cada unidad de oro exista, que las
frases de evidencia aparezcan literales dentro de un solo trozo y que los términos de las
preguntas sin respuesta sigan ausentes del corpus.
