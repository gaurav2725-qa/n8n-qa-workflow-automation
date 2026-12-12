# Local n8n QA test-case draft workflow

This repository contains an importable n8n workflow that accepts a QA-ticket JSON payload through a local HTTP webhook, validates it, and returns a deterministic test-case draft. Every generated case includes the originating ticket and exact acceptance-criterion index/text. Successful and rejected responses set `requiresHumanApproval: true`; successful drafts are marked `pending_human_review`.

The workflow is deliberately limited to three nodes: Webhook → Code → Respond to Webhook. It has no Jira/Slack integrations, credential requirements, external network calls, or test-execution nodes. It only drafts cases; a person must review/approve them, and no generated tests are run.

## Description and workflow

**Description:** A local n8n workflow that validates a QA-ticket JSON payload and drafts traceable test cases
without external services or automatic test execution.

**Workflow:**
1. The webhook receives ticket fields and acceptance criteria.
2. The Code node validates the payload and creates one draft per acceptance criterion,
   preserving its source reference.
3. The response marks successful drafts as pending human review; a person must review them
   before downstream use.

**Run and validate:** Run `npm test` for offline validation. For runtime use, import
   `workflow.json` into a local n8n instance, activate it, and POST a fixture payload to
   the URL displayed by n8n.

## Offline checks (no n8n or credentials required)

Requires Node.js 20 or newer. From this directory:

```powershell
npm test
```

This runs a structural/local-only workflow validator and behavior tests against the embedded Code node using Node's built-in test runner. It does **not** start n8n or prove that n8n executed the imported workflow. There are no package dependencies to install.

## Import and run locally in n8n

1. Start your own local n8n instance and open its editor.
2. Import `workflow.json` (in the editor, use **Import from File**). The workflow is inactive by default.
3. Activate the workflow. No credentials or external services are configured or needed.
4. Copy the production URL shown on the `QA-Ticket-Webhook` node and POST to it. Recent n8n 2.x versions may prefix the configured path with the workflow ID and node name, so use the URL displayed by your instance rather than assuming a fixed URL. For a test-mode run, select **Listen for test event** and use the test URL shown by n8n.

Example in PowerShell, from the repository directory:

```powershell
$payload = Get-Content .\fixtures\qa-ticket-valid.json -Raw
$webhookUrl = 'http://localhost:5678/webhook/<workflow-id>/qa-ticket-webhook/qa-ticket-draft'
Invoke-RestMethod -Method Post `
  -Uri $webhookUrl `
  -ContentType 'application/json' `
  -Body $payload
```

A successful response is JSON with `ok: true`, `requiresHumanApproval: true`, and one draft case per acceptance criterion. Invalid payloads receive HTTP 400 and a JSON `errors` list. Input fields are `ticketId`, `title`, `description`, and a non-empty `acceptanceCriteria` array of strings.

## Runtime verification

Verified with n8n 2.49.8 and the local fixtures: the valid ticket returned HTTP 200 with three traceable draft cases; the invalid ticket returned HTTP 400 with a validation error. Both responses require human approval. The instance was bound to `127.0.0.1`, and no tests were executed by the workflow.

## Local-only safety notes

- This is a local example, not a secured public API. Keep n8n and the webhook bound to a trusted local environment; do not expose the unauthenticated endpoint to the internet or untrusted networks.
- n8n itself may retain workflow execution data according to your local instance settings.
- Draft text is a deterministic template based only on the supplied ticket fields; it is not a quality guarantee. Review it before any downstream use.
- The workflow does not contact Jira or Slack, does not call external services, and does not execute generated tests.