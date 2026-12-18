import hashlib
import json

from medlink_brain.config import ModelConfig
from medlink_brain.evaluation import evaluate_checkpoint
from medlink_brain.training import train_from_manifest


def test_checkpoint_evaluation_reports_reproducible_metrics(tmp_path):
    data_root = tmp_path / "data"
    manifests = data_root / "manifests"
    approved = data_root / "approved"
    manifests.mkdir(parents=True)
    approved.mkdir(parents=True)
    corpus = ("Synthetic evaluation fixture. " * 80).encode("utf-8")
    (approved / "evaluation.txt").write_bytes(corpus)
    manifest = {
        "dataset_id": "synthetic-evaluation-fixture",
        "source_name": "Generated synthetic evaluation fixture",
        "source_url": "https://example.org/synthetic-evaluation",
        "license_name": "CC0 1.0 Universal",
        "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
        "license_spdx": "CC0-1.0",
        "source_level_rights_verified": True,
        "training_use_permitted": True,
        "training_permission_evidence_url": "https://creativecommons.org/publicdomain/zero/1.0/",
        "attribution_statement": "",
        "acquired_at": "2026-01-01",
        "languages": ["en"],
        "file": "approved/evaluation.txt",
        "sha256": hashlib.sha256(corpus).hexdigest(),
        "rights_confirmed": True,
        "personal_data": False,
        "health_data": False,
        "review_status": "approved",
        "reviewed_by": "automated-test",
        "reviewed_at": "2026-01-01T00:00:00Z",
        "review_notes": "Synthetic non-clinical CI fixture.",
    }
    manifest_path = manifests / "evaluation.json"
    manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
    config = ModelConfig(
        vocab_size=258,
        context_length=8,
        embedding_dim=16,
        num_layers=1,
        num_heads=2,
        dropout=0.0,
    )
    checkpoint = train_from_manifest(
        manifest_path=manifest_path,
        output_dir=tmp_path / "run",
        config=config,
        steps=1,
        batch_size=2,
        learning_rate=1e-3,
        seed=11,
        device_name="cpu",
    )
    report = evaluate_checkpoint(
        checkpoint,
        manifest_path,
        device="cpu",
        batch_size=2,
        max_batches=2,
    )
    assert report["status"] == "completed"
    assert report["research_only"] is True
    assert report["tokens_evaluated"] == 2 * 2 * config.context_length
    assert report["mean_cross_entropy_loss"] > 0
    assert report["perplexity"] > 1
    assert 0 <= report["next_token_accuracy"] <= 1
