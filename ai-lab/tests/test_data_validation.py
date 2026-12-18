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
        "license_name": "CC0 1.0 Universal",
        "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
        "license_spdx": "CC0-1.0",
        "source_level_rights_verified": True,
        "training_use_permitted": True,
        "training_permission_evidence_url": "https://creativecommons.org/publicdomain/zero/1.0/",
        "attribution_statement": "",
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



def test_manifest_rejects_sharealike_noncommercial_and_unknown_licenses(tmp_path):
    invalid_licenses = ("CC-BY-SA-4.0", "CC-BY-NC-4.0", "ODC-By-1.0", "UNKNOWN")
    for license_id in invalid_licenses:
        case_dir = tmp_path / license_id.replace("/", "_")
        manifest_path, manifest = _write_fixture_dataset(case_dir)
        manifest["license_spdx"] = license_id
        manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
        try:
            validate_manifest(manifest_path)
        except ValueError as exc:
            assert "license_spdx" in str(exc)
        else:
            raise AssertionError(f"{license_id} must not pass the MEDLINK license gate")


def test_manifest_requires_attribution_for_cc_by_4(tmp_path):
    manifest_path, manifest = _write_fixture_dataset(tmp_path)
    manifest["license_spdx"] = "CC-BY-4.0"
    manifest["license_name"] = "Creative Commons Attribution 4.0"
    manifest["license_url"] = "https://creativecommons.org/licenses/by/4.0/"
    manifest["attribution_statement"] = ""
    manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
    try:
        validate_manifest(manifest_path)
    except ValueError as exc:
        assert "attribution_statement" in str(exc)
    else:
        raise AssertionError("CC-BY-4.0 must require attribution")


def test_manifest_requires_verified_source_rights_and_training_permission(tmp_path):
    for field in ("source_level_rights_verified", "training_use_permitted"):
        case_dir = tmp_path / field
        manifest_path, manifest = _write_fixture_dataset(case_dir)
        manifest[field] = False
        manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
        try:
            validate_manifest(manifest_path)
        except ValueError as exc:
            assert field in str(exc)
        else:
            raise AssertionError(f"{field} must be true before training")



def test_manifest_rejects_mismatched_canonical_license_url(tmp_path):
    manifest_path, manifest = _write_fixture_dataset(tmp_path)
    manifest["license_url"] = "https://creativecommons.org/licenses/by/4.0/"
    manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
    try:
        validate_manifest(manifest_path)
    except ValueError as exc:
        assert "license_url" in str(exc)
    else:
        raise AssertionError("the canonical license URL must match license_spdx")
