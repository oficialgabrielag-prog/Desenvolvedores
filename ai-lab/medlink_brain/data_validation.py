"""Validate dataset provenance and safety gates before MEDLINK AI training."""

import argparse
import hashlib
import json
import re
from datetime import date, datetime
from pathlib import Path, PurePosixPath
from urllib.parse import urlparse

_ALLOWED_TRAINING_LICENSES = {"CC0-1.0", "CC-BY-4.0"}
_CANONICAL_LICENSE_URLS = {
    "CC0-1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
    "CC-BY-4.0": "https://creativecommons.org/licenses/by/4.0/",
}


_REQUIRED_FIELDS = {
    "dataset_id",
    "source_name",
    "source_url",
    "license_name",
    "license_url",
    "license_spdx",
    "source_level_rights_verified",
    "training_use_permitted",
    "training_permission_evidence_url",
    "attribution_statement",
    "acquired_at",
    "languages",
    "file",
    "sha256",
    "rights_confirmed",
    "personal_data",
    "health_data",
    "review_status",
    "reviewed_by",
    "reviewed_at",
    "review_notes",
}


def _https_url(value: object, field: str) -> None:
    if not isinstance(value, str):
        raise TypeError(f"{field} must be an HTTPS URL")
    parsed = urlparse(value)
    if parsed.scheme != "https" or not parsed.netloc:
        raise ValueError(f"{field} must be an HTTPS URL")


def _aware_datetime(value: object, field: str) -> None:
    if not isinstance(value, str):
        raise TypeError(f"{field} must be an ISO-8601 datetime with timezone")
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError as exc:
        raise ValueError(f"{field} must be a valid ISO-8601 datetime") from exc
    if parsed.tzinfo is None or parsed.utcoffset() is None:
        raise ValueError(f"{field} must include a timezone")


def validate_manifest(manifest_path: str | Path) -> tuple[dict, Path]:
    """Return validated manifest and corpus path; fail closed on missing approval."""
    path = Path(manifest_path).resolve()
    if not path.is_file():
        raise ValueError(f"manifest not found: {path}")

    try:
        manifest = json.loads(path.read_text(encoding="utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError("manifest must be valid UTF-8 JSON") from exc
    if not isinstance(manifest, dict):
        raise TypeError("manifest root must be a JSON object")

    missing = sorted(_REQUIRED_FIELDS - manifest.keys())
    if missing:
        raise ValueError(f"manifest missing required fields: {', '.join(missing)}")

    for field in ("dataset_id", "source_name", "license_name", "reviewed_by", "review_notes"):
        if not isinstance(manifest[field], str) or not manifest[field].strip():
            raise ValueError(f"{field} must be a non-empty string")

    _https_url(manifest["source_url"], "source_url")
    _https_url(manifest["license_url"], "license_url")
    if (
        manifest["license_url"].rstrip("/") !=
        _CANONICAL_LICENSE_URLS[manifest["license_spdx"]].rstrip("/")
        if isinstance(manifest["license_spdx"], str)
        and manifest["license_spdx"] in _ALLOWED_TRAINING_LICENSES
        else True
    ):
        raise ValueError("training blocked: license_url does not match license_spdx")
    _https_url(
        manifest["training_permission_evidence_url"],
        "training_permission_evidence_url",
    )
    try:
        date.fromisoformat(manifest["acquired_at"])
    except (TypeError, ValueError) as exc:
        raise ValueError("acquired_at must be an ISO date (YYYY-MM-DD)") from exc
    _aware_datetime(manifest["reviewed_at"], "reviewed_at")

    languages = manifest["languages"]
    if not isinstance(languages, list) or not languages or not all(
        isinstance(item, str) and item.strip() for item in languages
    ):
        raise ValueError("languages must be a non-empty list of language labels")

    if manifest["rights_confirmed"] is not True:
        raise ValueError("training blocked: dataset usage rights are not confirmed")

    license_spdx = manifest["license_spdx"]
    if not isinstance(license_spdx, str) or license_spdx not in _ALLOWED_TRAINING_LICENSES:
        raise ValueError(
            "training blocked: license_spdx must be CC0-1.0 or CC-BY-4.0; "
            "ShareAlike, NonCommercial, and unknown licenses are not permitted"
        )
    if manifest["source_level_rights_verified"] is not True:
        raise ValueError("training blocked: source_level_rights_verified must be true for all underlying works")
    if manifest["training_use_permitted"] is not True:
        raise ValueError("training blocked: training_use_permitted must be true with explicit evidence")
    attribution = manifest["attribution_statement"]
    if not isinstance(attribution, str):
        raise TypeError("attribution_statement must be a string")
    if license_spdx == "CC-BY-4.0" and not attribution.strip():
        raise ValueError("training blocked: CC-BY-4.0 requires a complete attribution_statement")
    if manifest["personal_data"] is not False:
        raise ValueError("training blocked: personal_data must be explicitly false")
    if manifest["health_data"] is not False:
        raise ValueError("training blocked: health_data must be explicitly false")
    if manifest["review_status"] != "approved":
        raise ValueError("training blocked: review_status must be 'approved'")

    relative_file = PurePosixPath(str(manifest["file"]))
    if relative_file.is_absolute() or ".." in relative_file.parts:
        raise ValueError("file must be a safe relative path inside the data directory")
    if not relative_file.parts or relative_file.parts[0] != "approved":
        raise ValueError("training corpus must be stored under data/approved/")
    if relative_file.suffix.lower() != ".txt":
        raise ValueError("only UTF-8 .txt corpora are supported in this phase")

    data_root = path.parent.parent.resolve()
    corpus_path = (data_root / Path(*relative_file.parts)).resolve()
    try:
        corpus_path.relative_to(data_root)
    except ValueError as exc:
        raise ValueError("corpus path escapes the data directory") from exc
    if not corpus_path.is_file():
        raise ValueError(f"corpus file not found: {corpus_path}")

    corpus = corpus_path.read_bytes()
    if not corpus:
        raise ValueError("corpus file is empty")
    try:
        corpus.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise ValueError("corpus must be valid UTF-8 text") from exc

    expected_hash = manifest["sha256"]
    if not isinstance(expected_hash, str) or not re.fullmatch(r"[0-9a-fA-F]{64}", expected_hash):
        raise ValueError("sha256 must contain exactly 64 hexadecimal characters")
    actual_hash = hashlib.sha256(corpus).hexdigest()
    if actual_hash.lower() != expected_hash.lower():
        raise ValueError("corpus SHA-256 does not match the manifest")

    return manifest, corpus_path


def main() -> None:
    parser = argparse.ArgumentParser(description="Validate a MEDLINK AI dataset manifest")
    parser.add_argument("--manifest", required=True, help="Path under data/manifests/")
    args = parser.parse_args()
    try:
        manifest, corpus_path = validate_manifest(args.manifest)
    except (OSError, TypeError, ValueError) as exc:
        parser.error(str(exc))
    print(
        json.dumps(
            {
                "status": "approved",
                "dataset_id": manifest["dataset_id"],
                "corpus_path": str(corpus_path),
                "sha256": manifest["sha256"],
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
