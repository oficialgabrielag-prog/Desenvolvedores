## Additional Portuguese corpus candidate — Pessoana (review required)

- Dataset: https://huggingface.co/datasets/vreabernardo/pessoana
- Described as 84 public-domain works of Portuguese and Brazilian classic literature; Portuguese (pt), pre-1990 orthography; prose and poetry.
- Dataset card reports 19,161,545 characters total, with document-level train/validation/test splits, and 582,428 rows / 39.5 MB on the dataset listing.
- Dataset card states the compilation is distributed under CC BY-SA 4.0 and asks for attribution to Projecto Adamastor and original authors. The underlying works are described as public domain by age.
- Potentially useful for a small character/byte-level Portuguese language-model experiment, but literary and historically biased; it is not contemporary Angolan Portuguese and is not medical knowledge.
- Status: candidate only. Not downloaded, not approved, not in training. Before acquisition/training, retain the exact revision SHA, inspect metadata and source attributions, and assess CC BY-SA 4.0 implications for model weights and intended deployment.

## Acquisition result — 18 December 2026

The user supplied the official `sentences_CC0.tar.bz2` archive. The archive was successfully opened as bzip2-compressed tar and its only member, `sentences_CC0.csv`, was read as UTF-8 TSV with fields: sentence ID, language code, text, last-modified timestamp.

- Archive size: 7,965,115 bytes.
- Archive SHA-256: `ae6e37fc11f0a3ca98905f83c610a7006fa4d3ba22f012fc72cabc190a411b9f`.
- Total rows parsed: 562,333.
- Portuguese (`por`) rows: **17**.
- Unique Portuguese candidate sentences after deduplication: 16.
- Portuguese sentences flagged for manual review: 1 (health-term heuristic; the phrase uses “vírus” metaphorically and needs human assessment).
- Malformed rows: 0; invalid UTF-8 rows: 0; empty Portuguese rows: 0; duplicate Portuguese rows: 0.
- Candidate SHA-256: `0855d0cd51f27a48be8cd3df550413b55472d38b0a6585b01f36bc23a7f8a660`.
- Review queue SHA-256: `f0d7155996f9da0425107eab60c03cb7b5cbff72d3b558b03c39db72eb51ef9d`.
- Local acquisition bundle: `medlink_tatoeba_acquisition_2026-12-18.zip` (candidate, review queue, report, pending manifest, README). Raw corpus and candidate text are not committed to Git.

**Decision: not suitable for training.** Sixteen unflagged sentences are far too little text for the MEDLINK Brain model. The manifest remains `pending_human_review`, `rights_confirmed=false`, and `training_allowed=false`. Automated screening is not human approval, and this general-language sample is not medical knowledge. Do not train on it.

Next: source additional Portuguese corpora with clearly documented rights for the underlying texts and model-training use; inspect per-document/source licenses where applicable; only then build a larger reviewed dataset. Keep all raw corpora outside Git.

# MEDLINK Brain — data source review

Status: source reviewed; acquisition tooling committed; no corpus has been downloaded, approved, or used for training yet.

## Initial candidate: Tatoeba Portuguese CC0 sentences

- Source: https://tatoeba.org/en/downloads
- Official export directory: https://downloads.tatoeba.org/exports/
- Exact export: `sentences_CC0.tar.bz2` (the export directory listed a 12-Dec-2026 build when checked).
- Dataset scope: records from the **Sentences (CC0)** export only, filtered to Portuguese (`por`, ISO 639-3).
- License: CC0 1.0 Universal for records actually included in the CC0 export. Do not mix in the general CC-BY 2.0 FR sentences.
- Important scope condition: Tatoeba's CC0 contribution rules say CC0 is currently available only for original sentences created by contributors; translations and audio are not automatically covered by CC0.
- Expected fields: sentence ID, language code, text, last-modified date.
- Exclusions: all audio, the general CC-BY export, user/profile metadata, comments, and records outside the CC0 export.
- License references:
  - https://creativecommons.org/publicdomain/zero/1.0/
  - https://en.wiki.tatoeba.org/articles/show/cc0-contributions
- Acquisition implementation: `medlink_brain/acquire_tatoeba_cc0.py`.
- Tests: `tests/test_acquire_tatoeba_cc0.py`.

## Required checks before approval

1. Download only the official CC0 export and record the archive SHA-256.
2. Verify the Portuguese language code and inspect the actual file schema before parsing.
3. Retain source URL, retrieval timestamp, release/export identifier, license URL, and SHA-256.
4. Deduplicate exact sentences and remove empty or malformed records.
5. Run conservative automated flags for email addresses, URLs, phone-like strings, and health-related terms. These flags only identify samples for manual review; a clean result does not prove absence of personal or health information.
6. Manually review the entire candidate corpus for personal data, sensitive health content, unsafe content, and provenance concerns. Quarantine suspicious samples.
7. Record final counts, filtering rules, reviewer, review date, and checksum in a dataset manifest.
8. Keep raw and processed data outside Git; never commit corpus contents or credentials.
9. Only after documented human approval may a manifest be marked approved and the corpus moved to `data/approved/`.

## Reviewed but not selected for this first corpus

### Tatoeba CC-BY 2.0 FR
Permits reuse with attribution. It is not mixed into the initial corpus because attribution must be preserved for the relevant contributors and sentences.

### OSCAR and HPLT web corpora
Their CC0 statements cover the corpus packaging/metadata/annotations, while the projects state they do not own the underlying extracted web text. The underlying source pages may carry separate rights and terms. These corpora are excluded until a defensible source-level rights filter is available.

### Common Crawl
Not selected. Its terms warn that crawled content may be subject to separate rights and terms from the original site owners.

## Training boundary

This is a small general-language bootstrap corpus, not a medical corpus. It cannot teach clinical reasoning, establish medical accuracy, or validate diagnosis or treatment. Medical-domain data requires a separate review of provenance, licensing, privacy, consent, and research/ethics requirements.

## Current state

- Source review: completed for this first candidate.
- Acquisition script and tests: committed; execution still pending.
- Download: not completed in this environment.
- Candidate corpus: not created.
- Dataset manifest: not created.
- Human review: not started.
- Dataset validation: not run.
- Training: not started.
- Model checkpoint: none approved.
