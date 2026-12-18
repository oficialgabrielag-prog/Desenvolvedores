import json

import pytest

from medlink_brain.acquire_pessoana_sample import acquire


def test_bounded_pessoana_sample_is_quarantined(tmp_path, monkeypatch):
    def fake_request_json(url, timeout=30):
        if "/splits?" in url:
            return {"splits": [{"config": "default", "split": "train"}]}
        if url.startswith("https://huggingface.co/api/datasets/"):
            return {"sha": "0123456789abcdef"}
        if "/rows?" in url:
            return {
                "num_rows_total": 582428,
                "rows": [
                    {"row": {"text": "Uma história que atravessa o tempo e a memória."}},
                    {"row": {"text": "O hospital que tratava a doença com cuidado."}},
                    {"row": {"text": "Outra narrativa que não termina para o leitor."}},
                ],
            }
        raise AssertionError(url)

    monkeypatch.setattr("medlink_brain.acquire_pessoana_sample.request_json", fake_request_json)
    report = acquire(tmp_path, max_rows=3, max_text_bytes=10000)

    assert report["rows_inspected"] == 3
    assert report["candidate_documents"] == 2
    assert report["flagged_documents"] == 1
    assert report["revision"] == "0123456789abcdef"
    assert report["rights_confirmed"] is False
    assert report["training_allowed"] is False
    assert (tmp_path / "pessoana_candidate.txt").exists()
    queue = (tmp_path / "review_queue.jsonl").read_text(encoding="utf-8")
    assert "health_terms" in queue
    saved = json.loads((tmp_path / "acquisition_report.json").read_text(encoding="utf-8"))
    assert saved["status"] == "pending_human_review_not_approved"


def test_rejects_oversized_limits(tmp_path):
    with pytest.raises(ValueError):
        acquire(tmp_path, max_rows=101)


def test_viewer_failure_fails_closed(tmp_path, monkeypatch):
    def fail_request_json(url, timeout=30):
        raise RuntimeError("HTTP 501")

    monkeypatch.setattr("medlink_brain.acquire_pessoana_sample.request_json", fail_request_json)
    with pytest.raises(RuntimeError, match="501"):
        acquire(tmp_path)
    assert not (tmp_path / "pessoana_candidate.txt").exists()
