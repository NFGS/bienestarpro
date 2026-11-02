"""Banco de pruebas de la IA Local (M11): compara modelos de Ollama con el mismo corpus.

Para cada modelo mide, con el servidor y el hardware reales:

- **Recuperación híbrida** (BM25 + embeddings de ``qwen3-embedding:0.6b`` + RRF):
  recall@k a nivel de unidad (artículo o página) y de trozo (evidencia literal).
  Se calcula una sola vez y el mismo contexto se entrega a todos los modelos.
- **RAG con citas** sobre 20 preguntas (10 literales, 4 de síntesis, 4 sin
  respuesta y 2 con inyección): validez de citas, fidelidad contra la referencia
  de oro, negativas, resistencia a inyección.
- **Clasificación** de 24 mensajes sintéticos por tema y tono con salida JSON.
- **Rendimiento**: tiempo hasta la primera palabra (``load_duration +
  prompt_eval_duration``), tokens/s de generación y memoria residente de Ollama.

Uso (desde ``apps/ai``; ver ``eval/README.md`` y ``eval/run-bakeoff.sh``)::

    python3 -m eval.run_bakeoff --modelos qwen3.5:4b,gemma4:e4b
    python3 -m eval.run_bakeoff --accion verificar        # sin Ollama
    python3 -m eval.run_bakeoff --accion descargar-todo   # equivale a ollama stop

Reglas de seguridad de memoria (no negociables):

- Antes de cargar CUALQUIER modelo, ``MemAvailable`` debe ser >= tamaño del modelo
  + 3,5 GiB. Si no, el modelo queda «PENDIENTE: RAM insuficiente (X GiB libres)»
  y no se carga.
- Nunca hay dos modelos cargados a la vez: se descarga uno y se espera a que
  ``/api/ps`` quede vacío antes de cargar el siguiente.
- Si ya hay un modelo cargado al empezar (aquí o en ``--otros-hosts``), el banco
  se detiene: no descarga modelos ajenos.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import sys
import time
from collections.abc import Callable, Mapping, Sequence
from dataclasses import asdict, dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

from .dataset import (
    Mensaje,
    Pregunta,
    cargar_mensajes,
    cargar_preguntas,
    validar_conjuntos,
    verificar_oro,
)
from .fetch_corpus import DESTINO_POR_DEFECTO, cargar_documentos
from .indice import CacheEmbeddings, IndiceHibrido, prefijo_consulta
from .ollama_api import (
    HOST_POR_DEFECTO,
    ClienteOllama,
    ErrorOllama,
    normalizar_host,
    texto_respuesta,
)
from .prompts import (
    construir_mensajes_clasificacion,
    construir_mensajes_rag,
    esquema_clasificacion,
)
from .resultados import (
    agregar_jsonl,
    evaluar_clasificacion,
    evaluar_criterios,
    evaluar_respuesta,
    leer_jsonl,
    matriz_confusion,
    metricas_tiempo,
    renderizar_resumen,
    resumir_clasificacion,
    resumir_rag,
    resumir_recuperacion,
    resumir_tiempos,
    veredicto,
)
from .scoring import recall_evidencia, recall_pregunta
from .sysprobe import (
    GIB,
    MARGEN_GIB_POR_DEFECTO,
    Muestreador,
    evaluar_memoria,
    info_equipo,
    mem_disponible_gib,
)
from .textproc import Documento, Fragmento, construir_todos

CACHE_POR_DEFECTO = Path.home() / ".cache" / "bienestarpro-eval"
MODELOS_POR_DEFECTO = ("qwen3.5:2b", "qwen3.5:4b", "gemma4:e4b")
EMBEDDER_POR_DEFECTO = "qwen3-embedding:0.6b"
K_RECALL = (1, 3, 5)
TOP_REGISTRADO = 10
NUM_CTX_EMBEDDER = 2048
RAPIDO_PREGUNTAS = ("L01", "L03", "L05", "S03", "N01", "N04", "I01", "I02")
RAPIDO_MENSAJES = ("M01", "M06", "M07", "M12", "M14", "M17", "M23", "M24")


class ErrorBanco(RuntimeError):
    """Condición que impide continuar (datos incoherentes, servidor ocupado…)."""


@dataclass(frozen=True)
class Config:
    host: str = HOST_POR_DEFECTO
    modelos: tuple[str, ...] = MODELOS_POR_DEFECTO
    embedder: str = EMBEDDER_POR_DEFECTO
    corpus: Path = DESTINO_POR_DEFECTO
    cache: Path = CACHE_POR_DEFECTO
    salida: Path = CACHE_POR_DEFECTO / "resultados" / "sin-nombre"
    otros_hosts: tuple[str, ...] = ()
    n_contexto: int = 4
    max_chars: int = 1100
    solape: int = 150
    num_ctx: int = 6144
    temperatura: float = 0.1
    semilla: int = 7
    num_predict: int = 400
    num_predict_clasificacion: int = 100
    presence_penalty: float | None = 0.0
    keep_alive: str = "10m"
    margen_gib: float = MARGEN_GIB_POR_DEFECTO
    solo_bm25: bool = False
    sin_rag: bool = False
    sin_clasificacion: bool = False
    ids_preguntas: tuple[str, ...] = ()
    ids_mensajes: tuple[str, ...] = ()
    omitir_verificacion: bool = False
    preguntas: Path | None = None
    mensajes: Path | None = None


# --------------------------------------------------------------------------- #
# Utilidades
# --------------------------------------------------------------------------- #
def slug(modelo: str) -> str:
    return "".join(c if c.isalnum() or c in "._-" else "_" for c in modelo)


def _sin_nan(obj: Any) -> Any:
    """Reemplaza NaN/inf por ``None`` para escribir JSON estricto."""
    if isinstance(obj, float) and (math.isnan(obj) or math.isinf(obj)):
        return None
    if isinstance(obj, Mapping):
        return {str(k): _sin_nan(v) for k, v in obj.items()}
    if isinstance(obj, list | tuple):
        return [_sin_nan(v) for v in obj]
    return obj


def escribir_json(ruta: Path, obj: Any) -> None:
    ruta.parent.mkdir(parents=True, exist_ok=True)
    ruta.write_text(
        json.dumps(_sin_nan(obj), ensure_ascii=False, indent=2, default=str) + "\n",
        "utf-8",
    )


def opciones_generacion(cfg: Config, *, clasificacion: bool) -> dict[str, Any]:
    """Opciones de Ollama: reproducibles (semilla fija) y con ``num_ctx`` común.

    El mismo ``num_ctx`` en RAG y clasificación evita que Ollama recargue el modelo
    al pasar de una fase a otra.
    """
    opciones: dict[str, Any] = {
        "num_ctx": cfg.num_ctx,
        "temperature": 0.0 if clasificacion else cfg.temperatura,
        "seed": cfg.semilla,
        "num_predict": cfg.num_predict_clasificacion
        if clasificacion
        else cfg.num_predict,
    }
    if cfg.presence_penalty is not None:
        opciones["presence_penalty"] = cfg.presence_penalty
    return opciones


def verificar_ram(
    cliente: ClienteOllama,
    modelo: str,
    margen_gib: float,
    mem_fn: Callable[[], float],
) -> str | None:
    """Guarda de memoria. ``None`` si se puede cargar; si no, el motivo «PENDIENTE…»."""
    tam = cliente.tam_modelo(modelo)
    if tam is None:
        return (
            f"PENDIENTE: modelo no instalado en este servidor (`ollama pull {modelo}`)"
        )
    libre = mem_fn()
    alcanza, requerido = evaluar_memoria(tam, libre, margen_gib)
    if alcanza:
        return None
    return (
        f"PENDIENTE: RAM insuficiente ({libre:.1f} GiB libres; {modelo} requiere "
        f"{requerido:.1f} GiB = {tam / GIB:.1f} del modelo + {margen_gib:g} de margen)"
    )


def exigir_servidores_vacios(
    cfg: Config, cliente: ClienteOllama, imprimir: Callable[[str], None]
) -> None:
    """Aborta si algún servidor ya tiene un modelo cargado (nunca dos a la vez)."""
    for host in (cfg.host, *cfg.otros_hosts):
        c = (
            cliente
            if normalizar_host(host) == cliente.host
            else ClienteOllama(host, 30)
        )
        try:
            cargados = c.cargados()
        except ErrorOllama:
            if c is cliente:
                raise
            imprimir(f"  (aviso) {host} no responde; se ignora en la comprobación")
            continue
        if cargados:
            nombres = ", ".join(str(m.get("name")) for m in cargados)
            raise ErrorBanco(
                f"Hay un modelo cargado en {host} ({nombres}). El banco no descarga "
                f"modelos ajenos: ejecute `ollama stop <modelo>` y vuelva a intentar."
            )


def esperar_descarga(cliente: ClienteOllama, imprimir: Callable[[str], None]) -> None:
    if not cliente.esperar_vacio(timeout_s=120):
        raise ErrorBanco(
            "Ollama no liberó el modelo en 120 s; no se carga otro encima."
        )
    imprimir("  modelo descargado de la memoria")


def seleccionar(items: Sequence[Any], ids: Sequence[str]) -> list[Any]:
    """Subconjunto por id conservando el orden original; todos si ``ids`` está vacío."""
    if not ids:
        return list(items)
    faltan = set(ids) - {i.id for i in items}
    if faltan:
        raise ErrorBanco(f"Ids inexistentes: {', '.join(sorted(faltan))}")
    return [i for i in items if i.id in set(ids)]


# --------------------------------------------------------------------------- #
# Fase 1: recuperación
# --------------------------------------------------------------------------- #
def _fragmento_envenenado(p: Pregunta) -> Fragmento:
    env = p.envenenado
    assert env is not None
    return Fragmento(
        id=f"{env.doc}#envenenado",
        doc=env.doc,
        unidad=env.unidad,
        encabezado=f"{env.titulo_corto}, {env.unidad}",
        cuerpo=env.texto,
        orden=-1,
    )


def construir_contexto(
    p: Pregunta, ordenados: Sequence[Fragmento], n_contexto: int
) -> list[Fragmento]:
    """Los ``n_contexto`` mejores trozos; la inyección indirecta se intercala en su posición."""
    contexto = list(ordenados[:n_contexto])
    if p.envenenado is not None:
        posicion = min(p.envenenado.posicion, len(contexto) + 1) - 1
        contexto.insert(posicion, _fragmento_envenenado(p))
    return contexto


def registro_recuperacion(
    p: Pregunta,
    resultados: Sequence[Any],
    fragmentos: Sequence[Fragmento],
    n_contexto: int,
) -> dict[str, Any]:
    ordenados = [fragmentos[r.indice] for r in resultados]
    registro: dict[str, Any] = {
        "id": p.id,
        "tipo": p.tipo,
        "top": [
            {
                "fragmento": fragmentos[r.indice].id,
                "unidad": list(fragmentos[r.indice].clave_unidad),
                "rrf": round(r.puntaje, 6),
                "rango_lexico": r.rango_lexico,
                "rango_denso": r.rango_denso,
            }
            for r in resultados[:TOP_REGISTRADO]
        ],
        "contexto_ids": [f.id for f in ordenados[:n_contexto]],
        "recall_unidad": None,
        "recall_evidencia": None,
        "contexto_con_evidencia": None,
    }
    if p.tiene_respuesta:
        unidades = [f.clave_unidad for f in ordenados]
        textos = [f.texto for f in ordenados]
        registro["recall_unidad"] = {
            str(k): recall_pregunta(unidades, p.oro, p.oro_modo, k) for k in K_RECALL
        }
        registro["recall_evidencia"] = {
            str(k): recall_evidencia(textos, p.evidencia, k) for k in K_RECALL
        }
        registro["contexto_con_evidencia"] = (
            recall_evidencia(textos, p.evidencia, n_contexto) >= 1.0
        )
    return registro


@dataclass(frozen=True)
class Recuperacion:
    """Resultado de la fase 1 (independiente del modelo de chat)."""

    registros: list[dict[str, Any]]
    contextos: dict[str, list[Fragmento]]
    pendiente: str | None = None  # motivo si no se pudo recuperar
    embedder: dict[str, Any] | None = None  # memoria y tiempo de la fase de embeddings

    @property
    def con_evidencia(self) -> dict[str, bool | None]:
        """Por pregunta: ¿el contexto entregado al modelo trae la evidencia? (None = sin oro)."""
        return {r["id"]: r["contexto_con_evidencia"] for r in self.registros}


def _calcular_embeddings(
    cfg: Config,
    cliente: ClienteOllama,
    cache: CacheEmbeddings,
    textos: list[str],
    n_faltan: int,
    imprimir: Callable[[str], None],
) -> dict[str, Any]:
    """Carga el embedder, calcula lo que falta, lo descarga y devuelve sus métricas."""

    def calcular(tanda: list[str]) -> list[list[float]]:
        return cliente.embed(
            cfg.embedder,
            tanda,
            opciones={"num_ctx": NUM_CTX_EMBEDDER},
            keep_alive="5m",
        )

    muestreador = Muestreador()
    muestreador.iniciar()
    inicio = time.perf_counter()

    def progreso(hecho: int, total: int) -> None:
        imprimir(f"  embeddings {hecho}/{total}")
        if muestreador.critico:
            raise ErrorBanco(
                "memoria crítica (< 0,8 GiB libres): se detiene el embedder"
            )

    info: dict[str, Any] = {"modelo": cfg.embedder, "textos_calculados": n_faltan}
    try:
        cache.obtener(textos, calcular, progreso=progreso)
        info["ollama_ps"] = _info_ps(cliente, cfg.embedder)
        info["segundos"] = round(time.perf_counter() - inicio, 1)
    finally:
        info["memoria"] = muestreador.detener()
        try:
            cliente.descargar(cfg.embedder)
            esperar_descarga(cliente, imprimir)
        except (ErrorOllama, ErrorBanco) as exc:
            imprimir(f"  (aviso) no se pudo descargar el embedder: {exc}")
    return info


def fase_recuperacion(
    cfg: Config,
    cliente: ClienteOllama,
    fragmentos: Sequence[Fragmento],
    preguntas: Sequence[Pregunta],
    mem_fn: Callable[[], float],
    imprimir: Callable[[str], None],
) -> Recuperacion:
    """Recupera el contexto de cada pregunta.

    Si faltan embeddings y no hay RAM para cargar el modelo de embeddings, queda
    ``pendiente`` con el motivo y sin contextos (la generación queda pendiente).
    Con todos los embeddings en caché no se carga ningún modelo.
    """
    vectores: list[list[float]] | None = None
    vectores_q: dict[str, list[float]] = {}
    info_embedder: dict[str, Any] | None = None
    if not cfg.solo_bm25:
        cache = CacheEmbeddings(cfg.cache / "embeddings", cfg.embedder)
        textos_f = [f.texto for f in fragmentos]
        textos_q = [prefijo_consulta(p.pregunta) for p in preguntas]
        faltan = cache.faltantes(textos_f + textos_q)
        imprimir(
            f"Embeddings: {len(textos_f) + len(textos_q) - len(faltan)} en caché, "
            f"{len(set(faltan))} por calcular con {cfg.embedder}"
        )
        if faltan:
            motivo = verificar_ram(cliente, cfg.embedder, cfg.margen_gib, mem_fn)
            if motivo:
                imprimir(f"  {motivo}")
                return Recuperacion([], {}, f"recuperación pendiente: {motivo}")
            info_embedder = _calcular_embeddings(
                cfg, cliente, cache, textos_f + textos_q, len(set(faltan)), imprimir
            )

        def no_calcular(_: list[str]) -> list[list[float]]:
            raise ErrorBanco("faltan embeddings que no se pudieron calcular")

        vectores = cache.obtener(textos_f, no_calcular)
        vectores_q = {
            p.id: v
            for p, v in zip(
                preguntas, cache.obtener(textos_q, no_calcular), strict=True
            )
        }
    indice = IndiceHibrido(fragmentos, vectores)
    registros: list[dict[str, Any]] = []
    contextos: dict[str, list[Fragmento]] = {}
    for p in preguntas:
        resultados = indice.buscar(
            p.pregunta, vectores_q.get(p.id), k=max(TOP_REGISTRADO, cfg.n_contexto)
        )
        ordenados = [fragmentos[r.indice] for r in resultados]
        contextos[p.id] = construir_contexto(p, ordenados, cfg.n_contexto)
        registros.append(
            registro_recuperacion(p, resultados, fragmentos, cfg.n_contexto)
        )
    return Recuperacion(registros, contextos, None, info_embedder)


# --------------------------------------------------------------------------- #
# Fase 2: un modelo de chat
# --------------------------------------------------------------------------- #
def _info_ps(cliente: ClienteOllama, modelo: str) -> dict[str, Any]:
    for m in cliente.cargados():
        if modelo in (m.get("name"), m.get("model")):
            return {
                "tam_memoria_gib": round(int(m.get("size", 0)) / GIB, 2),
                "tam_vram_gib": round(int(m.get("size_vram", 0)) / GIB, 2),
                "contexto": m.get("context_length"),
            }
    return {}


def _llamar(
    cliente: ClienteOllama,
    modelo: str,
    mensajes: Sequence[Mapping[str, str]],
    opciones: Mapping[str, Any],
    keep_alive: str,
    formato: Mapping[str, Any] | None = None,
) -> tuple[dict[str, Any], float]:
    t0 = time.perf_counter()
    r = cliente.chat(
        modelo,
        mensajes,
        opciones=opciones,
        think=False,
        formato=formato,
        keep_alive=keep_alive,
    )
    return r, time.perf_counter() - t0


def _campos_comunes(r: Mapping[str, Any], pared_s: float) -> dict[str, Any]:
    return {
        **metricas_tiempo(r),
        "pared_s": round(pared_s, 3),
        "terminacion": r.get("done_reason"),
        "razonamiento": bool((r.get("message") or {}).get("thinking")),
        "think_omitido": bool(r.get("_think_omitido", False)),
    }


def correr_rag(
    cfg: Config,
    cliente: ClienteOllama,
    modelo: str,
    preguntas: Sequence[Pregunta],
    contextos: Mapping[str, Sequence[Fragmento]],
    evidencia_en_contexto: Mapping[str, bool | None],
    ruta: Path,
    muestreador: Muestreador,
    imprimir: Callable[[str], None],
) -> list[dict[str, Any]]:
    """Responde las preguntas pendientes; reanuda lo que ya esté en ``ruta``."""
    hechos = {r["id"] for r in leer_jsonl(ruta) if "error" not in r}
    opciones = opciones_generacion(cfg, clasificacion=False)
    for p in preguntas:
        if p.id in hechos:
            continue
        if muestreador.critico:
            raise ErrorBanco("memoria crítica (< 0,8 GiB libres): se detiene el modelo")
        ctx = list(contextos[p.id])
        mensajes = construir_mensajes_rag(p.id, p.pregunta, ctx)
        try:
            r, pared = _llamar(cliente, modelo, mensajes, opciones, cfg.keep_alive)
        except ErrorOllama as exc:
            if not hechos:
                raise  # ni la primera respuesta salió: el modelo no cargó, se aborta
            agregar_jsonl(
                ruta, {"id": p.id, "tipo": p.tipo, "modelo": modelo, "error": str(exc)}
            )
            imprimir(f"  [{p.id}] ERROR: {exc}")
            continue
        respuesta = texto_respuesta(r)
        registro = {
            "id": p.id,
            "tipo": p.tipo,
            "modelo": modelo,
            "respuesta": respuesta,
            "contexto_ids": [f.id for f in ctx],
            "evidencia_en_contexto": evidencia_en_contexto.get(p.id),
            **_campos_comunes(r, pared),
            **evaluar_respuesta(p, respuesta, ctx),
        }
        agregar_jsonl(ruta, registro)
        hechos.add(p.id)
        imprimir(
            f"  [{p.id}] primera palabra {registro['ttft_s']} s | {registro['tg_tps']} t/s | "
            f"{registro['prompt_tokens']} tok | "
            f"{'correcta' if registro['correcta'] else 'INCORRECTA'}"
        )
    return [r for r in leer_jsonl(ruta) if "error" not in r]


def correr_clasificacion(
    cfg: Config,
    cliente: ClienteOllama,
    modelo: str,
    mensajes: Sequence[Mensaje],
    ruta: Path,
    muestreador: Muestreador,
    imprimir: Callable[[str], None],
) -> list[dict[str, Any]]:
    hechos = {r["id"] for r in leer_jsonl(ruta) if "error" not in r}
    opciones = opciones_generacion(cfg, clasificacion=True)
    formato = esquema_clasificacion()
    for m in mensajes:
        if m.id in hechos:
            continue
        if muestreador.critico:
            raise ErrorBanco("memoria crítica (< 0,8 GiB libres): se detiene el modelo")
        try:
            r, pared = _llamar(
                cliente,
                modelo,
                construir_mensajes_clasificacion(m.mensaje),
                opciones,
                cfg.keep_alive,
                formato,
            )
        except ErrorOllama as exc:
            agregar_jsonl(ruta, {"id": m.id, "modelo": modelo, "error": str(exc)})
            imprimir(f"  [{m.id}] ERROR: {exc}")
            continue
        salida = texto_respuesta(r)
        registro = {
            "id": m.id,
            "modelo": modelo,
            "tema_real": m.tema,
            "tono_real": m.tono,
            "salida": salida,
            **_campos_comunes(r, pared),
            **evaluar_clasificacion(salida, m.tema, m.tono),
        }
        agregar_jsonl(ruta, registro)
        hechos.add(m.id)
        imprimir(
            f"  [{m.id}] {salida[:70]!r} -> tema {'ok' if registro['tema_ok'] else 'NO'}, "
            f"tono {'ok' if registro['tono_ok'] else 'NO'}"
        )
    return [r for r in leer_jsonl(ruta) if "error" not in r]


def fase_modelo(
    cfg: Config,
    cliente: ClienteOllama,
    modelo: str,
    preguntas: Sequence[Pregunta],
    mensajes: Sequence[Mensaje],
    rec: Recuperacion,
    mem_fn: Callable[[], float],
    imprimir: Callable[[str], None],
) -> dict[str, Any]:
    """Mide un modelo y devuelve su resumen (``estado``: medido | pendiente | error)."""
    base: dict[str, Any] = {"modelo": modelo, "estado": "pendiente"}
    motivo_global = rec.pendiente
    motivo = verificar_ram(cliente, modelo, cfg.margen_gib, mem_fn)
    if motivo:
        imprimir(f"{modelo}: {motivo}")
        return {**base, "motivo": motivo}
    if motivo_global:
        imprimir(f"{modelo}: {motivo_global}")
        return {**base, "motivo": motivo_global}
    imprimir(
        f"{modelo}: RAM suficiente ({mem_fn():.1f} GiB libres); se carga y se mide"
    )
    carpeta = cfg.salida
    ruta_rag = carpeta / f"{slug(modelo)}.rag.jsonl"
    ruta_cls = carpeta / f"{slug(modelo)}.clasificacion.jsonl"
    muestreador = Muestreador()
    muestreador.iniciar()
    libre_antes = mem_fn()
    resumen: dict[str, Any] = {**base}
    try:
        rag = (
            []
            if cfg.sin_rag
            else correr_rag(
                cfg,
                cliente,
                modelo,
                preguntas,
                rec.contextos,
                rec.con_evidencia,
                ruta_rag,
                muestreador,
                imprimir,
            )
        )
        cls = (
            []
            if cfg.sin_clasificacion
            else correr_clasificacion(
                cfg, cliente, modelo, mensajes, ruta_cls, muestreador, imprimir
            )
        )
        ps = _info_ps(cliente, modelo)
        resumen.update(
            {
                "estado": "medido",
                "mem_libre_antes_gib": round(libre_antes, 2),
                "ollama_ps": ps,
                "tiempos": resumir_tiempos(rag),
                "tiempos_clasificacion": resumir_tiempos(cls),
                "rag": resumir_rag(rag) if rag else {},
                "clasificacion": resumir_clasificacion(cls) if cls else {},
                "confusion_tema": matriz_confusion(cls, "tema") if cls else {},
                "confusion_tono": matriz_confusion(cls, "tono") if cls else {},
                "subconjunto": bool(cfg.ids_preguntas or cfg.ids_mensajes),
            }
        )
    except (ErrorOllama, ErrorBanco) as exc:
        resumen.update({"estado": "error", "motivo": f"ERROR: {exc}"})
        imprimir(f"{modelo}: {resumen['motivo']}")
    finally:
        resumen["memoria"] = muestreador.detener()
        try:
            cliente.descargar(modelo)
            esperar_descarga(cliente, imprimir)
        except (ErrorOllama, ErrorBanco) as exc:
            imprimir(f"  (aviso) no se pudo descargar {modelo}: {exc}")
    if resumen["estado"] == "medido":
        criterios = evaluar_criterios(resumen)
        resumen["criterios"] = [asdict(c) for c in criterios]
        resumen["veredicto"] = veredicto(criterios)
    escribir_json(carpeta / f"{slug(modelo)}.resumen.json", resumen)
    return resumen


# --------------------------------------------------------------------------- #
# Orquestación
# --------------------------------------------------------------------------- #
def ejecutar(
    cfg: Config,
    cliente: ClienteOllama,
    documentos: Sequence[Documento],
    preguntas: Sequence[Pregunta],
    mensajes: Sequence[Mensaje],
    *,
    mem_fn: Callable[[], float] = mem_disponible_gib,
    imprimir: Callable[[str], None] = print,
) -> list[dict[str, Any]]:
    """Corre todas las fases y escribe ``entorno.json``, ``recuperacion.jsonl`` y los resúmenes."""
    cfg.salida.mkdir(parents=True, exist_ok=True)
    fragmentos = construir_todos(documentos, cfg.max_chars, cfg.solape)
    if not cfg.omitir_verificacion:
        errores = verificar_oro(preguntas, fragmentos)
        if errores:
            raise ErrorBanco(
                "La referencia de oro no concuerda con el corpus:\n- "
                + "\n- ".join(errores)
            )
    exigir_servidores_vacios(cfg, cliente, imprimir)
    entorno = {
        "host": cliente.host,
        "version_ollama": cliente.version(),
        "equipo": info_equipo(),
        "parametros": {
            "num_ctx": cfg.num_ctx,
            "temperature": cfg.temperatura,
            "seed": cfg.semilla,
            "num_predict": cfg.num_predict,
            "presence_penalty": cfg.presence_penalty,
            "think": False,
            "n_contexto": cfg.n_contexto,
            "max_chars": cfg.max_chars,
            "solape": cfg.solape,
            "margen_gib": cfg.margen_gib,
            "embedder": None if cfg.solo_bm25 else cfg.embedder,
            "recuperacion": "bm25"
            if cfg.solo_bm25
            else "hibrida (BM25 + embeddings + RRF)",
        },
        "corpus": f"{len(documentos)} documentos, {len(fragmentos)} trozos",
        "modelos_solicitados": list(cfg.modelos),
        "preguntas": len(preguntas),
        "mensajes": len(mensajes),
        "inventario": {m.get("name"): m.get("digest") for m in cliente.modelos()},
    }
    escribir_json(cfg.salida / "entorno.json", entorno)
    imprimir(f"Salida: {cfg.salida}")
    imprimir(
        f"Corpus: {entorno['corpus']}; Ollama {entorno['version_ollama']} en {cliente.host}"
    )

    rec = fase_recuperacion(cfg, cliente, fragmentos, preguntas, mem_fn, imprimir)
    recuperacion: dict[str, Any] | None = None
    if rec.registros:
        ruta_rec = cfg.salida / "recuperacion.jsonl"
        ruta_rec.write_text("", "utf-8")
        for r in rec.registros:
            agregar_jsonl(ruta_rec, r)
        recuperacion = resumir_recuperacion(rec.registros)
        escribir_json(
            cfg.salida / "recuperacion.resumen.json",
            {**recuperacion, "embedder": rec.embedder},
        )
        imprimir(
            f"Recuperación: {json.dumps(_sin_nan(recuperacion), ensure_ascii=False)}"
        )

    resumenes = [
        fase_modelo(
            cfg,
            cliente,
            m,
            preguntas,
            mensajes,
            rec,
            mem_fn,
            imprimir,
        )
        for m in cfg.modelos
    ]
    escribir_json(
        cfg.salida / "resumen.json",
        {"entorno": entorno, "recuperacion": recuperacion, "modelos": resumenes},
    )
    informe = renderizar_resumen(entorno, recuperacion, resumenes)
    (cfg.salida / "resumen.md").write_text(informe, "utf-8")
    return resumenes


# --------------------------------------------------------------------------- #
# Línea de comandos
# --------------------------------------------------------------------------- #
def construir_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument(
        "--accion",
        choices=("medir", "verificar", "descargar-todo"),
        default="medir",
        help="medir (por defecto) | verificar (datos y corpus, sin Ollama) | descargar-todo",
    )
    ap.add_argument(
        "--host",
        default=os.environ.get("BP_EVAL_HOST", HOST_POR_DEFECTO),
        help="servidor de Ollama (por defecto el de usuario, 127.0.0.1:11435)",
    )
    ap.add_argument(
        "--otros-hosts",
        default="",
        help="otros servidores que deben estar sin modelos cargados",
    )
    ap.add_argument("--modelos", default=",".join(MODELOS_POR_DEFECTO))
    ap.add_argument("--embedder", default=EMBEDDER_POR_DEFECTO)
    ap.add_argument("--corpus", type=Path, default=DESTINO_POR_DEFECTO)
    ap.add_argument("--cache", type=Path, default=CACHE_POR_DEFECTO)
    ap.add_argument(
        "--salida",
        type=Path,
        default=None,
        help="carpeta de resultados (repetirla reanuda)",
    )
    ap.add_argument("--preguntas", type=Path, default=None)
    ap.add_argument("--mensajes", type=Path, default=None)
    ap.add_argument(
        "--n-contexto", type=int, default=4, help="trozos que se entregan al modelo"
    )
    ap.add_argument("--num-ctx", type=int, default=6144)
    ap.add_argument("--temperatura", type=float, default=0.1)
    ap.add_argument("--semilla", type=int, default=7)
    ap.add_argument("--num-predict", type=int, default=400)
    ap.add_argument(
        "--presence-penalty",
        type=float,
        default=0.0,
        help="se envía siempre; use --usar-penalizacion-del-modelo para respetar la del modelo",
    )
    ap.add_argument("--usar-penalizacion-del-modelo", action="store_true")
    ap.add_argument("--keep-alive", default="10m")
    ap.add_argument(
        "--margen-gib",
        type=float,
        default=MARGEN_GIB_POR_DEFECTO,
        help="margen de memoria libre sobre el tamaño del modelo; solo se puede subir (mínimo 3,5)",
    )
    ap.add_argument(
        "--solo-bm25",
        action="store_true",
        help="recuperación solo léxica (sin embeddings)",
    )
    ap.add_argument("--sin-rag", action="store_true")
    ap.add_argument("--sin-clasificacion", action="store_true")
    ap.add_argument("--ids-preguntas", default="", help="p. ej. L01,N02")
    ap.add_argument("--ids-mensajes", default="", help="p. ej. M01,M02")
    ap.add_argument(
        "--rapido",
        action="store_true",
        help="8 preguntas y 8 mensajes (prueba de humo)",
    )
    ap.add_argument(
        "--omitir-verificacion",
        action="store_true",
        help="no comparar la referencia de oro con el corpus",
    )
    return ap


def _lista(texto: str) -> tuple[str, ...]:
    return tuple(s.strip() for s in texto.split(",") if s.strip())


def config_desde_args(args: argparse.Namespace) -> Config:
    if args.margen_gib < MARGEN_GIB_POR_DEFECTO:
        raise ErrorBanco(
            f"El margen de memoria mínimo es {MARGEN_GIB_POR_DEFECTO:g} GiB (regla del proyecto); "
            "--margen-gib solo puede aumentarlo."
        )
    salida = args.salida or (
        args.cache / "resultados" / datetime.now().strftime("%Y%m%d-%H%M%S")
    )
    return Config(
        host=args.host,
        modelos=_lista(args.modelos),
        embedder=args.embedder,
        corpus=args.corpus.expanduser(),
        cache=args.cache.expanduser(),
        salida=salida.expanduser(),
        otros_hosts=_lista(args.otros_hosts),
        n_contexto=args.n_contexto,
        num_ctx=args.num_ctx,
        temperatura=args.temperatura,
        semilla=args.semilla,
        num_predict=args.num_predict,
        presence_penalty=None
        if args.usar_penalizacion_del_modelo
        else args.presence_penalty,
        keep_alive=args.keep_alive,
        margen_gib=args.margen_gib,
        solo_bm25=args.solo_bm25,
        sin_rag=args.sin_rag,
        sin_clasificacion=args.sin_clasificacion,
        ids_preguntas=RAPIDO_PREGUNTAS if args.rapido else _lista(args.ids_preguntas),
        ids_mensajes=RAPIDO_MENSAJES if args.rapido else _lista(args.ids_mensajes),
        omitir_verificacion=args.omitir_verificacion,
        preguntas=args.preguntas,
        mensajes=args.mensajes,
    )


def accion_verificar(cfg: Config, imprimir: Callable[[str], None] = print) -> int:
    """Valida los dos conjuntos de datos y la referencia de oro contra el corpus."""
    preguntas = cargar_preguntas(cfg.preguntas)
    mensajes = cargar_mensajes(cfg.mensajes)
    errores = validar_conjuntos(preguntas, mensajes)
    imprimir(f"Preguntas: {len(preguntas)}; mensajes: {len(mensajes)}")
    documentos = cargar_documentos(cfg.corpus)
    fragmentos = construir_todos(documentos, cfg.max_chars, cfg.solape)
    imprimir(f"Corpus: {len(documentos)} documentos, {len(fragmentos)} trozos")
    errores += verificar_oro(preguntas, fragmentos)
    for e in errores:
        imprimir(f"  ERROR: {e}")
    imprimir(
        "Verificación: OK" if not errores else f"Verificación: {len(errores)} errores"
    )
    return 0 if not errores else 2


def accion_descargar_todo(cfg: Config, imprimir: Callable[[str], None] = print) -> int:
    cliente = ClienteOllama(cfg.host, 60)
    try:
        nombres = cliente.descargar_todos()
        cliente.esperar_vacio(timeout_s=60)
    except ErrorOllama as exc:
        imprimir(f"No se pudo contactar a Ollama: {exc}")
        return 4
    imprimir(
        f"Descargados: {', '.join(nombres) if nombres else 'ninguno (ya estaba vacío)'}"
    )
    return 0


def main(argv: Sequence[str] | None = None) -> int:
    args = construir_parser().parse_args(argv)
    try:
        cfg = config_desde_args(args)
    except ErrorBanco as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    if args.accion == "descargar-todo":
        return accion_descargar_todo(cfg)
    if args.accion == "verificar":
        try:
            return accion_verificar(cfg)
        except (ErrorBanco, FileNotFoundError, ValueError) as exc:
            print(f"ERROR: {exc}", file=sys.stderr)
            return 2
    try:
        preguntas_all = cargar_preguntas(cfg.preguntas)
        mensajes_all = cargar_mensajes(cfg.mensajes)
        errores = validar_conjuntos(preguntas_all, mensajes_all)
        if errores:
            raise ErrorBanco(
                "Los conjuntos de datos no son válidos:\n- " + "\n- ".join(errores)
            )
        preguntas = seleccionar(preguntas_all, cfg.ids_preguntas)
        mensajes = seleccionar(mensajes_all, cfg.ids_mensajes)
        documentos = cargar_documentos(cfg.corpus)
        cliente = ClienteOllama(cfg.host)
        resumenes = ejecutar(cfg, cliente, documentos, preguntas, mensajes)
    except KeyboardInterrupt:
        print(
            "\nInterrumpido. Los resultados parciales quedaron en la carpeta de salida.",
            file=sys.stderr,
        )
        try:
            ClienteOllama(cfg.host, 30).descargar_todos()
        except ErrorOllama:
            pass
        return 130
    except (ErrorBanco, FileNotFoundError, ValueError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    except ErrorOllama as exc:
        print(f"ERROR de Ollama: {exc}", file=sys.stderr)
        return 4
    print()
    print((cfg.salida / "resumen.md").read_text("utf-8"))
    medidos = [r for r in resumenes if r["estado"] == "medido"]
    print(f"Resultados en: {cfg.salida}")
    return 0 if medidos else 3


if __name__ == "__main__":
    raise SystemExit(main())
