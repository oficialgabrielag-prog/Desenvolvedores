import json

import pytest

from medlink_brain.acquire_portuguese_pd_sample import acquire


def test_bounded_sample_is_quarantined_and_never_approved(tmp_path, monkeypatch):
    rows = [
        {"row": {
            "identifier": "doc-1", "creator": "Autor", "title": "Livro",
            "publication_date": 1870, "word_count": 1200,
            "text": "A história que não foi contada para uma família com esperança.",
        }},
        {"row": {
            "identifier": "doc-2", "creator": "Autor 2", "title": "Outro",
            "publication_date": 1871, "word_count": 900,
            "text": "O hospital que tratava uma doença com remédios para todos.",
        }},
        {"row": {
            "identifier": "doc-3", "creator": "Autor 3", "title": "Mais",
            "publication_date": 1872, "word_count": 700,
            "text": "Uma narrativa que não contém marcador de saúde para o povo.",
        }},
    ]
    calls = []

    def fake_fetch(offset, length, timeout=30):
        calls.append((offset, length))
        return {"rows": rows[offset:offset + length], "num_rows_total": 3}

    monkeypatch.setattr(
        "medlink_brain.acquire_portuguese_pd_sample.fetch_rows",
        fake_fetch,
    )
    report = acquire(tmp_path, max_rows=3, max_text_bytes=10000)

    assert report["rows_inspected"] == 3
    assert report["unflagged_candidate_documents"] == 2
    assert report["flagged_documents"] == 1
    assert report["training_allowed"] is False
    assert report["rights_confirmed"] is False
    assert report["revision"] == "d8d45f37105a975b84ad8fe49a0d574a552178c8"
    assert (tmp_path / "portuguese_pd_candidate.txt").exists()
    queue = (tmp_path / "review_queue.jsonl").read_text(encoding="utf-8")
    assert "health_terms" in queue
    manifest = json.loads((tmp_path / "acquisition_report.json").read_text())
    assert manifest["status"] == "pending_human_review_not_approved"
    assert calls


def test_rejects_limits_above_safety_cap(tmp_path):
    with pytest.raises(ValueError):
        acquire(tmp_path, max_rows=501)


def test_viewer_failure_propagates_without_fabricating_sample(tmp_path, monkeypatch):
    def fail_fetch(offset, length, timeout=30):
        raise RuntimeError("Hugging Face dataset viewer error: generation failed")

    monkeypatch.setattr(
        "medlink_brain.acquire_portuguese_pd_sample.fetch_rows",
        fail_fetch,
    )
    with pytest.raises(RuntimeError, match="generation failed"):
        acquire(tmp_path, max_rows=5)
    assert not (tmp_path / "portuguese_pd_candidate.txt").exists()
