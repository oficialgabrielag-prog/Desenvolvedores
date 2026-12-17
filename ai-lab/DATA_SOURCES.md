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
