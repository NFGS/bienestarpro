# Política de seguridad

BienestarPro maneja datos personales de aprendices y de visitantes de los centros de formación de la Regional Quindío (SENA), algunos de ellos menores de edad, bajo la Ley 1581 de 2012. Si encuentras una vulnerabilidad, repórtala **en privado**: así se corrige antes de que alguien pueda aprovecharla.

## Cómo reportar una vulnerabilidad

1. Entra a la pestaña **Security** de este repositorio y elige **Report a vulnerability** (reporte privado de vulnerabilidades de GitHub): <https://github.com/NFGS/bienestarpro/security/advisories/new>.
2. Describe el problema con los datos de la sección «Qué incluir en el reporte».
3. Mantén la conversación dentro de ese aviso privado. Ahí se coordinan la corrección y la divulgación.

Si la pestaña **Security** no ofrece **Report a vulnerability**, el canal privado todavía no está habilitado. En ese caso abre un *issue* que diga solamente que tienes un reporte de seguridad, **sin ningún detalle técnico**, para que te contacten por un canal privado.

No publiques la vulnerabilidad en *issues*, *pull requests*, discusiones ni redes sociales antes de que esté corregida.

## Qué incluir en el reporte

- El componente afectado (`apps/api`, `apps/web`, `apps/ai`, `infra`, CI) y la versión: rama y confirmación (*commit*).
- Los pasos para reproducirlo, **con datos sintéticos** y en tu propia instalación local.
- El impacto: qué datos o acciones quedan al alcance de quién, y si se cruzan datos entre centros.
- Opcional: una propuesta de corrección.

## Versiones que se atienden

El proyecto está en desarrollo: no tiene versiones publicadas ni un despliegue de producción (el piloto no ha comenzado).

| Versión | Estado |
|---|---|
| `main`, última confirmación | Se atiende |
| Ramas de trabajo y confirmaciones anteriores | No se mantienen por separado; el hallazgo se verifica y se corrige en `main` |

## Plazos de respuesta

Son objetivos de mejor esfuerzo, no un acuerdo de nivel de servicio: el proyecto lo desarrolla una persona dentro de un semillero de investigación del SENA.

| Etapa | Objetivo |
|---|---|
| Acuse de recibo | 5 días hábiles |
| Evaluación inicial (se confirma o se descarta, con severidad y alcance) | 10 días hábiles |
| Corrección de una vulnerabilidad crítica o alta | 30 días calendario |
| Corrección de una vulnerabilidad media o baja | 90 días calendario |
| Divulgación pública | Después de la corrección, en una fecha que se acuerda contigo; como máximo 90 días después del reporte |

Si lo deseas, se te menciona como autor del hallazgo cuando se publique la corrección.

## Alcance

**Dentro del alcance**

- El código del repositorio: la API (`apps/api`), la aplicación web (`apps/web`), el sidecar de IA (`apps/ai`) y `packages/`.
- Las migraciones SQL, incluidas las políticas de aislamiento entre centros (RLS en PostgreSQL), y la configuración de CI (`.github/`).
- `infra/`: el Compose de desarrollo, los scripts y la configuración de Open Notebook que se versiona aquí.
- Autenticación, segundo factor, sesiones, permisos por rol, anonimato de las encuestas y cualquier exposición de datos personales.
- Secretos o datos personales reales dentro del repositorio o de su historial.
- Dependencias con una vulnerabilidad que el código del proyecto pueda alcanzar.

**Fuera del alcance**

- Ingeniería social, ataques físicos y denegación de servicio por volumen.
- Servicios de terceros (GitHub, proveedores de correo o de mensajería, etc.) y el programa Open Notebook en sí: repórtalo a su propio proyecto.
- Informes de escáneres automáticos sin una ruta de explotación demostrada.
- Instalaciones ajenas al proyecto.

## Reglas para quien investiga

- Prueba solo en tu propia instalación local y con datos sintéticos. No pruebes contra instancias de terceros ni contra un despliegue real.
- No accedas, modifiques ni conserves datos de otras personas. Si ocurre por accidente, detente y dilo en el reporte.
- No hagas pruebas de carga ni degrades el servicio.

## Datos personales y secretos

El repositorio **nunca** debe contener datos personales reales (de aprendices, instructores, visitantes ni menores) ni secretos (contraseñas, claves, tokens, archivos `.env`). Las pruebas, las capturas y los ejemplos usan datos sintéticos.

Si encuentras datos personales o secretos reales en el código, la documentación o el historial, repórtalo por el canal privado **sin copiarlos** en tu mensaje ni en capturas de pantalla.
