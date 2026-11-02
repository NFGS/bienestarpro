"""Índice híbrido en memoria (BM25 + embeddings + RRF) y caché de embeddings en disco.

Réplica del diseño de producción (``tsvector`` en español + ``pgvector`` con
fusión por rango) para poder medir la recuperación sin PostgreSQL.

- La parte léxica es BM25 sobre raíces de 6 letras (``textproc.tokenizar``).
- La parte semántica es el coseno entre el embedding de la consulta (con el
  prefijo de instrucción que pide Qwen3-Embedding) y el de cada trozo.
- ``fusion_rrf`` une ambos rankings sin mezclar escalas de puntaje.
- Los embeddings se guardan por huella del texto: reintentar una corrida, o
  medir otro modelo de chat, no vuelve a calcularlos.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from pathlib import Path

from .retrieval import IndiceBM25, fusion_rrf, mejores_densos
from .textproc import Fragmento, tokenizar

# Qwen3-Embedding es «instruction aware»: la consulta lleva la tarea, el pasaje no.
TAREA_CONSULTA = (
    "Dada una pregunta sobre la normativa del SENA o sobre protección de datos "
    "personales, recupera los pasajes que la responden"
)
CANDIDATOS_POR_RANKING = 30
K_RRF = 60
LOTE_EMBEDDINGS = 16


def prefijo_consulta(pregunta: str, tarea: str = TAREA_CONSULTA) -> str:
    """Texto que se embebe para una consulta: ``Instruct: …\\nQuery: …``."""
    return f"Instruct: {tarea}\nQuery: {pregunta.strip()}"


@dataclass(frozen=True)
class Resultado:
    """Un trozo recuperado con la posición (1-based) que tuvo en cada ranking."""

    indice: int
    puntaje: float
    rango_lexico: int | None
    rango_denso: int | None


class IndiceHibrido:
    """BM25 + coseno + RRF sobre una lista fija de fragmentos."""

    def __init__(
        self,
        fragmentos: Sequence[Fragmento],
        vectores: Sequence[Sequence[float]] | None,
        *,
        candidatos: int = CANDIDATOS_POR_RANKING,
        k_rrf: int = K_RRF,
    ) -> None:
        if vectores is not None and len(vectores) != len(fragmentos):
            raise ValueError("debe haber un vector por fragmento")
        self.fragmentos = list(fragmentos)
        self.vectores = vectores
        self.candidatos = candidatos
        self.k_rrf = k_rrf
        self._bm25 = IndiceBM25([tokenizar(f.texto) for f in self.fragmentos])

    def buscar(
        self,
        pregunta: str,
        vector_consulta: Sequence[float] | None,
        k: int = 10,
    ) -> list[Resultado]:
        """Los ``k`` mejores trozos. Sin ``vector_consulta`` es solo léxico."""
        lexico = self._bm25.mejores(tokenizar(pregunta), self.candidatos)
        rankings: list[list[int]] = [[i for i, _ in lexico]]
        denso: list[tuple[int, float]] = []
        if vector_consulta is not None and self.vectores is not None:
            denso = mejores_densos(vector_consulta, self.vectores, self.candidatos)
            rankings.append([i for i, _ in denso])
        pos_lexico = {i: n for n, (i, _) in enumerate(lexico, start=1)}
        pos_denso = {i: n for n, (i, _) in enumerate(denso, start=1)}
        fusion = fusion_rrf(rankings, k=self.k_rrf, tope=k)
        return [Resultado(i, p, pos_lexico.get(i), pos_denso.get(i)) for i, p in fusion]


# --------------------------------------------------------------------------- #
# Caché de embeddings
# --------------------------------------------------------------------------- #
def _slug(modelo: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]+", "_", modelo)


def huella_texto(modelo: str, texto: str) -> str:
    return hashlib.sha256(f"{modelo}\n{texto}".encode()).hexdigest()


class CacheEmbeddings:
    """Diccionario ``huella -> vector`` persistido en un JSON por modelo.

    Se guarda tras cada lote, así que una corrida interrumpida conserva lo ya
    calculado. Los vectores se redondean a 6 decimales (basta para el coseno).
    """

    def __init__(self, directorio: Path, modelo: str) -> None:
        self.modelo = modelo
        self.ruta = directorio / f"embeddings-{_slug(modelo)}.json"
        self._datos: dict[str, list[float]] = {}
        if self.ruta.exists():
            guardado = json.loads(self.ruta.read_text("utf-8"))
            if guardado.get("modelo") == modelo:
                self._datos = guardado.get("vectores", {})

    def __len__(self) -> int:
        return len(self._datos)

    def faltantes(self, textos: Sequence[str]) -> list[str]:
        return [t for t in textos if huella_texto(self.modelo, t) not in self._datos]

    def guardar(self) -> None:
        self.ruta.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.ruta.with_suffix(".tmp")
        tmp.write_text(
            json.dumps(
                {"modelo": self.modelo, "vectores": self._datos}, separators=(",", ":")
            ),
            "utf-8",
        )
        os.replace(tmp, self.ruta)

    def obtener(
        self,
        textos: Sequence[str],
        calcular: Callable[[list[str]], list[list[float]]],
        *,
        lote: int = LOTE_EMBEDDINGS,
        progreso: Callable[[int, int], None] | None = None,
    ) -> list[list[float]]:
        """Vectores de ``textos`` en orden; calcula (por lotes) solo los que faltan."""
        pendientes = list(dict.fromkeys(self.faltantes(textos)))
        for ini in range(0, len(pendientes), lote):
            tanda = pendientes[ini : ini + lote]
            vectores = calcular(tanda)
            if len(vectores) != len(tanda):
                raise ValueError(
                    f"el modelo devolvió {len(vectores)} vectores para {len(tanda)} textos"
                )
            for texto, vec in zip(tanda, vectores, strict=True):
                self._datos[huella_texto(self.modelo, texto)] = [
                    round(x, 6) for x in vec
                ]
            self.guardar()
            if progreso:
                progreso(min(ini + lote, len(pendientes)), len(pendientes))
        return [self._datos[huella_texto(self.modelo, t)] for t in textos]
