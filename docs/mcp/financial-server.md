# Financial MCP Server

Standalone HTTP service that exposes Casper's financial data as MCP-compatible tools. The orchestrator (and future subagents) call this service via HTTP rather than importing `src/financial/` directly.

## What it does

Thin read-only wrapper over Firestore data written by the main service's Plaid webhook handler. No Plaid API calls, no KMS — just Firestore reads.

## Tools

### `getAccounts`

Returns the user's Plaid-linked bank accounts.

**Input**
| param | type | required |
|-------|------|----------|
| userId | string | yes |

**Output** `AccountInfo[]`
```json
[{ "accountId": "acc_123", "name": "Checking", "type": "depository", "balanceCurrent": 1234.56, "balanceAvailable": 1200.00, "currency": "USD" }]
```

Reads from: `users/{userId}/plaid_accounts`

---

### `getTransactions`

Returns recent transactions ordered by date descending.

**Input**
| param | type | required | default |
|-------|------|----------|---------|
| userId | string | yes | — |
| days | number | no | 30 |

**Output** `TransactionInfo[]`
```json
[{ "id": "tx_abc", "date": "2026-04-20", "amount": 4.75, "description": "Starbucks", "category": null, "accountId": "acc_123" }]
```

Reads from: `users/{userId}/transactions` filtered to the last N days.

---

### `getAnomalies`

Returns the latest detected financial anomalies (up to 20).

**Input**
| param | type | required | default |
|-------|------|----------|---------|
| userId | string | yes | — |
| days | number | no | 30 (reserved) |

**Output** `AnomalyInfo[]`
```json
[{ "id": "anom_1", "transactionId": "tx_xyz", "description": "Unusually large purchase", "score": 0.92, "deviation": 3.4 }]
```

Reads from: `users/{userId}/anomalies` ordered by `ts` desc.

---

### `categorizeTransaction`

Keyword-based categorization — no LLM, no external API.

**Input**
| param | type | required |
|-------|------|----------|
| description | string | yes |
| amount | number | yes |

**Output** `CategoryResult`
```json
{ "category": "Food & Drink", "confidence": 0.8 }
```

Categories: Food & Drink, Transportation, Shopping, Entertainment, Health & Medical, Bills & Utilities, Education, Transfers, Income, Uncategorized.

---

## Running locally

```bash
cd mcp-servers/financial
npm install
npm run dev
# → listening on :8090
```

Test with curl:
```bash
curl http://localhost:8090/tools
curl -X POST http://localhost:8090/tools/call \
  -H "Content-Type: application/json" \
  -d '{"name":"categorizeTransaction","arguments":{"description":"Starbucks","amount":5.50}}'
```

## Auth model

Internal service-to-service only. The Cloud Run service has `INGRESS_TRAFFIC_INTERNAL_ONLY` — it's not reachable from the public internet. The main Casper Cloud Run service account is granted `roles/run.invoker`.

No API key / token needed between Casper bot and this service when both run inside the same VPC connector.

## Configuration

| env var | description |
|---------|-------------|
| `MCP_FINANCIAL_URL` | Base URL of this server. When absent in the main project, `callFinancialTool` falls back to the registered dev handler (used in tests). |
| `GOOGLE_CLOUD_PROJECT` | GCP project ID passed to Firestore client. |
| `PORT` | HTTP port (default `8090`). |

## Orchestrator integration

`src/orchestrator/mcp-registry.ts` exports:
- `getFinancialToolDefinitions()` — static Anthropic-format tool schemas
- `callFinancialTool(name, args, db?)` — dispatches to dev handler or HTTP
- `setFinancialToolHandler(fn)` — registers in-process mock for tests

The actual agentic tool-call loop is wired in Phase 9.3 (subagent split).
