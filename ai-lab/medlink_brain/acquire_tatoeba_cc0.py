"""Acquire Tatoeba's CC0 export into an unapproved quarantine candidate.

This tool never approves a dataset or starts training. It downloads only the
official CC0 export, keeps only ISO 639-3 Portuguese records, and writes
candidate text plus a review report outside the Git repository by default.
"""
from __future__ import annotations

import argparse
import bz2
import hashlib
import json
import re
import tarfile
import urllib.request
from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path
from typing import BinaryIO

SOURCE_URL = "https://downloads.tatoeba.org/exports/sentences_CC0.tar.bz2"
LICENSE_URL = "https://creativecommons.org/publicdomain/zero/1.0/"
SOURCE_PAGE = "https://tatoeba.org/en/downloads"

# Conservative review flags only. A clean result is NOT proof that a sentence
# contains no personal or health information; human review remains mandatory.
REVIEW_PATTERNS = (
    re.compile(r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b", re.IGNORECASE),
    re.compile(r"\b(?:https?://|www\.)\S+", re.IGNORECASE),
    re.compile(r"\b(?:\+?\d[\d .()/-]{7,}\d)\b"),
    re.compile(
        r"\b(?:diagn[oó]stico|doen[cç]a|sintoma|s[ií]ndrome|"
        r"medica[cç][aã]o|tratamento|hospital|cl[ií]nica|"
        r"diabetes|hiv|sida|c[aâ]ncer|gravidez)\b",
        re.IGNORECASE,
    ),
)


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _open_records(archive_path: Path) -> Iterator[tuple[str, str]]:
    """Yield decoded lines from the CC0 export; support tar.bz2 or bzip2 TSV."""
    try:
        with tarfile.open(archive_path, mode="r:bz2") as archive:
            members = [
                member for member in archive.getmembers()
                if member.isfile() and (
                    "sentence" in Path(member.name).name.lower()
                    or Path(member.name).suffix.lower() in {".csv", ".tsv", ".txt"}
                )
            ]
            if len(members) != 1:
                raise ValueError(
                    "Expected exactly one sentence data file in the CC0 archive; "
                    f"found {len(members)}"
                )
            extracted: BinaryIO | None = archive.extractfile(members[0])
            if extracted is None:
                raise ValueError("Could not read the sentence data member")
            with extracted:
                for raw_line in extracted:
                    yield (
                        raw_line.decode("utf-8", errors="strict").rstrip("\r\n"),
                        members[0].name,
                    )
    except tarfile.ReadError:
        with bz2.open(archive_path, mode="rt", encoding="utf-8", errors="strict") as stream:
            for line in stream:
                yield line.rstrip("\r\n"), "compressed-text"


def acquire(output_dir: Path, archive_path: Path | None = None) -> dict:
    output_dir.mkdir(parents=True, exist_ok=True)
    archive = archive_path or output_dir / "source_sentences_CC0.tar.bz2"
    if archive_path is None:
        request = urllib.request.Request(
            SOURCE_URL, headers={"User-Agent": "MEDLINK-AI-Lab/0.1 (dataset provenance)"}
        )
        with urllib.request.urlopen(request, timeout=60) as response, archive.open("wb") as target:
            while chunk := response.read(1024 * 1024):
                target.write(chunk)

    candidate = output_dir / "tatoeba_cc0_por_candidate.txt"
    review_queue = output_dir / "tatoeba_cc0_por_review.jsonl"
    seen: set[str] = set()
    accepted: list[str] = []
    flagged: list[dict[str, str]] = []
    portuguese_records = 0
    duplicate_records = 0
    source_member = None

    for line, member_name in _open_records(archive):
        source_member = member_name
        fields = line.split("\t")
        if len(fields) < 3 or fields[1].strip().lower() != "por":
            continue
        portuguese_records += 1
        sentence = fields[2].strip()
        if not sentence:
            continue
        if sentence in seen:
            duplicate_records += 1
            continue
        seen.add(sentence)
        reasons = [pattern.pattern for pattern in REVIEW_PATTERNS if pattern.search(sentence)]
        if reasons:
            flagged.append({"text": sentence, "flags": " | ".join(reasons)})
        else:
            accepted.append(sentence)

    if not accepted:
        raise ValueError("No Portuguese CC0 sentences found; no candidate was produced")

    candidate.write_text("\n".join(accepted) + "\n", encoding="utf-8")
    with review_queue.open("w", encoding="utf-8") as stream:
        for item in flagged:
            stream.write(json.dumps(item, ensure_ascii=False) + "\n")

    report = {
        "dataset_id": "tatoeba-cc0-por-candidate",
        "status": "pending_human_review_not_approved",
        "source_name": "Tatoeba Sentences CC0 export",
        "source_url": SOURCE_PAGE,
        "download_url": SOURCE_URL,
        "license_name": "CC0 1.0 Universal",
        "license_url": LICENSE_URL,
        "acquired_at": datetime.now(UTC).isoformat(),
        "source_member": source_member,
        "source_archive_sha256": sha256_file(archive),
        "candidate_file": candidate.name,
        "candidate_sha256": sha256_file(candidate),
        "portuguese_records": portuguese_records,
        "unique_candidate_sentences": len(accepted),
        "duplicate_sentences_removed": duplicate_records,
        "flagged_for_manual_review": len(flagged),
        "review_queue_file": review_queue.name,
        "human_review_required": True,
        "rights_confirmed": False,
        "training_allowed": False,
        "note": (
            "Only records explicitly in the CC0 export and marked por were selected. "
            "Automated pattern checks are not a privacy/health-data guarantee. "
            "Do not move this candidate to data/approved or train until a human "
            "review confirms provenance, privacy, content safety and license scope."
        ),
    }
    (output_dir / "acquisition_report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, default=Path("data/quarantine/tatoeba"))
    parser.add_argument("--archive", type=Path, help="Use an already downloaded official archive")
    args = parser.parse_args()
    result = acquire(args.output_dir, args.archive)
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
