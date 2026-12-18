# MEDLINK Brain — Modal deployment

This deploys the existing FastAPI research API to Modal using CPU only. It does
not train a model, create a checkpoint, or turn the current Transformer into a
medical assistant.

## Safety and cost boundaries

- Starter workspace only; do not upgrade to a paid Modal plan.
- Do not enable a GPU or run training from this deployment.
- The API scales down after inactivity; CPU and memory are billed only while
  containers are active. Modal currently advertises $30/month of included
  compute on Starter, but this is not permission to spend beyond the project's
  US$20 hard budget. Check the workspace usage before and after every test.
- No Model API calls are used by this deployment.
- No patient data or private clinical records may be uploaded.
- The endpoint returns 503 until a reviewed, approved checkpoint is uploaded.
- The bearer token is a server-side secret. Never put it in the Android/web
  client, Git, issue comments, or logs.

## One-time Modal setup

1. Create/sign in to a Modal Starter workspace: https://modal.com/
2. On a trusted computer, install the CLI and authenticate:

   ```bash
   python -m pip install modal
   modal setup
   ```

3. Create a strong API token locally and save it in a password manager. Then
   create the Modal secret (replace the placeholder with the generated value):

   ```bash
   modal secret create medlink-brain-api MEDLINK_API_TOKEN=PASTE_A_LONG_RANDOM_SECRET_HERE
   ```

   Do not send the token in this chat or commit it to GitHub.

## Preview without permanent deployment

From the repository root:

```bash
modal serve ai-lab/modal_app.py
```

This is a temporary development deployment. Stop it after checking the URL and
logs. It is still real compute usage; perform only a short health check.

## Deploy

Only after the Modal secret exists and the workspace's remaining included
compute has been checked:

```bash
modal deploy ai-lab/modal_app.py
```

Modal prints the HTTPS endpoint. The API routes remain protected by the
MEDLINK bearer token.

## Check the service

```bash
curl -H "Authorization: Bearer YOUR_TOKEN" https://YOUR_MODAL_URL/health
```

Expected before a model checkpoint exists: HTTP 200 with
`"status": "offline"`, `"model_loaded": false`, and
`"clinical_validation": false`.

A POST to `/complete` must return HTTP 503 while no valid checkpoint exists.
That is intentional. Do not treat deployment success as AI readiness.

## Checkpoint gate

The Modal Volume is named `medlink-brain-checkpoints` and is mounted at
`/models`. The API expects `/models/checkpoint.pt`. Upload only a checkpoint
produced by the repository's validated training pipeline after its dataset
manifest has passed the human-review and source-rights gates. At present, no
corpus is approved and no checkpoint exists, so do not upload or train anything.

## Integration boundary

Do not call this endpoint directly from the Expo application because that
would expose the bearer token. When the research model is eventually approved,
route requests through a trusted server-side MEDLINK backend that authenticates
the user, enforces rate limits, and applies clinical safety policy. This
research endpoint is not for diagnosis, treatment, triage, or emergency advice.
