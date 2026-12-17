# MEDLINK Brain — data source review

Status: source selected for controlled acquisition; no corpus has been downloaded, approved, or used for training yet.

## Initial candidate: Tatoeba Portuguese CC0 sentences

- Source: https://tatoeba.org/en/downloads
- Dataset scope: records from Tatoeba's **Sentences (CC0)** export only, filtered to Portuguese (`por`, ISO 639-3).
- License: CC0 1.0 for the selected CC0 export. Do not mix in the general CC-BY 2.0 FR sentences.
- Expected fields in the CC0 export: sentence ID, language code, text, last-modified date.
- Exclusions: all audio, the general CC-BY export, user/profile metadata, comments, and any records outside the CC0 export.
- Required checks before approval:
  1. Download only the official CC0 export and confirm its exact filename and published checksum, if provided.
  2. Verify the Portuguese language code and inspect the actual file schema before parsing.
  3. Retain source URL, retrieval timestamp, release/export identifier, license URL, and SHA-256.
  4. Deduplicate exact sentences and remove empty, malformed, or non-Portuguese records.
  5. Scan for personal data and sensitive health information; quarantine suspicious samples rather than training on them.
  6. Record final counts, filtering rules, and checksum in a dataset manifest.
  7. Keep raw and processed data outside Git; never commit corpus contents or credentials.
- Attribution: although CC0 does not require attribution, retain source acknowledgement and cite Tatoeba in project documentation.

## Reviewed but not selected for this first corpus

### Tatoeba CC-BY 2.0 FR
Permits reuse with attribution. It is not mixed into the initial corpus because attribution must be preserved for the relevant contributors and sentences.

### OSCAR and HPLT web corpora
Their CC0 statements cover the corpus packaging/metadata/annotations, while the projects state they do not own the underlying extracted web text. The underlying source pages may carry separate rights and terms. These corpora are therefore excluded from this strict first-stage corpus until a defensible source-level rights filter is available.

### Common Crawl
Not selected. Its terms warn that crawled content may be subject to separate rights and terms from the original site owners.

## Training boundary

This is a small general-language bootstrap corpus, not a medical corpus. It cannot teach clinical reasoning, establish medical accuracy, or validate diagnosis or treatment. Medical-domain data requires a separate review of provenance, licensing, privacy, consent, and research/ethics requirements.

## Current state

- Source review: completed for this first candidate.
- Download: not started.
- Dataset manifest: not created.
- Dataset validation: not run.
- Training: not started.
- Model checkpoint: none approved.
