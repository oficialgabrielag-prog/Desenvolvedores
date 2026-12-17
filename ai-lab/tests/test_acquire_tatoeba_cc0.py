import bz2
import tarfile

from medlink_brain.acquire_tatoeba_cc0 import acquire


def test_acquisition_keeps_only_portuguese_and_flags_sensitive_samples(tmp_path):
    source = tmp_path / "sentences_CC0.tar.bz2"
    member = tmp_path / "sentences_CC0.csv"
    member.write_text(
        "1\tpor\tBom dia.\t2026-12-12\n"
        "2\teng\tGood morning.\t2026-12-12\n"
        "3\tpor\tBom dia.\t2026-12-12\n"
        "4\tpor\tTenho diabetes.\t2026-12-12\n",
        encoding="utf-8",
    )
    with tarfile.open(source, "w:bz2") as archive:
        archive.add(member, arcname="sentences_CC0.csv")

    report = acquire(tmp_path / "out", source)
    candidate = (tmp_path / "out" / report["candidate_file"]).read_text(encoding="utf-8")

    assert candidate == "Bom dia.\n"
    assert report["portuguese_records"] == 3
    assert report["duplicate_sentences_removed"] == 1
    assert report["flagged_for_manual_review"] == 1
    assert report["training_allowed"] is False
    assert report["rights_confirmed"] is False


def test_plain_bzip2_export_is_supported(tmp_path):
    source = tmp_path / "sentences_CC0.tar.bz2"
    payload = "1\tpor\tOlá.\t2026-12-12\n".encode()
    source.write_bytes(bz2.compress(payload))

    report = acquire(tmp_path / "out", source)
    assert report["unique_candidate_sentences"] == 1
