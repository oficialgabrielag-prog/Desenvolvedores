"""Acquire a bounded Portuguese-PD sample through the Hugging Face dataset viewer API.

The tool is intentionally fail-closed: it fetches at most a small number of rows,
caps text bytes, writes only to a quarantine directory, and never approves data
or starts training. It does not download the multi-gigabyte Parquet shards.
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

DATASET = "PleIAs/Portuguese-PD"
REVISION = "d8d45f37105a975b84ad8fe49a0d574a552178c8"
ROWS_URL = "https://datasets-server.huggingface.co/rows"
DATASET_URL = f"https://huggingface.co/datasets/{DATASET}/tree/{REVISION}"
LICENSE_URL = f"https://huggingface.co/datasets/{DATASET}#license"

PORTUGUESE_MARKERS = re.compile(
    r"\b(?:que|não|uma|para|com|dos|das|por|foi|era|são|mais|como|"
    r"seu|sua|pela|pelo|também|está|estavam|havia|entre)\b",
    re.IGNORECASE,
)
REVIEW_PATTERNS = {
    "email": re.compile(r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b", re.IGNORECASE),
    "url": re.compile(r"\b(?:https?://|www\.)\S+", re.IGNORECASE),
    "phone_like": re.compile(r"\b(?:\+?\d[\d .()/-]{7,}\d)\b"),
    "health_terms": re.compile(
        r"\b(?:doen[cç]a|diagn[oó]stico|sintoma|hospital|cl[ií]nica|"
        r"medica[cç][aã]o|tratamento|diabetes|c[aâ]ncer|tuberculose|"
        r"febre|epidemia|vírus|virus|gravidez)\b",
        re.IGNORECASE,
    ),
}


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def fetch_rows(offset: int, length: int, timeout: int = 30) -> dict:
    params = urllib.parse.urlencode({
        "dataset": DATASET,
        "config": "default",
        "split": "train",
        "offset": offset,
        "length": length,
    })
    request = urllib.request.Request(
        f"{ROWS_URL}?{params}",
        headers={"User-Agent": "MEDLINK-AI-Lab/0.1 (bounded dataset inspection)"},
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        payload = response.read(8 * 1024 * 1024 + 1)
    if len(payload) > 8 * 1024 * 1024:
        raise ValueError("Dataset viewer response exceeded the 8 MiB safety limit")
    result = json.loads(payload.decode("utf-8"))
    if "error" in result:
        raise RuntimeError(f"Hugging Face dataset viewer error: {result['error']}")
    if not isinstance(result.get("rows"), list):
        raise TypeError("Unexpected dataset viewer response: rows array missing")
    return result


def acquire(
    output_dir: Path,
    max_rows: int = 100,
    max_text_bytes: int = 2_000_000,
) -> dict:
    if not 1 <= max_rows <= 500:
        raise ValueError("max_rows must be between 1 and 500")
    if not 1 <= max_text_bytes <= 2_000_000:
        raise ValueError("max_text_bytes must be between 1 and 2,000,000")
    output_dir.mkdir(parents=True, exist_ok=True)

    accepted: list[str] = []
    flagged: list[dict] = []
    metadata: list[dict] = []
    rows_inspected = 0
    consumed_bytes = 0
    offset = 0
    viewer_total = None
    budget_exhausted = False

    while rows_inspected < max_rows and consumed_bytes < max_text_bytes and not budget_exhausted:
        batch_size = min(100, max_rows - rows_inspected)
        payload = fetch_rows(offset, batch_size)
        viewer_total = payload.get("num_rows_total", viewer_total)
        rows = payload["rows"]
        if not rows:
            break
        for item in rows:
            if rows_inspected >= max_rows or consumed_bytes >= max_text_bytes:
                break
            rows_inspected += 1
            row = item.get("row", {})
            if not isinstance(row, dict):
                continue
            text = row.get("text")
            if not isinstance(text, str) or not text.strip():
                continue
            text = text.strip()
            encoded_size = len(text.encode("utf-8"))
            if consumed_bytes + encoded_size > max_text_bytes:
                budget_exhausted = True
                break
            consumed_bytes += encoded_size
            if len(PORTUGUESE_MARKERS.findall(text)) < 2:
                continue

            reasons = [name for name, pattern in REVIEW_PATTERNS.items() if pattern.search(text)]
            source_meta = {
                "identifier": row.get("identifier"),
                "creator": row.get("creator"),
                "title": row.get("title"),
                "publication_date": row.get("publication_date"),
                "word_count": row.get("word_count"),
            }
            metadata.append(source_meta)
            if reasons:
                flagged.append({"text": text, "flags": reasons, "source": source_meta})
            else:
                accepted.append(text)
        offset += len(rows)
        if len(rows) < batch_size:
            break

    candidate = output_dir / "portuguese_pd_candidate.txt"
    review_queue = output_dir / "review_queue.jsonl"
    metadata_file = output_dir / "source_metadata.jsonl"
    candidate.write_text(
        ("\n\n".join(accepted) + "\n") if accepted else "",
        encoding="utf-8",
    )
    with review_queue.open("w", encoding="utf-8") as stream:
        for item in flagged:
            stream.write(json.dumps(item, ensure_ascii=False) + "\n")
    with metadata_file.open("w", encoding="utf-8") as stream:
        for item in metadata:
            stream.write(json.dumps(item, ensure_ascii=False) + "\n")

    report = {
        "dataset_id": "portuguese-pd-bounded-sample",
        "status": "pending_human_review_not_approved",
        "source_name": "PleIAs Portuguese Public Domain",
        "source_url": DATASET_URL,
        "dataset": DATASET,
        "revision": REVISION,
        "license_claim": "Public domain, as stated by dataset publisher; not independently adjudicated",
        "license_url": LICENSE_URL,
        "acquired_at": datetime.now(UTC).isoformat(),
        "viewer_rows_total": viewer_total,
        "rows_inspected": rows_inspected,
        "max_rows": max_rows,
        "text_bytes_inspected": consumed_bytes,
        "max_text_bytes": max_text_bytes,
        "portuguese_heuristic_candidates": len(accepted) + len(flagged),
        "unflagged_candidate_documents": len(accepted),
        "flagged_documents": len(flagged),
        "candidate_sha256": sha256_file(candidate),
        "review_queue_sha256": sha256_file(review_queue),
        "metadata_sha256": sha256_file(metadata_file),
        "human_review_required": True,
        "rights_confirmed": False,
        "training_allowed": False,
        "limitations": [
            "Historical Portuguese; not representative of contemporary Angolan Portuguese.",
            "OCR may contain transcription errors and layout artifacts.",
            "Portuguese language heuristic is not a reliable language classifier.",
            "Automated flags are not a privacy, health-data, or rights clearance.",
            "Dataset publisher's public-domain assertion requires source-level review before production use.",
        ],
    }
    (output_dir / "acquisition_report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, default=Path("data/quarantine/portuguese_pd"))
    parser.add_argument("--max-rows", type=int, default=100)
    parser.add_argument("--max-text-bytes", type=int, default=2_000_000)
    args = parser.parse_args()
    print(json.dumps(
        acquire(args.output_dir, args.max_rows, args.max_text_bytes),
        ensure_ascii=False,
        indent=2,
    ))


if __name__ == "__main__":
    main()
