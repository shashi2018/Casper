# iOS Shortcut Integration

Casper exposes a POST `/shortcut` endpoint that iOS Shortcuts can call directly.
It authenticates via a shared secret (no OAuth flow needed), runs the orchestrator,
and returns plain-text output that Siri can speak and Shortcuts can display.

---

## Endpoint

```
POST https://<cloud-run-url>/shortcut
```

### Headers

| Header | Value |
|---|---|
| `Content-Type` | `application/json` |
| `X-Casper-Secret` | The shared secret stored in iOS Keychain |

### Request body

```json
{
  "input": "What is my portfolio balance today?",
  "context": "optional-session-id"
}
```

`context` is optional. Use it to group turns in the same conversation session.

### Response

```json
{
  "speak": "Your portfolio is worth $142,300 as of this morning, up 1.2% today.",
  "show": "Your portfolio is worth $142,300 as of this morning, up 1.2% today."
}
```

- `speak` — plain text for Siri to read aloud (no markdown, no extra blank lines)
- `show` — plain text for display in the Shortcuts result view (newlines preserved)
- `actions` — omitted when empty; reserved for future inline action buttons

### Error responses

| Status | Meaning |
|---|---|
| 400 | Bad request (missing/invalid `input`) |
| 401 | Missing or invalid `X-Casper-Secret` |
| 429 | Rate limit exceeded (60 req/hr). Check `Retry-After` response header. |
| 504 | Orchestrator timed out |

---

## Authentication setup

1. In GCP Secret Manager, create a secret named `CASPER_SHORTCUT_SECRET` with a strong random value (e.g. `openssl rand -hex 32`).
2. On the iPhone, store that same value in Keychain using the Shortcuts "Add to Keychain" action under the key name `CasperShortcutSecret`.

---

## Building the Shortcut

Below is a textual description of the URL Request action to add in the Shortcuts app:

```
Action: Get Contents of URL
URL: https://<cloud-run-url>/shortcut
Method: POST
Headers:
  Content-Type: application/json
  X-Casper-Secret: [Keychain item "CasperShortcutSecret"]
Request Body: JSON
  input: [Shortcut Input text / Dictate text / Ask each time]
  context: [optional UUID or fixed string per conversation]

--- after the request ---

Action: Get Dictionary Value
  Key: speak
  Dictionary: [Result of previous URL action]

Action: Speak Text
  Text: [speak value from above]

Optional: Show Notification or Quick Look to display "show" field
```

---

## curl verification

```bash
curl -X POST https://<cloud-run-url>/shortcut \
  -H "Content-Type: application/json" \
  -H "X-Casper-Secret: <your-secret>" \
  -d '{"input": "What is the weather like today?"}'
```

Expected output:

```json
{"speak":"...","show":"..."}
```
