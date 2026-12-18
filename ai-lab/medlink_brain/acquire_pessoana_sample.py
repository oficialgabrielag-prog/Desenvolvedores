"""Acquire a bounded Pessoana sample into MEDLINK quarantine only.

No approval, no training, and no public upload of corpus text are performed.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import urllib.parse
import urllib.request
from datetime import UTC, datetime
from pathlib import Path

DATASET = "vreabernardo/pessoana"
DATASET_URL = f"https://huggingface.co/datasets/{DATASET}"
API_BASE = "https://datasets-server.huggingface.co"
HUB_API = f"https://huggingface.co/api/datasets/{DATASET}"
TEXT_FIELDS = ("text", "content", "document", "body")
REVIEW_PATTERNS = {
    "email": re.compile(r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b", re.I),
    "url": re.compile(r"\b(?:https?://|www\.)\S+", re.I),
    "phone_like": re.compile(r"\b(?:\+?\d[\d .()/-]{7,}\d)\b"),
    "health_terms": re.compile(
        r"\b(?:doen[cç]a|diagn[oó]stico|sintoma|hospital|cl[ií]nica|"
        r"medica[cç][aã]o|tratamento|diabetes|c[aâ]ncer|tuberculose|"
        r"febre|epidemia|vírus|virus|gravidez|paciente)\b",
        re.I,
    ),
}


def request_json(url: str, timeout: int = 30) -> dict:
    request = urllib.request.Request(
        url, headers={"User-Agent": "MEDLINK-AI-Lab/0.1 (bounded corpus review)"}
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        payload = response.read(8 * 1024 * 1024 + 1)
    if len(payload) > 8 * 1024 * 1024:
        raise ValueError("Hugging Face response exceeded 8 MiB safety limit")
    value = json.loads(payload.decode("utf-8"))
    if not isinstance(value, dict):
        raise TypeError("Unexpected Hugging Face JSON response")
    if value.get("error"):
        raise RuntimeError(f"Hugging Face API error: {value['error']}")
    return value


def discover_split() -> tuple[str, str]:
    params = urllib.parse.urlencode({"dataset": DATASET})
    splits = request_json(f"{API_BASE}/splits?{params}")
    entries = splits.get("splits")
    if not isinstance(entries, list) or not entries:
        raise RuntimeError(f"No splits available for {DATASET}")
    chosen = next((item for item in entries if item.get("split") == "train"), entries[0])
    config, split = chosen.get("config"), chosen.get("split")
    if not isinstance(config, str) or not isinstance(split, str):
        raise RuntimeError("Hugging Face split metadata is missing config/split")
    return config, split


def fetch_rows(config: str, split: str, length: int) -> dict:
    params = urllib.parse.urlencode({
        "dataset": DATASET, "config": config, "split": split,
        "offset": 0, "length": length,
    })
    return request_json(f"{API_BASE}/rows?{params}")


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def acquire(output_dir: Path, max_rows: int = 100, max_text_bytes: int = 2_000_000) -> dict:
    if not 1 <= max_rows <= 100:
        raise ValueError("max_rows must be between 1 and 100")
    if not 1 <= max_text_bytes <= 2_000_000:
        raise ValueError("max_text_bytes must be between 1 and 2,000,000")
    output_dir.mkdir(parents=True, exist_ok=True)

    config, split = discover_split()
    hub_metadata = request_json(HUB_API)
    revision = hub_metadata.get("sha")
    if not isinstance(revision, str) or len(revision) < 7:
        raise RuntimeError("Could not pin a Hugging Face dataset revision")

    payload = fetch_rows(config, split, max_rows)
    rows = payload.get("rows")
    if not isinstance(rows, list):
        raise TypeError("Hugging Face rows response has no rows array")

    candidate_texts: list[str] = []
    flagged: list[dict] = []
    rows_inspected = 0
    bytes_inspected = 0
    skipped_missing_text = 0
    for item in rows:
        if rows_inspected >= max_rows:
            break
        rows_inspected += 1
        row = item.get("row", {}) if isinstance(item, dict) else {}
        if not isinstance(row, dict):
            skipped_missing_text += 1
            continue
        text_field = next((key for key in TEXT_FIELDS if isinstance(row.get(key), str)), None)
        if text_field is None:
            skipped_missing_text += 1
            continue
        content = row[text_field].strip()
        if not content:
            skipped_missing_text += 1
            continue
        encoded_size = len(content.encode("utf-8"))
        if bytes_inspected + encoded_size > max_text_bytes:
            break
        bytes_inspected += encoded_size
        source = {
            key: row.get(key)
            for key in ("id", "identifier", "title", "author", "creator", "source")
            if isinstance(row.get(key), (str, int))
        }
        reasons = [name for name, pattern in REVIEW_PATTERNS.items() if pattern.search(content)]
        if reasons:
            flagged.append({"text": content, "flags": reasons, "source": source})
        else:
            candidate_texts.append(content)

    candidate = output_dir / "pessoana_candidate.txt"
    review_queue = output_dir / "review_queue.jsonl"
    candidate.write_text(("\n\n".join(candidate_texts) + "\n") if candidate_texts else "", encoding="utf-8")
    with review_queue.open("w", encoding="utf-8") as stream:
        for item in flagged:
            stream.write(json.dumps(item, ensure_ascii=False) + "\n")

    report = {
        "dataset_id": "pessoana-bounded-sample",
        "status": "pending_human_review_not_approved",
        "source_name": "Pessoana — Portuguese literary corpus",
        "source_url": DATASET_URL,
        "dataset": DATASET,
        "revision": revision,
        "config": config,
        "split": split,
        "viewer_rows_total": payload.get("num_rows_total"),
        "rows_inspected": rows_inspected,
        "max_rows": max_rows,
        "text_bytes_inspected": bytes_inspected,
        "max_text_bytes": max_text_bytes,
        "candidate_documents": len(candidate_texts),
        "flagged_documents": len(flagged),
        "skipped_missing_text": skipped_missing_text,
        "candidate_sha256": sha256_file(candidate),
        "review_queue_sha256": sha256_file(review_queue),
        "license_claim": "CC BY-SA 4.0, as stated by dataset publisher",
        "license_url": f"{DATASET_URL}#license",
        "attribution_required": "Projecto Adamastor and original authors, as stated by publisher",
        "rights_confirmed": False,
        "training_allowed": False,
        "human_review_required": True,
        "limitations": [
            "Literary corpus of 84 Portuguese and Brazilian classic works; not contemporary Angolan Portuguese.",
            "Pre-1990 orthography and possible extraction artifacts.",
            "CC BY-SA 4.0 ShareAlike implications for model weights and deployment require legal review.",
            "Automated privacy and health-term flags do not constitute human review or rights clearance.",
            "This is general-language text, not a medical knowledge corpus.",
        ],
    }
    (output_dir / "acquisition_report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, default=Path("data/quarantine/pessoana"))
    parser.add_argument("--max-rows", type=int, default=100)
    parser.add_argument("--max-text-bytes", type=int, default=2_000_000)
    args = parser.parse_args()
    print(json.dumps(acquire(args.output_dir, args.max_rows, args.max_text_bytes), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
