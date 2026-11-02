"""Recuperación híbrida en memoria: BM25 simple, coseno y fusión RRF.

Réplica deliberadamente sencilla de lo que hará el sidecar con PostgreSQL:
la parte léxica (``tsvector`` en español) aquí es BM25 y la parte semántica
(``pgvector``) es el coseno sobre los embeddings que entrega Ollama.
"""

from __future__ import annotations

import math
from collections import Counter, defaultdict
from collections.abc import Sequence

try:  # Python >= 3.12
    from math import sumprod as _sumprod
except ImportError:  # pragma: no cover - solo para versiones antiguas
    from operator import mul

    def _sumprod(a: Sequence[float], b: Sequence[float]) -> float:
        return sum(map(mul, a, b))


class IndiceBM25:
    """Okapi BM25 con índice invertido. Entrada: documentos ya tokenizados."""

    def __init__(
        self, documentos: Sequence[Sequence[str]], k1: float = 1.5, b: float = 0.75
    ) -> None:
        self.k1 = k1
        self.b = b
        self.n = len(documentos)
        self._largo = [len(d) for d in documentos]
        self._promedio = (sum(self._largo) / self.n) if self.n else 0.0
        self._postings: dict[str, list[tuple[int, int]]] = defaultdict(list)
        for idx, doc in enumerate(documentos):
            for termino, frecuencia in Counter(doc).items():
                self._postings[termino].append((idx, frecuencia))

    def idf(self, termino: str) -> float:
        """IDF de Robertson-Sparck Jones con +1 (nunca negativo)."""
        df = len(self._postings.get(termino, ()))
        return math.log(1.0 + (self.n - df + 0.5) / (df + 0.5))

    def puntuar(self, consulta: Sequence[str]) -> list[float]:
        """Puntaje BM25 de la consulta contra todos los documentos."""
        puntajes = [0.0] * self.n
        if not self.n or not self._promedio:
            return puntajes
        for termino in set(consulta):
            posting = self._postings.get(termino)
            if not posting:
                continue
            idf = self.idf(termino)
            for idx, tf in posting:
                norma = 1.0 - self.b + self.b * self._largo[idx] / self._promedio
                puntajes[idx] += idf * tf * (self.k1 + 1.0) / (tf + self.k1 * norma)
        return puntajes

    def mejores(self, consulta: Sequence[str], k: int) -> list[tuple[int, float]]:
        """Los ``k`` mejores ``(índice, puntaje)``; excluye puntaje 0; desempata por índice."""
        puntajes = self.puntuar(consulta)
        orden = sorted(
            (i for i, p in enumerate(puntajes) if p > 0.0),
            key=lambda i: (-puntajes[i], i),
        )
        return [(i, puntajes[i]) for i in orden[:k]]


def norma(v: Sequence[float]) -> float:
    return math.sqrt(_sumprod(v, v))


def similitud_coseno(a: Sequence[float], b: Sequence[float]) -> float:
    """Coseno entre dos vectores; 0.0 si alguno es nulo. Lanza si difieren en largo."""
    if len(a) != len(b):
        raise ValueError(f"dimensiones distintas: {len(a)} y {len(b)}")
    na, nb = norma(a), norma(b)
    if na == 0.0 or nb == 0.0:
        return 0.0
    return _sumprod(a, b) / (na * nb)


def mejores_densos(
    consulta: Sequence[float], matriz: Sequence[Sequence[float]], k: int
) -> list[tuple[int, float]]:
    """Los ``k`` vectores más cercanos por coseno; desempata por índice."""
    nq = norma(consulta)
    if nq == 0.0:
        return []
    puntajes = []
    for i, fila in enumerate(matriz):
        nf = norma(fila)
        puntajes.append(0.0 if nf == 0.0 else _sumprod(consulta, fila) / (nq * nf))
    orden = sorted(range(len(puntajes)), key=lambda i: (-puntajes[i], i))
    return [(i, puntajes[i]) for i in orden[:k]]


def fusion_rrf(
    rankings: Sequence[Sequence[int]], k: int = 60, tope: int | None = None
) -> list[tuple[int, float]]:
    """Reciprocal Rank Fusion: ``puntaje(d) = sum(1 / (k + posición))`` con posición desde 1.

    Cada ranking es una lista de índices ordenada del mejor al peor. Desempata
    por la mejor posición alcanzada y luego por índice, para ser determinista.
    """
    if k < 0:
        raise ValueError("k debe ser >= 0")
    puntaje: dict[int, float] = defaultdict(float)
    mejor_pos: dict[int, int] = {}
    for ranking in rankings:
        vistos: set[int] = set()
        for pos, idx in enumerate(ranking, start=1):
            if idx in vistos:  # un duplicado no suma dos veces
                continue
            vistos.add(idx)
            puntaje[idx] += 1.0 / (k + pos)
            mejor_pos[idx] = min(pos, mejor_pos.get(idx, pos))
    orden = sorted(puntaje, key=lambda i: (-puntaje[i], mejor_pos[i], i))
    resultado = [(i, puntaje[i]) for i in orden]
    return resultado if tope is None else resultado[:tope]
