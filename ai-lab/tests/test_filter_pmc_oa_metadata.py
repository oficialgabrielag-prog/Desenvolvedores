import json

import pytest

from medlink_brain.filter_pmc_oa_metadata import audit, classify_record


def valid_record(**changes):
    record = {
        "pmcid": "PMC1234567",
        "doi": "10.1234/example.2026",
        "title": "A clinical research article",
        "authors": ["Author One", "Author Two"],
        "publisher": "Example Publisher",
        "article_url": "https://pmc.ncbi.nlm.nih.gov/articles/PMC1234567/",
        "license_spdx": "CC-BY-4.0",
        "license_url": "https://creativecommons.org/licenses/by/4.0/",
        "license_statement_verified": True,
        "source_level_rights_verified": True,
        "training_use_permitted": True,
        "attribution_statement": "Author One et al., Example Publisher, DOI: 10.1234/example.2026",
        "contains_clinical_content": True,
    }
    record.update(changes)
    return record


def test_cc_by_article_is_only_eligible_for_human_review():
    result = classify_record(valid_record())
    assert result["status"] == "eligible_for_human_review_only"
    assert result["rights_confirmed"] is False
    assert result["training_allowed"] is False
    assert result["health_data"] is True


def test_cc0_article_can_be_candidate_without_attribution():
    result = classify_record(valid_record(
        license_spdx="CC0-1.0",
        license_url="https://creativecommons.org/publicdomain/zero/1.0/",
        attribution_statement="",
    ))
    assert result["status"] == "eligible_for_human_review_only"


@pytest.mark.parametrize("license_spdx", ["CC-BY-SA-4.0", "CC-BY-NC-4.0", "ODC-By-1.0", ""])
def test_rejects_non_allowlisted_licenses(license_spdx):
    result = classify_record(valid_record(license_spdx=license_spdx))
    assert result["status"] == "rejected_or_incomplete"
    assert "license_not_allowlisted" in result["reasons"]


def test_rejects_license_url_mismatch():
    result = classify_record(valid_record(license_url="https://example.org/license"))
    assert "license_url_spdx_mismatch" in result["reasons"]


def test_rejects_unverified_rights_and_training_permission():
    result = classify_record(valid_record(
        license_statement_verified=False,
        source_level_rights_verified=False,
        training_use_permitted=False,
    ))
    assert "article_license_statement_not_human_verified" in result["reasons"]
    assert "underlying_source_rights_not_verified" in result["reasons"]
    assert "model_training_permission_not_confirmed" in result["reasons"]


def test_rejects_wrong_article_host_or_pmcid_mismatch():
    result = classify_record(valid_record(
        article_url="https://example.org/articles/PMC1234567/"
    ))
    assert "article_url_not_matching_official_pmc_article" in result["reasons"]


def test_rejects_missing_cc_by_attribution():
    result = classify_record(valid_record(attribution_statement=""))
    assert "cc_by_attribution_missing" in result["reasons"]


def test_rejects_missing_clinical_scope_and_bad_authors():
    result = classify_record(valid_record(
        contains_clinical_content=False,
        authors="not-a-list",
    ))
    assert "clinical_content_not_confirmed" in result["reasons"]
    assert "invalid_authors" in result["reasons"]


def test_audit_writes_only_quarantine_metadata(tmp_path):
    source = tmp_path / "input.jsonl"
    source.write_text(
        json.dumps(valid_record()) + "\n" + json.dumps(valid_record(
            pmcid="PMC7654321",
            license_spdx="CC-BY-SA-4.0",
        )) + "\n",
        encoding="utf-8",
    )
    out = tmp_path / "quarantine"
    report = audit(source, out, max_records=10)
    assert report["records_audited"] == 2
    assert report["eligible_for_human_review_only"] == 1
    assert report["training_allowed"] is False
    assert report["corpus_text_downloaded"] is False
    queue = (out / "pmc_review_queue.jsonl").read_text(encoding="utf-8")
    assert "PMC1234567" in queue
    assert "PMC7654321" in queue
    assert (out / "pmc_audit_report.json").exists()


def test_invalid_json_is_recorded_and_limits_are_bounded(tmp_path):
    source = tmp_path / "bad.jsonl"
    source.write_text("{bad json}\n", encoding="utf-8")
    report = audit(source, tmp_path / "out")
    assert report["rejected_or_incomplete"] == 1
    with pytest.raises(ValueError):
        audit(source, tmp_path / "out2", max_records=501)


def test_input_missing_fails_closed(tmp_path):
    with pytest.raises(ValueError, match="not found"):
        audit(tmp_path / "missing.jsonl", tmp_path / "out")


def test_rejects_malformed_license_type_without_crashing():
    result = classify_record(valid_record(license_spdx=["CC-BY-4.0"]))
    assert result["status"] == "rejected_or_incomplete"
    assert "license_not_allowlisted" in result["reasons"]
