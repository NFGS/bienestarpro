"""Sidecar de IA Local de BienestarPro.

Expone las piezas que la API core no debe ejecutar en Node: embeddings con Ollama local,
generación RAG con citas, clasificación por tema/tono y troceo de documentos. Todo el cálculo
ocurre en el equipo del área; el sidecar no recibe datos de otros centros ni llama a la nube.
"""

from __future__ import annotations

import base64
import binascii
from datetime import UTC, datetime
from io import BytesIO
from typing import Literal

from docx import Document
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from pypdf import PdfReader

from .config import settings
from .ollama import ClienteOllama, ErrorOllama
from .rag import Contexto, clasificar, responder
from .text import quitar_html, tokens_aproximados, trocear

app = FastAPI(title="BienestarPro AI (sidecar)", version="0.2.0")


def cliente() -> ClienteOllama:
    return ClienteOllama(settings())


class EmbedRequest(BaseModel):
    texts: list[str] = Field(min_length=1, max_length=64)
    query: bool = False


class EmbedResponse(BaseModel):
    model: str
    vectors: list[list[float]]


class ContextItem(BaseModel):
    id: str
    text: str = Field(min_length=1)
    document: str
    unit: str | None = None


class GenerateRequest(BaseModel):
    question: str = Field(min_length=3, max_length=2000)
    context: list[ContextItem] = Field(default_factory=list, max_length=20)


class GenerateResponse(BaseModel):
    answer: str
    citations: list[int]
    found: bool


class ClassifyRequest(BaseModel):
    text: str = Field(min_length=3, max_length=8000)


class ClassifyResponse(BaseModel):
    tema: str | None
    tono: str | None
    valido: bool


class ChunkRequest(BaseModel):
    text: str = Field(min_length=1, max_length=500_000)
    max_chars: int = Field(default=1100, ge=200, le=4000)
    overlap: int = Field(default=150, ge=0, le=1000)


class ChunkResponse(BaseModel):
    chunks: list[str]
    tokens: list[int]


class ExtractRequest(BaseModel):
    filename: str = Field(min_length=1, max_length=255)
    content_base64: str = Field(min_length=1)


class ExtractResponse(BaseModel):
    text: str
    source_type: Literal["txt", "md", "html", "pdf", "docx"]


@app.get("/health")
def health() -> dict[str, str]:
    """Contrato de salud compartido con la API core (HealthResponse)."""
    return {
        "status": "ok",
        "service": "ai",
        "version": app.version,
        "timestamp": datetime.now(UTC).isoformat(),
    }


@app.post("/embeddings", response_model=EmbedResponse)
def embeddings(body: EmbedRequest) -> EmbedResponse:
    try:
        vectors = cliente().embed(body.texts, query=body.query)
    except ErrorOllama as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return EmbedResponse(model=settings().embed_model, vectors=vectors)


@app.post("/rag/generate", response_model=GenerateResponse)
def generate(body: GenerateRequest) -> GenerateResponse:
    cfg = settings()
    context = [
        Contexto(id=item.id, text=item.text, document=item.document, unit=item.unit)
        for item in body.context
    ]
    try:
        answer, citations, found = responder(
            cliente(), body.question, context, max_context_chars=cfg.max_context_chars
        )
    except ErrorOllama as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return GenerateResponse(answer=answer, citations=citations, found=found)


@app.post("/classify", response_model=ClassifyResponse)
def classify(body: ClassifyRequest) -> ClassifyResponse:
    try:
        tema, tono, valido = clasificar(cliente(), body.text)
    except ErrorOllama as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return ClassifyResponse(tema=tema, tono=tono, valido=valido)


@app.post("/chunks", response_model=ChunkResponse)
def chunks(body: ChunkRequest) -> ChunkResponse:
    try:
        trozos = trocear(body.text, max_chars=body.max_chars, overlap=body.overlap)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return ChunkResponse(chunks=trozos, tokens=[tokens_aproximados(t) for t in trozos])


def _texto_pdf(datos: bytes) -> str:
    try:
        lector = PdfReader(BytesIO(datos))
        return "\n\n".join((pagina.extract_text() or "") for pagina in lector.pages)
    except Exception as exc:  # pypdf lanza varios tipos según el daño del archivo
        raise HTTPException(status_code=400, detail="No se pudo leer el PDF.") from exc


def _texto_docx(datos: bytes) -> str:
    try:
        documento = Document(BytesIO(datos))
        partes = [parrafo.text for parrafo in documento.paragraphs if parrafo.text.strip()]
        for tabla in documento.tables:
            for fila in tabla.rows:
                partes.append(" | ".join(celda.text for celda in fila.cells))
        return "\n\n".join(partes)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="No se pudo leer el DOCX.") from exc


@app.post("/extract", response_model=ExtractResponse)
def extract(body: ExtractRequest) -> ExtractResponse:
    """Extrae texto de TXT, Markdown, HTML, PDF y DOCX; no hace OCR de PDF escaneados."""
    nombre = body.filename.lower()
    try:
        datos = base64.b64decode(body.content_base64, validate=True)
    except binascii.Error as exc:
        raise HTTPException(status_code=400, detail="El archivo no llegó en base64 válido.") from exc
    if nombre.endswith(".pdf"):
        texto, tipo = _texto_pdf(datos), "pdf"
    elif nombre.endswith(".docx"):
        texto, tipo = _texto_docx(datos), "docx"
    elif nombre.endswith((".txt", ".md", ".html", ".htm")):
        try:
            crudo = datos.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise HTTPException(status_code=400, detail="El archivo no es texto UTF-8 válido.") from exc
        texto = quitar_html(crudo) if nombre.endswith((".html", ".htm")) else crudo
        tipo = "html" if nombre.endswith((".html", ".htm")) else "md" if nombre.endswith(".md") else "txt"
    else:
        raise HTTPException(status_code=415, detail="Formato no soportado.")
    if not texto.strip():
        raise HTTPException(
            status_code=400,
            detail="El archivo no contiene texto extraíble (un PDF escaneado requiere OCR).",
        )
    return ExtractResponse(text=texto, source_type=tipo)
