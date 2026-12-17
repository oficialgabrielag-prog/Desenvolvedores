import hashlib
import json

import torch

from medlink_brain.config import ModelConfig
from medlink_brain.data_validation import validate_manifest
from medlink_brain.training import train_from_manifest


def _write_fixture_dataset(tmp_path):
    data_root = tmp_path / "data"
    manifests = data_root / "manifests"
    approved = data_root / "approved"
    manifests.mkdir(parents=True)
    approved.mkdir(parents=True)
    corpus = ("Synthetic software test text. " * 30).encode("utf-8")
    corpus_path = approved / "synthetic-test.txt"
    corpus_path.write_bytes(corpus)
    manifest = {
        "dataset_id": "synthetic-ci-fixture",
        "source_name": "Synthetic generated test fixture",
        "source_url": "https://example.org/synthetic-fixture",
        "license_name": "Synthetic test fixture; no third-party content",
        "license_url": "https://example.org/synthetic-fixture-license",
        "acquired_at": "2026-01-01",
        "languages": ["en"],
        "file": "approved/synthetic-test.txt",
        "sha256": hashlib.sha256(corpus).hexdigest(),
        "rights_confirmed": True,
        "personal_data": False,
        "health_data": False,
        "review_status": "approved",
        "reviewed_by": "automated-test-fixture",
        "reviewed_at": "2026-01-01T00:00:00Z",
        "review_notes": "Synthetic non-clinical fixture used only to test the training pipeline.",
    }
    manifest_path = manifests / "synthetic-test.json"
    manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
    return manifest_path, manifest


def test_manifest_accepts_approved_fixture_and_checks_hash(tmp_path):
    manifest_path, manifest = _write_fixture_dataset(tmp_path)
    parsed, corpus_path = validate_manifest(manifest_path)
    assert parsed["dataset_id"] == manifest["dataset_id"]
    assert corpus_path.name == "synthetic-test.txt"


def test_manifest_rejects_pending_dataset(tmp_path):
    manifest_path, manifest = _write_fixture_dataset(tmp_path)
    manifest["review_status"] = "pending"
    manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
    try:
        validate_manifest(manifest_path)
    except ValueError as exc:
        assert "review_status" in str(exc)
    else:
        raise AssertionError("pending dataset must not pass validation")


def test_manifest_rejects_changed_corpus_hash(tmp_path):
    manifest_path, _ = _write_fixture_dataset(tmp_path)
    corpus_path = tmp_path / "data" / "approved" / "synthetic-test.txt"
    corpus_path.write_text("tampered", encoding="utf-8")
    try:
        validate_manifest(manifest_path)
    except ValueError as exc:
        assert "SHA-256" in str(exc)
    else:
        raise AssertionError("modified corpus must not pass validation")


def test_cpu_training_smoke_test_creates_a_provenance_checkpoint(tmp_path):
    manifest_path, _ = _write_fixture_dataset(tmp_path)
    config = ModelConfig(
        vocab_size=258, context_length=8, embedding_dim=16,
        num_layers=1, num_heads=2, dropout=0.0
    )
    output = tmp_path / "run"
    checkpoint_path = train_from_manifest(
        manifest_path=manifest_path,
        output_dir=output,
        config=config,
        steps=1,
        batch_size=2,
        learning_rate=1e-3,
        seed=7,
        device_name="cpu",
    )
    checkpoint = torch.load(checkpoint_path, map_location="cpu", weights_only=False)
    assert checkpoint["research_only"] is True
    assert checkpoint["dataset"]["dataset_id"] == "synthetic-ci-fixture"
    assert checkpoint["training"]["device"] == "cpu"
    assert checkpoint["training"]["steps"] == 1
