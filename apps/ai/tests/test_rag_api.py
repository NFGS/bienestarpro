"""Pruebas del sidecar RAG con un Ollama falso local (sin cargar modelos)."""

from __future__ import annotations

import base64

from fastapi.testclient import TestClient

from app.main import app
from tests.fake_ollama import ServidorOllamaFalso

client = TestClient(app)


def _config(monkeypatch, host: str) -> None:
    monkeypatch.setenv("AI_OLLAMA_URL", f"http://{host}")
    monkeypatch.setenv("AI_MODEL", "modelo-falso:1b")
    monkeypatch.setenv("AI_EMBED_MODEL", "embedder-falso:latest")


def test_embeddings_usa_el_modelo_local(monkeypatch) -> None:
    with ServidorOllamaFalso() as srv:
        _config(monkeypatch, srv.host)
        res = client.post("/embeddings", json={"texts": ["Ley 1581", "bienestar"], "query": True})
    assert res.status_code == 200
    body = res.json()
    assert body["model"] == "embedder-falso:latest"
    assert len(body["vectors"]) == 2
    assert len(body["vectors"][0]) == 64


def test_generate_devuelve_citas_del_contexto(monkeypatch) -> None:
    with ServidorOllamaFalso() as srv:
        _config(monkeypatch, srv.host)
        res = client.post(
            "/rag/generate",
            json={
                "question": "¿Qué dice la ley?",
                "context": [
                    {"id": "c1", "text": "La Ley 1581 protege los datos.", "document": "Ley 1581"},
                    {"id": "c2", "text": "El Decreto 1377 la reglamenta.", "document": "Decreto 1377"},
                ],
            },
        )
    assert res.status_code == 200
    body = res.json()
    assert body["found"] is True
    assert body["citations"] == [1]
    assert "Ley 1581" in body["answer"] or "protege" in body["answer"]


def test_generate_sin_contexto_no_llama_al_modelo(monkeypatch) -> None:
    with ServidorOllamaFalso() as srv:
        _config(monkeypatch, srv.host)
        res = client.post("/rag/generate", json={"question": "¿Qué dice?", "context": []})
        assert srv.contar("/api/chat") == 0
    assert res.status_code == 200
    assert res.json() == {"answer": "NO ENCONTRADO", "citations": [], "found": False}


def test_classify_valida_tema_y_tono(monkeypatch) -> None:
    with ServidorOllamaFalso() as srv:
        _config(monkeypatch, srv.host)
        res = client.post("/classify", json={"text": "Necesito ayuda urgente con mi ficha"})
    assert res.status_code == 200
    assert res.json() == {"tema": "permanencia", "tono": "neutro", "valido": True}


def test_chunks_solapa_y_no_vacia() -> None:
    texto = "Primera oración. " * 120
    res = client.post("/chunks", json={"text": texto, "max_chars": 300, "overlap": 50})
    assert res.status_code == 200
    body = res.json()
    assert len(body["chunks"]) >= 2
    assert all(len(chunk) <= 300 for chunk in body["chunks"])
    assert all(tokens > 0 for tokens in body["tokens"])


def test_extract_limpia_html() -> None:
    html = "<html><body><h1>Ley</h1><script>alert(1)</script><p>Artículo 1</p></body></html>"
    res = client.post(
        "/extract",
        json={
            "filename": "norma.html",
            "content_base64": base64.b64encode(html.encode()).decode(),
        },
    )
    assert res.status_code == 200
    assert res.json()["source_type"] == "html"
    assert "Ley" in res.json()["text"]
    assert "alert" not in res.json()["text"]


def test_extract_rechaza_pdf_por_ahora() -> None:
    res = client.post(
        "/extract",
        json={"filename": "norma.pdf", "content_base64": base64.b64encode(b"%PDF").decode()},
    )
    assert res.status_code == 400


def test_extract_docx() -> None:
    from io import BytesIO

    from docx import Document

    documento = Document()
    documento.add_paragraph("La Ley 1581 protege los datos personales.")
    buffer = BytesIO()
    documento.save(buffer)
    res = client.post(
        "/extract",
        json={
            "filename": "norma.docx",
            "content_base64": base64.b64encode(buffer.getvalue()).decode(),
        },
    )
    assert res.status_code == 200
    assert res.json()["source_type"] == "docx"
    assert "Ley 1581" in res.json()["text"]


def test_extract_pdf_invalido() -> None:
    res = client.post(
        "/extract",
        json={"filename": "roto.pdf", "content_base64": base64.b64encode(b"no es pdf").decode()},
    )
    assert res.status_code == 400
