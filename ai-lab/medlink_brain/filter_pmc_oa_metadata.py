"""Audit PMC Open Access article metadata into quarantine; never downloads article text.

Input is JSONL exported from an official PMC metadata route (OA Web Service,
OAI-PMH, E-Utilities, or BioC). Every record remains pending human review.
This tool does not verify copyright ownership or approve training.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
from pathlib import Path
from urllib.parse import urlparse

ALLOWED = {
    "CC0-1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
    "CC-BY-4.0": "https://creativecommons.org/licenses/by/4.0/",
}
PMCID_RE = re.compile(r"^PMC[0-9]+$")
DOI_RE = re.compile(r"^10\.[0-9]{4,9}/\S+$", re.IGNORECASE)
REQUIRED = {
    "pmcid", "article_url", "license_spdx", "license_url",
    "license_statement_verified", "source_level_rights_verified",
    "training_use_permitted", "attribution_statement",
}


def _https_host(value: object, field: str, host: str | None = None) -> bool:
    if not isinstance(value, str):
        return False
    parsed = urlparse(value)
    return (
        parsed.scheme == "https"
        and bool(parsed.netloc)
        and (host is None or parsed.hostname == host)
    )


def classify_record(record: object) -> dict:
    """Return a quarantine decision with explicit reasons; never approve training."""
    if not isinstance(record, dict):
        return {"status": "rejected_metadata", "reasons": ["record_not_object"]}
    missing = sorted(REQUIRED - record.keys())
    reasons: list[str] = []
    if missing:
        reasons.append("missing_fields:" + ",".join(missing))
    pmcid = record.get("pmcid")
    if not isinstance(pmcid, str) or not PMCID_RE.fullmatch(pmcid):
        reasons.append("invalid_pmcid")
    article_url = record.get("article_url")
    if (
        not _https_host(article_url, "article_url", "pmc.ncbi.nlm.nih.gov")
        or not isinstance(article_url, str)
        or not re.search(r"/articles/PMC[0-9]+/?$", urlparse(article_url).path)
        or (isinstance(pmcid, str) and PMCID_RE.fullmatch(pmcid)
            and not urlparse(article_url).path.rstrip("/").endswith("/" + pmcid))
    ):
        reasons.append("article_url_not_matching_official_pmc_article")
    spdx = record.get("license_spdx")
    if not isinstance(spdx, str) or spdx not in ALLOWED:
        reasons.append("license_not_allowlisted")
    elif record.get("license_url") != ALLOWED[spdx]:
        reasons.append("license_url_spdx_mismatch")
    if record.get("license_statement_verified") is not True:
        reasons.append("article_license_statement_not_human_verified")
    if record.get("source_level_rights_verified") is not True:
        reasons.append("underlying_source_rights_not_verified")
    if record.get("training_use_permitted") is not True:
        reasons.append("model_training_permission_not_confirmed")
    attribution = record.get("attribution_statement")
    if spdx == "CC-BY-4.0" and (
        not isinstance(attribution, str) or not attribution.strip()
    ):
        reasons.append("cc_by_attribution_missing")
    if not isinstance(record.get("title", ""), str):
        reasons.append("invalid_title")
    authors = record.get("authors", [])
    if not isinstance(authors, list) or not all(
        isinstance(author, str) and author.strip() for author in authors
    ):
        reasons.append("invalid_authors")
    doi = record.get("doi")
    if doi is not None and (
        not isinstance(doi, str) or not DOI_RE.fullmatch(doi)
    ):
        reasons.append("invalid_doi")
    if record.get("contains_clinical_content") is not True:
        reasons.append("clinical_content_not_confirmed")
    # PMC articles are health-domain content. The existing training manifest
    # gate rejects health_data=true; do not silently weaken that gate here.
    if reasons:
        status = "rejected_or_incomplete"
    else:
        status = "eligible_for_human_review_only"
    return {
        "status": status,
        "pmcid": pmcid if isinstance(pmcid, str) else None,
        "doi": doi if isinstance(doi, str) else None,
        "title": record.get("title", ""),
        "authors": authors if isinstance(authors, list) else [],
        "publisher": record.get("publisher", ""),
        "article_url": article_url,
        "license_spdx": spdx,
        "license_url": record.get("license_url"),
        "attribution_statement": attribution if isinstance(attribution, str) else "",
        "contains_clinical_content": record.get("contains_clinical_content") is True,
        "health_data": True,
        "rights_confirmed": False,
        "training_allowed": False,
        "human_review_required": True,
        "reasons": reasons,
    }


def audit(input_path: Path, output_dir: Path, max_records: int = 500) -> dict:
    if not 1 <= max_records <= 500:
        raise ValueError("max_records must be between 1 and 500")
    if not input_path.is_file():
        raise ValueError(f"input JSONL not found: {input_path}")
    if input_path.stat().st_size > 20 * 1024 * 1024:
        raise ValueError("input JSONL exceeds the 20 MiB safety limit")
    output_dir.mkdir(parents=True, exist_ok=True)
    decisions: list[dict] = []
    with input_path.open("r", encoding="utf-8") as stream:
        for line_number, line in enumerate(stream, start=1):
            if len(decisions) >= max_records:
                break
            if len(line.encode("utf-8")) > 64 * 1024:
                decisions.append({
                    "status": "rejected_metadata",
                    "reasons": ["line_exceeds_64_KiB"],
                    "input_line": line_number,
                })
                continue
            if not line.strip():
                continue
            try:
                record = json.loads(line)
            except json.JSONDecodeError:
                decisions.append({
                    "status": "rejected_metadata",
                    "reasons": ["invalid_json"],
                    "input_line": line_number,
                })
                continue
            decision = classify_record(record)
            decision["input_line"] = line_number
            decisions.append(decision)

    eligible = [item for item in decisions if item["status"] == "eligible_for_human_review_only"]
    review_path = output_dir / "pmc_review_queue.jsonl"
    with review_path.open("w", encoding="utf-8") as stream:
        for item in decisions:
            stream.write(json.dumps(item, ensure_ascii=False) + "\n")
    report = {
        "source": "PubMed Central Open Access article metadata",
        "input_max_bytes": 20 * 1024 * 1024,
        "max_line_bytes": 64 * 1024,
        "input_sha256": hashlib.sha256(input_path.read_bytes()).hexdigest(),
        "records_audited": len(decisions),
        "eligible_for_human_review_only": len(eligible),
        "rejected_or_incomplete": len(decisions) - len(eligible),
        "max_records": max_records,
        "review_queue": str(review_path),
        "status": "metadata_audit_only_not_approved",
        "rights_confirmed": False,
        "training_allowed": False,
        "human_review_required": True,
        "corpus_text_downloaded": False,
        "limitations": [
            "Input must come from an official PMC metadata route; this script does not fetch article text.",
            "License metadata is not proof of copyright ownership or source-level rights.",
            "Every eligible record still requires a human check of the article's full license statement and underlying rights.",
            "CC BY records require complete attribution.",
            "Clinical content is marked health_data=true; the existing MEDLINK training validator currently blocks health_data=true.",
            "No record is moved to data/approved and no training manifest is created.",
        ],
    }
    (output_dir / "pmc_audit_report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True, help="Official PMC metadata JSONL")
    parser.add_argument("--output-dir", type=Path, default=Path("data/quarantine/pmc"))
    parser.add_argument("--max-records", type=int, default=500)
    args = parser.parse_args()
    print(json.dumps(audit(args.input, args.output_dir, args.max_records), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
