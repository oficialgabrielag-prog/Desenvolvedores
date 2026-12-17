# Data governance — MEDLINK AI

No patient records, identifiable health data, account exports, production database dumps, or private user conversations may be placed here.

Before approving a dataset, record in a JSON manifest under manifests/:
- dataset name and authoritative source URL;
- exact version and acquisition date;
- licence / data-use agreement URL and permitted purposes;
- languages and relative corpus path;
- SHA-256 hash of the exact UTF-8 text file;
- explicit rights confirmation;
- personal-data and health-data assessment;
- reviewer, review date and approval notes.

Training is blocked unless rights_confirmed is true, personal_data and health_data are both false, and review_status is approved. Approved corpus files must be UTF-8 .txt files under approved/. The validator verifies the file path and SHA-256 before training.

Use only public-domain or explicitly licensed material whose terms permit model training. A public download is not automatically licensed for training. Restricted datasets (including clinical datasets requiring credentialing or a data-use agreement) must not be used until all access conditions and institutional approvals are satisfied.

Keep actual datasets outside Git. This directory contains policy and manifests only. The example manifest is intentionally unapproved and cannot be used for training.
