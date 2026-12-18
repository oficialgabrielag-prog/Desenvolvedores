## Bounded Portuguese-PD acquisition tooling — 18 December 2026

- Pinned dataset revision: `d8d45f37105a975b84ad8fe49a0d574a552178c8`.
- Pinned source tree: https://huggingface.co/datasets/PleIAs/Portuguese-PD/tree/d8d45f37105a975b84ad8fe49a0d574a552178c8
- Dataset card claim: 7,840 titles / 672,197,538 words; works published before 1884; publisher states the collection is public domain and intended for model training. This is a publisher claim, not an independent legal opinion.
- Repository currently lists multiple Parquet shards totalling about 3.32 GB. The viewer preview reports a dataset generation failure, so full Parquet loading is not confirmed.
- Acquisition implementation: `medlink_brain/acquire_portuguese_pd_sample.py`.
- Tests: `tests/test_acquire_portuguese_pd_sample.py`.
- The script uses the Hugging Face dataset viewer rows endpoint, not the multi-gigabyte Parquet files. Hard caps: 500 rows and 2,000,000 UTF-8 text bytes per run; defaults are 100 rows and 2,000,000 bytes.
- Outputs go to `data/quarantine/portuguese_pd/`: candidate text, flagged review queue, source metadata, and acquisition report. Nothing is placed under `data/approved/`.
- The Portuguese-language heuristic is intentionally conservative and imperfect; it can miss Portuguese text and include other languages. Automated flags do not establish that data is free of personal/health information.
- **Current status: tooling committed; real acquisition not yet confirmed.** The Hugging Face viewer has shown a Parquet generation failure in its public preview. If the rows endpoint returns an error, the script fails closed and produces no fabricated sample. Do not work around this by downloading all shards.
- Rights status remains pending human/source-level review. No training is permitted from this candidate at this stage.

## Additional corpus review — 18 December 2026

### Portuguese Public Domain (Portuguese-PD) — strongest current candidate, still pending validation

- Dataset: https://huggingface.co/datasets/PleIAs/Portuguese-PD
- Dataset card reports 7,840 titles and approximately 672,197,538 words, assembled from Internet Archive and European national-library / cultural-heritage sources.
- The collection states that it retained titles published before 1884 and asserts that the collection is in the public domain in all regions. It explicitly targets use in language-model training and republication.
- Important limitations: historical Portuguese, not representative of contemporary Angolan Portuguese; likely spelling, vocabulary, OCR and domain biases. The Hugging Face dataset viewer currently reports a Parquet/schema/row-group generation error, so successful loading through that viewer is not confirmed.
- Rights caveat: the public-domain assertion is the dataset publisher's statement, not an independent legal opinion. Preserve the exact dataset revision and source-level provenance; review the applicability of the underlying works' copyright status before production use.
- Decision: **candidate only; not downloaded, not approved, not used for training**. A small, bounded acquisition/inspection is the next technical step, subject to storage and compute limits.

### Other sources checked in this review

- Pessoana: 84 Portuguese/Brazilian classic works; CC BY-SA 4.0; attribution required; historical literary bias. Candidate only, not downloaded or approved. Review implications for derived weights and deployment before use.
- Jabuticaba: dataset card reports about 669 GB / 139 billion tokens and CC BY-SA 4.0, with gated access. It aggregates many source corpora and domains; its card describes commercial intent but lists source datasets with their own licenses. Do not treat the compilation license or commercial-use statement as automatic clearance of every underlying source. Not selected for acquisition.
- Carolina: large contemporary Brazilian Portuguese corpus, but its official terms say documents have multiple source licenses and must be assessed individually; its corpus header is CC BY-NC-SA 4.0. Not approved as a whole-corpus training source.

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


## Real Portuguese-PD acquisition attempt — 18 December 2026

- Workflow: `.github/workflows/medlink-portuguese-pd-acquisition.yml`.
- Workflow run: https://github.com/oficialgabrielag-prog/Desenvolvedores/actions/runs/50236596889 (run ID `50236596889`).
- Attempt limits: 100 rows maximum and 2,000,000 UTF-8 text bytes maximum; CPU runner only; no GPU, no model training.
- Result: **failed closed; zero rows acquired**. The Hugging Face dataset viewer `/rows` endpoint returned HTTP 501. The workflow retained only the failure report and technical logs as a short-lived audit artifact; it did not upload text, row metadata, or source documents.
- Public viewer diagnostic: https://huggingface.co/datasets/PleIAs/Portuguese-PD/viewer reports a `CastError` due to Parquet schema mismatch (including `int32`/ `int64` field differences and additional/missing columns) and a first row group of 1,121,326,835 bytes, exceeding the viewer's 300,000,000-byte row-group limit.
- No Parquet shard was downloaded as a workaround. No files were placed in `data/approved/`; `rights_confirmed=false` and `training_allowed=false` remain unchanged.
- Decision: keep Portuguese-PD blocked until the publisher fixes the Parquet schema/row-group layout or a separately reviewed, bounded retrieval method becomes available. Do not treat the failed attempt as a dataset acquisition or training milestone.


## Alternative Portuguese corpus — Pessoana bounded acquisition

- Dataset: https://huggingface.co/datasets/vreabernardo/pessoana
- Dataset card reports 84 public-domain Portuguese and Brazilian classic works, 582,428 rows and approximately 39.5 MB. The publisher distributes the compilation under CC BY-SA 4.0 and requests attribution to Projecto Adamastor and original authors. These are publisher statements, not independent legal clearance.
- The corpus is historical/literary Portuguese with pre-1990 orthography; it is not representative of contemporary Angolan Portuguese and is not medical knowledge.
- CC BY-SA 4.0 ShareAlike implications for trained weights, redistribution and deployment require legal review before any training or release.
- Acquisition tooling: `medlink_brain/acquire_pessoana_sample.py`; tests: `tests/test_acquire_pessoana_sample.py`; workflow: `.github/workflows/medlink-pessoana-acquisition.yml`.
- Limits: at most 100 rows and 2,000,000 UTF-8 text bytes; CPU-only; no model training. Data are written only to the ephemeral runner's quarantine directory. The GitHub artifact contains only the audit report and logs, never corpus text.
- The script discovers the dataset split, records the current Hub revision, computes hashes, flags potential email/URL/phone/health terms, and sets `rights_confirmed=false` and `training_allowed=false`.
- **Status at implementation:** workflow and tests committed; actual acquisition result pending CI run. No Pessoana text has yet been approved or used for training.


### Bounded Pessoana acquisition result — 18 December 2026

- Workflow run: https://github.com/oficialgabrielag-prog/Desenvolvedores/actions/runs/50237314440 (completed successfully).
- Dataset revision recorded by the acquisition: `be88e5f33b4908d328017df3025b3908bc8b327c`.
- Viewer split: `default/train`; viewer reports 245,680 rows in this split.
- Inspected 100 rows under the 2,000,000-byte cap; 20,895 UTF-8 text bytes were processed.
- 63 candidate text documents extracted; 0 were flagged by the limited automated email/URL/phone/health-term patterns; 37 rows had no recognized non-empty text field and were skipped.
- Candidate SHA-256: `68d7dd32fe56fd3d20b16019099dcdd1bd0e74c1d069bc619fb6fe54686402a`.
- Review queue SHA-256: `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` (empty; this does not establish privacy or safety).
- Audit artifact: `medlink-pessoana-audit`, 3-day retention. It contains only the report and logs; no corpus text or source metadata was uploaded.
- Decision: **successful bounded acquisition, but not approved**. The sample is small and historical; zero automated flags is not human review. The CC BY-SA 4.0 obligations, underlying-work provenance, personal-data risks and ShareAlike implications remain to be reviewed. `rights_confirmed=false`, `training_allowed=false`; no training has started.
- Follow-up CI style fixes: `medlink_brain/acquire_pessoana_sample.py` updated to satisfy Ruff; verification run pending.


## Additional Portuguese corpus source review — 18 December 2026

### Aurora-PT — not approved for MEDLINK use
- Dataset card reports approximately 855 GB of uncompressed Portuguese text and 331 billion GPT-2 tokens, in PT-BR and PT-PT.
- License is CC BY-NC-SA 4.0; the publisher explicitly states that commercial product development/use is not permitted. This is not suitable for MEDLINK deployment without a separate, valid non-commercial use assessment and rights review.
- The dataset aggregates nine upstream corpora and states that users remain responsible for ensuring their use complies with applicable rights and licenses. Its large size is also far beyond current infrastructure.
- Source: https://huggingface.co/datasets/Itau-Unibanco/Aurora-PT

### Corpus do Português — Angola-relevant, access restricted
- The web corpus reports coverage for Angola, Brazil, Portugal and Mozambique, including approximately 38.6 million words from Angola.
- The available library description says access is primarily intended for research and subject to its access terms. No training permission has been established for MEDLINK.
- Decision: do not acquire or train until the corpus provider confirms explicit model-training rights and access conditions.
- Sources: https://www.corpusdoportugues.org/web-dial/help/texts.asp and the University of Virginia Library description.

### Mozilla Common Voice Portuguese — separate ASR track only
- Current listing surfaced for release 27.0 (17 September 2026) declares CC0-1.0 and reports 198,059 clips / 230.38 hours, derived from 43,840 sentences. The listing reports pt-BR and pt-PT categories; it does not identify an Angola-specific category.
- The Mozilla documentation states that Common Voice is a speech dataset, that each item contains audio plus transcript, and that language releases are CC0 unless the dataset-specific card says otherwise. Its intended use is speech-recognition/ASR, not general next-token text pretraining.
- The Portuguese release card also says not to attempt speaker identification and forbids re-hosting/re-sharing. Do not copy the corpus into MEDLINK storage or redistribute it. Any ASR pilot must respect the Data Collective access rules and separately review whether model-training and derived-weight use are permitted.
- Decision: not eligible for the MEDLINK Brain general-text corpus. Keep as a possible separate ASR research lead only; no audio or transcripts were acquired.
- Sources: https://mozilladatacollective.com/datasets/cmu5wui2w00e8nq07idithpm6 and https://common-voice.github.io/common-voice-docs/en/datasets/


### Current decision
Pessoana remains the only successfully sampled candidate in this workstream, but its 100-row sample is only 20,895 bytes and cannot train the model meaningfully. Its CC BY-SA 4.0 obligations and source-level provenance remain pending human/legal review. The Tatoeba CC0 Portuguese sample remains too small (16 unique unflagged sentences). **No corpus is approved for training.**


## Strict CC0 / CC BY candidate screening — 18 December 2026

Policy applied: only CC0 or Creative Commons Attribution (CC BY) sources with an explicit, defensible basis for model-training use may advance. A repository-level license badge is not sufficient when a dataset aggregates documents from upstream sources with different rights. ODC-By is not treated as CC BY for this project.

### Candidates requiring source-level review

- **LegalPT (eduagarcia/LegalPT)** — its dataset card declares CC BY 4.0 and a text-generation task, and describes six component corpora. The collection includes Brazilian and European legal material, parliamentary transcripts and court decisions. Before any acquisition, inspect the license and provenance of each component, confirm that the CC BY declaration covers the actual text rather than only packaging, and assess personal-data exposure in published decisions. Brazilian legal-domain text is not a substitute for contemporary Angolan Portuguese. Source: https://huggingface.co/datasets/eduagarcia/LegalPT
- **PT-BR Academic Corpus (dataseek/ptbr-academic)** — its listing declares CC BY 4.0 and describes a pretraining corpus built from CAPES theses and SciELO abstracts/books. This is a possible academic-domain candidate, not an approved corpus. Verify the rights of the underlying theses and individual SciELO works, attribution requirements, redistribution terms, and privacy risks before sampling. It is Brazilian Portuguese, not Angolan Portuguese. Source: https://huggingface.co/datasets/dataseek/ptbr-academic
- **PT-BR SciELO Articles (dataseek/ptbr-scielo)** — the dataset card declares CC BY 4.0 and a pretraining purpose. Individual articles may carry their own article-level license and attribution conditions; verify the actual records and source rights before acquisition. Scientific content also requires screening for personal and sensitive health information. Source: https://huggingface.co/datasets/dataseek/ptbr-scielo

### Excluded from the strict policy

- **Corpus PT-BR v1** — declares ODC-By 1.0, not CC0 or CC BY. It is also a mixed real/synthetic compilation whose synthetic subset may carry upstream model-output terms. Not selected under the approved policy. Source: https://huggingface.co/datasets/BrunoN-Dev/corpus-ptbr-v1
- **Carolina** — its documentation describes multiple document-level licenses and a CC BY-NC-SA 4.0 corpus header. Not eligible as a whole-corpus source. Source: https://corpuscarolina.ime.usp.br/en/docs
- **GigaVerbo-Text-Filter** — its own source list combines OSCAR CC0, Legal Portuguese CC BY 4.0, and other non-compatible licenses. A mixed-source aggregate cannot be approved as a whole without isolating and verifying eligible records and upstream rights. Source: https://huggingface.co/datasets/TucanoBR/GigaVerbo-Text-Filter
- **Corpus do Português** — includes Angola-relevant material, but the surfaced access terms are research-oriented and no explicit MEDLINK model-training permission has been established. Do not acquire until the provider confirms the rights in writing.

### Decision and next gate

No new corpus was acquired or approved in this screening. The LegalPT and PT-BR academic/SciELO collections are leads for source-level rights review only; their dataset-card license labels do not by themselves authorize every record. No training is permitted. Priority remains finding a source with contemporary Angolan or African Portuguese and explicit CC0/CC BY training rights. Any future bounded sample must remain in quarantine, preserve exact revision and source metadata, apply privacy/health screening, and undergo human review before a manifest can be approved.


## Strict training-license gate implemented — 18 December 2026

The validator now allows only these SPDX identifiers for the current training phase:

- `CC0-1.0`
- `CC-BY-4.0`

The manifest's license URL must match the official Creative Commons URI for the declared SPDX identifier.

A dataset manifest must additionally prove all of the following before a training command can use it:

- `rights_confirmed=true`;
- `source_level_rights_verified=true`, covering the underlying documents and not merely the aggregate's README or repository badge;
- `training_use_permitted=true`, supported by an HTTPS evidence URL;
- `personal_data=false` and `health_data=false`;
- `review_status=approved` after human review;
- a non-empty `attribution_statement` whenever the license is CC BY 4.0;
- a corpus stored under `data/approved/` whose SHA-256 matches the manifest.

CC BY-SA, CC BY-NC, ODC-By, and unknown identifiers are rejected by the code gate. This is an allowlist, not a conclusion that every CC0 or CC BY-labelled repository is automatically safe: underlying work rights, privacy, source terms, attribution, and explicit model-training permission still need to be verified.

### Disposition of recently screened candidates

- **LegalPT:** no whole-corpus acquisition or training. Its six upstream corpora require source-by-source rights review; the aggregate's license metadata is not sufficient to clear every source.
- **PT-BR Academic Corpus:** not approved. The dataset combines CAPES theses/dissertations and SciELO abstracts/books. Source-level and document-level training rights must be established before acquisition.
- **PT-BR SciELO Articles:** not approved as a whole. The dataset publisher notes that individual articles may use CC BY-NC variants; any future use must filter and verify eligible article-level licenses and preserve DOI attribution. No source text was acquired in this screening step.

No new corpus has been approved and no MEDLINK Brain training was started by this change.


## Angola and African Portuguese source leads — 18 December 2026

### PALMA — priority candidate for permission request, not approved
- The PALMA corpora cover contemporary urban varieties of Portuguese spoken in Angola, Mozambique, and São Tomé and Príncipe. The project reports 1,090,280 tokens overall, with each national subcorpus around 320,000–380,000 tokens.
- The data consist of transcribed speech with sociolinguistic metadata and POS/lemma annotations; access is listed through the CQPweb platform.
- The registered right holders are the Center of Linguistics at the University of Lisbon (CLUL), including Amália Mendes and Tjerk Hagemeijer. The available registry and paper metadata do not establish a public CC0 or CC BY 4.0 licence for model training.
- Decision: do not scrape, export, download, or train on PALMA yet. Contact the right holders and obtain written permission that explicitly covers machine-learning pretraining/fine-tuning, processing and storage, evaluation, derivative model weights, commercial/non-commercial use, and redistribution/deployment. Record any limits and attribution obligations before reconsidering the source.
- Sources: https://www.islrn.org/resources/315-850-357-921-5/ and https://aclanthology.org/2022.lrec-1.539/

### Spoken Portuguese Corpus — useful research lead, not a training corpus
- The catalogue describes 86 recordings, 8h44m and 153,588 tokens across Portuguese varieties, including five recordings from each of Angola, Cape Verde, Guinea-Bissau, Mozambique and São Tomé and Príncipe.
- This is a small, historical spoken-language resource (recordings span 1970–2001). The accessible catalogues do not establish a CC0 or CC BY 4.0 model-training licence for MEDLINK.
- Decision: no acquisition or training until the right holder provides written terms. Even with permission, it is a small auxiliary evaluation/domain resource, not enough to train the MEDLINK Brain.
- Sources: https://catalog.elra.info/en-us/repository/browse/ELRA-S0345/ and https://www.islrn.org/resources/969-074-010-182-2/

### Data collection fallback — MEDLINK-owned consented corpus
If suitable public rights cannot be obtained, prepare a future consent-based Angolan Portuguese collection with:
- clear participant information and consent for recording/transcription and ML training;
- explicit rights to store, transform, train, evaluate, and deploy model weights;
- optional separate consent for public redistribution of the original text/audio (not assumed from training consent);
- data minimization, pseudonymization, withdrawal rules, and restricted access;
- contributor attribution choice and documented licence grant;
- a separate review process for clinical conversations, which must not be collected as ordinary language data.

No participant data should be collected in this phase. No licence or corpus approval is implied by this plan.


## New African Portuguese and CC BY 4.0 source screening — 18 December 2026

### LINGUA PATRIA Open Subset v1.0 — promising, but not approved
- Dataset: https://huggingface.co/datasets/kurukanpublishing/lingua-patria
- The dataset card describes 77 aligned segments with approximately 20,072 Portuguese words, extracted from *The Patrimonial Revolution: Public Goods & Africa's Third Independence* (Armand Salouo, 2026).
- The card declares CC BY 4.0 for the corpus text, CC0 1.0 for metadata/schemas, and Apache 2.0 for evaluation code. It states that Kurukan Publishing holds the full intellectual-property rights over the source texts and grants the listed license terms.
- This is a narrow governance/anti-corruption domain corpus, not contemporary Angolan conversational Portuguese and not medical content. Its small size is unsuitable as a meaningful pretraining corpus; it may be useful later as a tiny, attributed evaluation/domain sample if the exact source revision and rights are confirmed.
- The dataset card's full 80,000-word corpus is separately CC BY-NC 4.0. **Do not use that full corpus**; only the 77-segment open subset is declared CC BY 4.0.
- Before any acquisition or training, confirm with the publisher that the 77-segment subset's CC BY 4.0 grant applies to all Portuguese source text and translations, retain the exact revision and attribution, and confirm there are no additional restrictions affecting model-weight use. The license allows broad reuse subject to attribution, but the publisher's rights statement has not been independently verified.
- Contact listed by the publisher: editor@cmpublishing.online.
- Decision: **lead for rights confirmation only; not acquired, not approved, not used for training**.
- Source details: https://huggingface.co/datasets/kurukanpublishing/lingua-patria and https://doi.org/10.5281/zenodo.20578745

### ClassiCC-PT — rejected as a whole-corpus source
- Dataset: https://huggingface.co/datasets/ClassiCC-Corpus/ClassiCC-PT
- The dataset listing reports approximately 97 million rows and Common Crawl-derived text, with URLs retained. The inspected sample includes material from Angolan web domains, but the dataset does not establish CC0/CC BY rights for each underlying page.
- Common Crawl capture and a dataset's model-training purpose do not grant copyright permission over each source page. No eligible source-level license filter was established in this review.
- Decision: **do not acquire or train on the aggregate**. Reconsider only if a future version provides defensible source-level rights metadata and filters that can be independently audited.

### semfence/ptbr-sentences — rejected pending provenance and output-rights review
- Dataset: https://huggingface.co/datasets/semfence/ptbr-sentences
- The card declares CC BY 4.0 for the aggregate and reports about 9,940 training rows. Its visible metadata mixes Common Voice sentence-collector material marked CC0, generated examples attributed to Qwen/Qwen3-8B, and template rows.
- The aggregate license does not by itself establish rights to every generated or upstream item, nor settle the terms applicable to generated outputs from the named model.
- It is Brazilian Portuguese, very small, and not a source of Angolan or medical language.
- Decision: **not approved**. Do not use until the publisher documents row-level provenance, rights for generated text, and the exact scope of the CC BY 4.0 grant.

### Updated decision
- No new data were downloaded or added to the repository in this review.
- LINGUA PATRIA is the only new lead worth contacting because its card identifies a named rights holder and declares a specific CC BY 4.0 open subset. Its size and subject matter make it auxiliary, not a core MEDLINK Brain corpus.
- ClassiCC-PT and semfence/ptbr-sentences remain blocked for the reasons above.
- The training allowlist and manifest gate are unchanged. No corpus is newly approved, and no training was started.


## Medical-language corpus screening — 18 December 2026

### PubMed Central Open Access Subset / Common Pile PubMed — conditional candidate, not approved
- Official PMC Open Access Subset: https://pmc.ncbi.nlm.nih.gov/tools/openftlist/
- Dataset mirror/index: https://huggingface.co/datasets/common-pile/pubmed
- The Common Pile PubMed card reports 4,068,867 documents (158.9 GB) and per-document license metadata. It includes CC BY, CC0 and CC BY-SA sources. The card itself warns that license metadata can be inaccurate or "laundered"; therefore the aggregate is not approved as a whole.
- Candidate filtering must retain only documents whose individual article record and full-text license statement independently confirm CC0-1.0 or CC-BY-4.0. Reject CC BY-SA, CC BY-NC, custom, missing, conflicting or unverifiable licenses. Preserve PMCID/DOI, publisher, article title, authors, license URL, revision/date and attribution for each item.
- NCBI states that license terms vary by article and that bulk retrieval must use only PMC Cloud Service, PMC OAI-PMH, E-Utilities or BioC; scraping article pages is prohibited. NCBI does not own the article copyright and users are responsible for checking each rights holder's terms.
- The Common Pile card explicitly cautions that incorrect license metadata can occur. A card-level label or metadata field alone is not sufficient evidence.
- Decision: **conditional research lead only**. No bulk download, no corpus import, and no training performed. First build an auditable per-article allowlist and validate a tiny sample against the official PMC license statements.

### Texto Clínico Brasileiro (LABDAPS) — mixed-source dataset, not approved as a whole
- Dataset: https://huggingface.co/datasets/LABDAPS/texto-clinico-brasileiro
- The dataset card declares several different source licenses and documents provenance by record. Its components include MedPT (no source license declared), ChatBulario (CC BY 4.0), LusoClin (CC BY-SA 4.0), and MultiClinSum Portuguese (CC BY 4.0, translated from English), among others.
- Do not ingest the aggregate or trust its top-level license tags as a single grant. A future isolated extraction may consider only records whose source is explicitly identified as CC BY 4.0 or CC0, after confirming the original source license, the rights for translations/derivatives, attribution and any applicable dataset terms. Exclude MedPT, LusoClin, and all rows with missing, conflicting or non-allowlisted rights.
- The card's own note says the dataset has no single license and that the LusoClin-derived annotation rows retain ShareAlike obligations. It is Brazilian/European Portuguese, not Angolan Portuguese. Clinical notes and QA require clinical review before use in safety evaluation.
- Decision: **do not acquire or train on the aggregate**. Keep as a candidate for narrowly filtered, source-level review only.

### Open-Patients — rejected under current MEDLINK license policy
- Dataset: https://huggingface.co/datasets/ncbi/Open-Patients
- Its published license is CC BY-SA 4.0 and its own license file explains that it aggregates sources with different rights, including PMC-Patients under CC BY-SA and TREC sources whose licenses are not specified in the card.
- Decision: **blocked**. Do not use under the current CC0/CC BY 4.0-only policy.

### Clinical safety and privacy gate
- Openly readable clinical text is not automatically suitable for model training. Before any future acquisition, verify the source license, source-level rights, personal-data status, consent/ethics conditions, de-identification quality, provenance, and whether model training and derivative weights are permitted.
- Do not use identifiable patient records, private clinical notes, or credentialed/restricted datasets without the required authorization, ethics review, and data-use agreement.
- Research corpora and synthetic notes are not clinical ground truth. Any MEDLINK clinical feature must be evaluated separately by qualified clinicians against defined tasks and safety criteria.

### Updated disposition
- No medical corpus was downloaded or added to GitHub in this review.
- PMC is a conditional route for a carefully audited CC0/CC BY article subset, not a blanket license for the whole archive.
- The LABDAPS Portuguese clinical dataset is mixed-license and may only be reconsidered at record/source level; it is not approved as a whole.
- Open-Patients is blocked by the current license policy.
- The training manifest gate remains unchanged. No source was newly approved and no training was started.


## PMC Open Access per-article metadata audit filter — 18 December 2026

- Implementation: `medlink_brain/filter_pmc_oa_metadata.py`; tests: `tests/test_filter_pmc_oa_metadata.py`.
- This is a **metadata-only audit**, not a downloader. It accepts JSONL records exported through an official PMC route (PMC OA Web Service, OAI-PMH, E-Utilities or BioC); it does not scrape article pages, fetch full text, retrieve package files, or contact PMC.
- Each input record must include PMCID, official PMC article URL, SPDX license, canonical Creative Commons license URL, human-verification flags for the article license statement, underlying source rights and explicit model-training permission, attribution, authors, and confirmation that the record is clinical content.
- Allowlist: exactly `CC0-1.0` and `CC-BY-4.0`. Reject CC BY-SA, CC BY-NC, custom, missing, malformed, conflicting or unverifiable metadata. CC BY requires an attribution statement. Article URL must match the PMCID on the official `pmc.ncbi.nlm.nih.gov/articles/PMC…/` host.
- Bounds: maximum 500 records, 20 MiB input file and 64 KiB per JSONL line. Outputs are only `data/quarantine/pmc/` metadata review queue and report.
- Even a record that passes the metadata checks is labelled `eligible_for_human_review_only`; it is not approved. The report always sets `rights_confirmed=false`, `training_allowed=false`, and `corpus_text_downloaded=false`.
- Important existing gate: clinical records are marked `health_data=true`, while the current MEDLINK training manifest validator blocks `health_data=true`. This implementation deliberately does not weaken or bypass that safety gate. A separate privacy/ethics policy and explicit approval would be required before any future medical-data training design.
- **Current status:** filter and tests committed; no PMC metadata or article text was acquired; no training was run. The next step is to obtain a small official metadata export and manually verify the article-level license statements and rights evidence before considering any clinical-data use.
