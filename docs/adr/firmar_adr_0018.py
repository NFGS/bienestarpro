#!/usr/bin/env python3
"""Registra la firma (o la validación) de un ADR y la propaga al índice `docs/adr/README.md`.

El nombre del archivo se conserva por compatibilidad: el ADR-0018 y la lista de verificación de la
ponencia citan el comando `python3 docs/adr/firmar_adr_0018.py --nombre ... --fecha ...`, que sigue
funcionando igual (`--adr` vale 18 por defecto).

Uso, desde la raíz del repositorio:

    # ADR-0018: firma del líder del Semillero E-QUID (decisión histórica del 2026-10-27)
    python3 docs/adr/firmar_adr_0018.py --nombre "Nombre completo" --fecha AAAA-MM-DD

    # ADR-0019: validación del líder del Semillero E-QUID
    python3 docs/adr/firmar_adr_0018.py --adr 19 --nombre "Nombre completo" --fecha AAAA-MM-DD

    # ADR-0019: validación del área de Bienestar (la segunda fila pendiente)
    python3 docs/adr/firmar_adr_0018.py --adr 19 --rol Bienestar --nombre "Nombre completo" --fecha AAAA-MM-DD

    # Ensayo: calcula y verifica todo, muestra los cambios y NO escribe nada
    python3 docs/adr/firmar_adr_0018.py --adr 19 --comprobar

Qué hace, en un solo paso:
  1. localiza en el bloque «Aprobación» del ADR la fila pendiente de quien firma;
  2. la rellena con el nombre, el estado («Firmada» o «Validada») y la fecha;
  3. recalcula el campo «Estado» de la cabecera a partir de la tabla de aprobación (así un ADR con
     dos validaciones pendientes no pasa a «validada» hasta que estén las dos);
  4. actualiza la fila del ADR en el índice y agrega una fila a la bitácora, en orden por fecha;
  5. comprueba el resultado antes de escribir y lo vuelve a comprobar después de escribir.

No hace nada si la fila ya está registrada. **No firma en nombre de nadie:** exige el nombre y la
fecha explícitos (salvo con --comprobar, que no escribe nada). Sale con código 1 si el ADR no está en
el estado esperado o si alguna comprobación falla.
"""
from __future__ import annotations

import argparse
import datetime as dt
import difflib
import re
import sys
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

ROOT = Path(__file__).resolve().parents[2]
DIR_ADR = ROOT / "docs/adr"
INDICE = DIR_ADR / "README.md"

ROL_LIDER = "Líder del Semillero de investigación E-QUID"

ESTADO = re.compile(r"^(\s*(?:-\s*)?\*\*Estado:\*\*\s*)(.+)$", re.M)
FECHA_ADR = re.compile(r"^\s*(?:-\s*)?\*\*Fecha:\*\*\s*(\d{4}-\d{2}-\d{2})", re.M)
SECCION_APROBACION = re.compile(r"^## Aprobación[^\n]*\n(?P<cuerpo>.*?)(?=^## |\Z)", re.M | re.S)
FILA = re.compile(
    r"^\|(?P<rol>[^|\n]*)\|(?P<nombre>[^|\n]*)\|(?P<estado>[^|\n]*)\|(?P<fecha>[^|\n]*)\|[ \t]*$",
    re.M,
)
PENDIENTE = re.compile(r"pendiente de (?:firma|validar)", re.I)
PENDIENTE_EN_TEXTO = re.compile(r"pendiente de (?:firma|validar|validaci[oó]n)|validaci[oó]n pendiente", re.I)
FECHA = re.compile(r"\d{4}-\d{2}-\d{2}")
FILA_BITACORA = re.compile(r"^\| (\d{4}-\d{2}-\d{2}) \|")


class Fallo(Exception):
    """Impide continuar: el ADR no está en el estado esperado, falta una fila, etc."""


def sin_tildes(texto: str) -> str:
    base = unicodedata.normalize("NFD", texto)
    return "".join(c for c in base if unicodedata.category(c) != "Mn").casefold()


# --------------------------------------------------------------------------- perfiles por ADR


@dataclass(frozen=True)
class Firmante:
    clave: str
    patron: str  # regex sobre la celda «Rol» ya sin tildes y en minúsculas
    corto: str  # cómo se nombra en el campo «Estado»


LIDER = Firmante("lider", r"\blider\b", "el líder del Semillero E-QUID")
AREA = Firmante("area", r"bienestar", "el área de Bienestar")


def estado_adr18(actual: str, fecha_adr: str, firmas: dict[str, str | None]) -> str:
    """ADR-0018: decisión histórica aceptada; conserva el aviso de reemplazo parcial."""
    fecha = firmas["lider"]
    if fecha is None or re.match(r"\s*aceptada y firmada", actual, re.I):
        return actual
    base = f"Aceptada y firmada el {fecha} (decisión histórica del {fecha_adr})"
    reemplazo = re.match(r"\s*(reemplazada\b.*)$", actual, re.I)
    if reemplazo:
        texto = reemplazo.group(1).strip()
        return f"{base}; {texto[0].lower()}{texto[1:]}"
    return base


def estado_adr19(actual: str, fecha_adr: str, firmas: dict[str, str | None]) -> str:
    """ADR-0019: «validada» solo cuando están todas las validaciones; si no, dice cuáles faltan."""
    hechas = [f"validada por {f.corto} el {firmas[f.clave]}" for f in (LIDER, AREA) if firmas[f.clave]]
    faltan = [f.corto for f in (LIDER, AREA) if firmas[f.clave] is None]
    base = f"decisión del autor, {fecha_adr}"
    if not faltan:
        return f"Aceptada y validada ({'; '.join([base, *hechas])})"
    return f"Aceptada ({'; '.join([base, *hechas, 'pendiente de validar con ' + ' y '.join(faltan)])})"


CIERRE_ADR18 = re.compile(
    r"La firma del líder del semillero queda registrada en la presentación del encuentro\..*?"
    r"exige el nombre explícito de quien firma\.",
    re.S,
)


@dataclass(frozen=True)
class Perfil:
    numero: int
    archivo: str
    etiqueta: str  # lo que se escribe en la fila firmada
    firmantes: tuple[Firmante, ...]
    estado: Callable[[str, str, dict[str, str | None]], str]
    cierre: tuple[re.Pattern[str], str] | None  # bloque de instrucciones que se sustituye al firmar
    bitacora: tuple[str, str]  # (decisión, contexto); admiten {nombre} {rol} {fecha} {estado}


PERFILES: dict[int, Perfil] = {
    18: Perfil(
        numero=18,
        archivo="ADR-0018-alcance-cierre-modulos-y-conservacion-codigo.md",
        etiqueta="Firmada",
        firmantes=(LIDER,),
        estado=estado_adr18,
        cierre=(
            CIERRE_ADR18,
            "Firmado por {nombre} ({rol}) el {fecha}. El estado de este ADR pasa a «Aceptada y firmada» "
            "y el índice `docs/adr/README.md` queda actualizado.",
        ),
        bitacora=(
            "Firma del ADR-0018: {nombre} ({rol}) aprueba el retiro documental de los módulos de servicio "
            "de alimentación (M1) y control de equipos (M3), con conservación del software en el "
            "repositorio (decisión del 2026-10-27, reemplazada parcialmente por ADR-0019)",
            "Firma en la presentación del encuentro; el ADR queda «Aceptada y firmada» como decisión histórica",
        ),
    ),
    19: Perfil(
        numero=19,
        archivo="ADR-0019-alcance-regional-y-modulos-activables.md",
        etiqueta="Validada",
        firmantes=(LIDER, AREA),
        estado=estado_adr19,
        cierre=None,
        bitacora=(
            "Validación del ADR-0019: {nombre} ({rol}) valida el alcance regional y los módulos "
            "activables por centro",
            "Registro de la validación; estado del ADR: {estado}",
        ),
    ),
}


# --------------------------------------------------------------------------- lectura del ADR


@dataclass(frozen=True)
class Fila:
    inicio: int
    fin: int
    rol: str
    nombre: str
    estado: str
    fecha: str


def leer_aprobacion(adr: str) -> list[Fila]:
    seccion = SECCION_APROBACION.search(adr)
    if not seccion:
        raise Fallo("el ADR no tiene la sección «## Aprobación»")
    desplazamiento = seccion.start("cuerpo")
    filas: list[Fila] = []
    for m in FILA.finditer(seccion.group("cuerpo")):
        rol, nombre, estado, fecha = (m.group(g).strip() for g in ("rol", "nombre", "estado", "fecha"))
        if rol.casefold() == "rol" or set(rol) <= set("-: "):
            continue  # cabecera y separador de la tabla
        filas.append(Fila(desplazamiento + m.start(), desplazamiento + m.end(), rol, nombre, estado, fecha))
    return filas


def fila_de(perfil: Perfil, filas: list[Fila]) -> dict[str, Fila]:
    por_clave: dict[str, Fila] = {}
    for fir in perfil.firmantes:
        candidatas = [f for f in filas if re.search(fir.patron, sin_tildes(f.rol))]
        if len(candidatas) != 1:
            raise Fallo(
                f"en el bloque «Aprobación» esperaba una sola fila para {fir.corto} y encontré {len(candidatas)}"
            )
        por_clave[fir.clave] = candidatas[0]
    return por_clave


def firmas_de(por_clave: dict[str, Fila]) -> dict[str, str | None]:
    """Fecha de la firma de cada firmante, o None si su fila sigue pendiente.

    Una fila solo cuenta como firmada si trae nombre y fecha; cualquier otro estado
    (por ejemplo, «En revisión») es un estado que el script no reconoce y detiene el proceso.
    """
    firmas: dict[str, str | None] = {}
    for clave, fila in por_clave.items():
        if PENDIENTE.search(fila.estado):
            firmas[clave] = None
        elif fila.nombre.strip("—- ") and FECHA.fullmatch(fila.fecha):
            firmas[clave] = fila.fecha
        else:
            raise Fallo(
                f"la fila «{fila.rol}» no está pendiente ni tiene nombre y fecha de firma "
                f"(estado «{fila.estado}»): corrígela a mano antes de usar el script"
            )
    return firmas


def elegir(perfil: Perfil, por_clave: dict[str, Fila], fragmento: str) -> Firmante:
    buscado = sin_tildes(fragmento).strip()
    candidatos = [f for f in perfil.firmantes if buscado and buscado in sin_tildes(por_clave[f.clave].rol)]
    filas_admitidas = "; ".join(f"«{por_clave[f.clave].rol}»" for f in perfil.firmantes)
    if not candidatos:
        raise Fallo(f"--rol «{fragmento}» no corresponde a ninguna fila que admita firma. Filas: {filas_admitidas}")
    if len(candidatos) > 1:
        raise Fallo(f"--rol «{fragmento}» es ambiguo. Filas: {filas_admitidas}")
    return candidatos[0]


# --------------------------------------------------------------------------- cambios


@dataclass
class Cambio:
    adr: str
    indice: str
    estado: str
    clave: str
    rol: str
    ya_registrada: bool = False
    avisos: list[str] = field(default_factory=list)


def actualizar_indice(indice: str, numero: int, estado: str) -> str:
    marca = f"| ADR-{numero:04d} |"
    lineas = indice.split("\n")
    for i, linea in enumerate(lineas):
        if linea.startswith(marca):
            partes = linea.split("|")
            if len(partes) != 5:
                raise Fallo(f"la fila de ADR-{numero:04d} en el índice no tiene tres columnas")
            partes[3] = f" {estado} "
            lineas[i] = "|".join(partes)
            return "\n".join(lineas)
    raise Fallo(f"no se encontró la fila de ADR-{numero:04d} en el índice")


def insertar_bitacora(indice: str, numero: int, fila: str, fecha: str, nombre: str) -> tuple[str, bool]:
    """Inserta la fila en orden por fecha. Devuelve (índice, si_insertó)."""
    lineas = indice.split("\n")
    posiciones = [i for i, l in enumerate(lineas) if FILA_BITACORA.match(l)]
    if not posiciones:
        raise Fallo("no se encontró la tabla de la bitácora en el índice")
    codigo = f"ADR-{numero:04d}"
    if any(lineas[i].startswith(f"| {fecha} |") and codigo in lineas[i] and nombre in lineas[i] for i in posiciones):
        return indice, False
    destino = posiciones[0]
    for i in posiciones:
        if FILA_BITACORA.match(lineas[i]).group(1) <= fecha:  # type: ignore[union-attr]
            destino = i + 1
    lineas.insert(destino, fila)
    return "\n".join(lineas), True


def aplicar(
    perfil: Perfil,
    adr: str,
    indice: str,
    nombre: str,
    fecha: str,
    fragmento_rol: str,
    log: Callable[[str], None] = print,
) -> Cambio:
    codigo = f"ADR-{perfil.numero:04d}"

    log(f"[1] {codigo}: estado y bloque «Aprobación»")
    m_estado = ESTADO.search(adr)
    if not m_estado:
        raise Fallo(f"el {codigo} no tiene el campo «Estado» en la cabecera")
    estado_actual = m_estado.group(2).strip()
    log(f"  ✓ estado actual: «{estado_actual}»")
    m_fecha = FECHA_ADR.search(adr)
    if not m_fecha:
        raise Fallo(f"el {codigo} no tiene el campo «Fecha» en la cabecera")
    fecha_adr = m_fecha.group(1)

    por_clave = fila_de(perfil, leer_aprobacion(adr))
    firmas = firmas_de(por_clave)
    for fir in perfil.firmantes:
        fila = por_clave[fir.clave]
        situacion = "pendiente" if firmas[fir.clave] is None else f"registrada ({fila.estado}, {fila.fecha})"
        log(f"  ✓ {fir.corto}: {situacion}")
    objetivo = elegir(perfil, por_clave, fragmento_rol)
    fila = por_clave[objetivo.clave]
    log(f"  ✓ firma que se registra: «{fila.rol}»")

    if firmas[objetivo.clave] is not None:
        cambio = Cambio(adr, indice, estado_actual, objetivo.clave, fila.rol, ya_registrada=True)
        esperado = perfil.estado(estado_actual, fecha_adr, firmas)
        if esperado != estado_actual:
            cambio.avisos.append(
                f"la fila está registrada pero el campo «Estado» no lo refleja; debería decir «{esperado}»"
            )
        log(f"  ✓ la fila de «{fila.rol}» ya está registrada; no hay nada que hacer")
        return cambio
    if re.match(r"\s*aceptada y (?:firmada|validada)", estado_actual, re.I):
        raise Fallo(
            f"el campo «Estado» dice «{estado_actual}» pero el bloque «Aprobación» tiene filas pendientes: "
            "corrígelo a mano antes de usar el script"
        )
    esperado = perfil.estado(estado_actual, fecha_adr, firmas)
    aviso_estado = [] if esperado == estado_actual else [
        f"el campo «Estado» no coincide con el calculado desde la tabla («{esperado}»); se reemplazará"
    ]

    log(f"\n[2] Cambios en {codigo} y en el índice")
    # Primero la fila: sus posiciones se calcularon sobre el texto original.
    adr = adr[: fila.inicio] + f"| {fila.rol} | {nombre} | {perfil.etiqueta} | {fecha} |" + adr[fila.fin :]
    log(f"  ✓ bloque de aprobación → {nombre} ({fecha})")

    firmas_nuevas = {**firmas, objetivo.clave: fecha}
    estado_nuevo = perfil.estado(estado_actual, fecha_adr, firmas_nuevas)
    m_estado = ESTADO.search(adr)
    assert m_estado is not None
    adr = adr[: m_estado.start(2)] + estado_nuevo + adr[m_estado.end(2) :]
    log(f"  ✓ estado → «{estado_nuevo}»")

    if perfil.cierre is not None:
        patron, plantilla = perfil.cierre
        texto = plantilla.format(nombre=nombre, rol=fila.rol, fecha=fecha)
        adr, sustituciones = patron.subn(lambda _m: texto, adr, count=1)
        if sustituciones != 1:
            raise Fallo(
                "no se encontró el párrafo de instrucciones al final del bloque «Aprobación»; "
                "si se editó a mano, ajusta el patrón del script o sustitúyelo por una nota de firma"
            )
        log("  ✓ cierre del bloque de aprobación actualizado")

    indice = actualizar_indice(indice, perfil.numero, estado_nuevo)
    log("  ✓ fila del índice actualizada")

    decision, contexto = perfil.bitacora
    fila_bitacora = "| {f} | {d} | {c} |".format(
        f=fecha,
        d=decision.format(nombre=nombre, rol=fila.rol, fecha=fecha, estado=estado_nuevo),
        c=contexto.format(nombre=nombre, rol=fila.rol, fecha=fecha, estado=estado_nuevo),
    )
    indice, insertada = insertar_bitacora(indice, perfil.numero, fila_bitacora, fecha, nombre)
    log("  ✓ bitácora del índice actualizada" if insertada else "  ✓ la bitácora ya tenía esta fila")

    cambio = Cambio(adr, indice, estado_nuevo, objetivo.clave, fila.rol, avisos=aviso_estado)
    if all(v is not None for v in firmas_nuevas.values()):
        for numero, linea in enumerate(adr.split("\n"), start=1):
            if not linea.startswith("|") and PENDIENTE_EN_TEXTO.search(linea):
                cambio.avisos.append(f"línea {numero} del ADR aún habla de una validación pendiente: revísala a mano")
    return cambio


def verificar(perfil: Perfil, cambio: Cambio, nombre: str, fecha: str) -> list[str]:
    """Comprobación final, sobre el texto resultante. Devuelve la lista de fallos (vacía = correcto)."""
    fallos: list[str] = []
    codigo = f"ADR-{perfil.numero:04d}"

    m = ESTADO.search(cambio.adr)
    if not m or m.group(2).strip() != cambio.estado:
        fallos.append("el campo «Estado» del ADR no quedó con el valor calculado")

    try:
        fila = fila_de(perfil, leer_aprobacion(cambio.adr))[cambio.clave]
    except Fallo as e:
        return [*fallos, str(e)]
    if (fila.nombre, fila.estado, fila.fecha) != (nombre, perfil.etiqueta, fecha):
        fallos.append("la fila de aprobación no quedó con el nombre, el estado y la fecha indicados")
    if perfil.numero == 18 and re.search(r"pendiente de firma", cambio.adr, re.I):
        fallos.append("quedan referencias a la firma pendiente en el ADR")

    lineas = cambio.indice.split("\n")
    fila_indice = next((l for l in lineas if l.startswith(f"| {codigo} |")), None)
    if fila_indice is None or len(fila_indice.split("|")) != 5 or fila_indice.split("|")[3].strip() != cambio.estado:
        fallos.append("la fila del ADR en el índice no quedó con el estado calculado")
    elif perfil.numero == 18 and "pendiente" in fila_indice.lower():
        fallos.append("quedan referencias a la firma pendiente en la fila del índice")
    if not any(
        FILA_BITACORA.match(l) and l.startswith(f"| {fecha} |") and codigo in l and nombre in l for l in lineas
    ):
        fallos.append("la firma no quedó registrada en la bitácora del índice (nombre y fecha)")
    return fallos


# --------------------------------------------------------------------------- línea de comandos


def mostrar_diff(ruta: Path, antes: str, despues: str) -> None:
    relativa = ruta.relative_to(ROOT).as_posix()
    for linea in difflib.unified_diff(
        antes.splitlines(), despues.splitlines(), f"a/{relativa}", f"b/{relativa}", lineterm="", n=1
    ):
        print(linea)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(
        description="Registra la firma (o validación) de un ADR y la propaga al índice de ADR.",
        epilog="Con --comprobar no se escribe nada: sirve para ensayar antes de firmar.",
    )
    ap.add_argument("--adr", type=int, default=18, choices=sorted(PERFILES),
                    help="Número del ADR (por defecto, 18).")
    ap.add_argument("--nombre", help="Nombre completo de quien firma. Obligatorio salvo con --comprobar.")
    ap.add_argument("--fecha", help="Fecha de la firma (AAAA-MM-DD). Obligatoria salvo con --comprobar.")
    ap.add_argument("--rol", default=ROL_LIDER,
                    help="Rol de quien firma; basta un fragmento de la fila del bloque «Aprobación» "
                         "(por ejemplo, «Bienestar»). Por defecto, el líder del Semillero E-QUID.")
    ap.add_argument("--comprobar", action="store_true",
                    help="Calcula y verifica los cambios, los muestra y no escribe ningún archivo.")
    args = ap.parse_args(argv)

    nombre = (args.nombre or "").strip()
    fecha = (args.fecha or "").strip()
    if args.comprobar:
        nombre = nombre or "NOMBRE DE PRUEBA"
        fecha = fecha or dt.date.today().isoformat()
    elif not nombre or not fecha:
        ap.error("--nombre y --fecha son obligatorios (el script no firma en nombre de nadie)")
    if "|" in nombre or "\n" in nombre or "\r" in nombre:
        ap.error("--nombre no puede contener «|» ni saltos de línea")
    try:
        if not FECHA.fullmatch(fecha):
            raise ValueError
        dt.date.fromisoformat(fecha)
    except ValueError:
        print(f"  ✗ la fecha «{fecha}» no es una fecha válida con el formato AAAA-MM-DD")
        return 1

    perfil = PERFILES[args.adr]
    ruta = DIR_ADR / perfil.archivo
    if not ruta.exists() or not INDICE.exists():
        print(f"  ✗ no se encuentra {perfil.archivo} o el índice de ADR")
        return 1
    adr_original = ruta.read_text(encoding="utf8")
    indice_original = INDICE.read_text(encoding="utf8")

    if args.comprobar:
        print("MODO COMPROBACIÓN: no se escribe ningún archivo.\n")
    try:
        cambio = aplicar(perfil, adr_original, indice_original, nombre, fecha, args.rol)
    except Fallo as e:
        print(f"  ✗ {e}")
        return 1
    for aviso in cambio.avisos:
        print(f"  ⚠ {aviso}")
    if cambio.ya_registrada:
        return 0

    print("\n[3] Comprobación del resultado")
    fallos = verificar(perfil, cambio, nombre, fecha)
    if fallos:
        for f in fallos:
            print(f"  ✗ {f}")
        return 1
    print("  ✓ estado, fila de aprobación, índice y bitácora coherentes")

    if args.comprobar:
        print("")
        mostrar_diff(ruta, adr_original, cambio.adr)
        mostrar_diff(INDICE, indice_original, cambio.indice)
        print("\nComprobación terminada: no se escribió ningún archivo.")
        return 0

    ruta.write_text(cambio.adr, encoding="utf8")
    INDICE.write_text(cambio.indice, encoding="utf8")

    print("\n[4] Comprobación tras escribir")
    releido = Cambio(ruta.read_text(encoding="utf8"), INDICE.read_text(encoding="utf8"),
                     cambio.estado, cambio.clave, cambio.rol)
    fallos = verificar(perfil, releido, nombre, fecha)
    if fallos:
        for f in fallos:
            print(f"  ✗ {f}")
        return 1
    print(f"  ✓ {f'ADR-{perfil.numero:04d}'} firmado y propagado al índice")
    print(f"\n  Firmante: {nombre} ({cambio.rol})")
    print(f"  Fecha:    {fecha}")
    print(f"  Estado:   {cambio.estado}")
    print("\n  Revisa y commitea los cambios:")
    print("    git diff docs/adr/")
    return 0


if __name__ == "__main__":
    sys.exit(main())
