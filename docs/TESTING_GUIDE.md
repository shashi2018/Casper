# Casper — End-User Testing Guide

**Bot:** [@Casper_2369_bot](https://t.me/Casper_2369_bot)
**Health check:** https://casper-bot-54afjmwjhq-uc.a.run.app/health

This guide covers every testable area in order of dependency. Do them in sequence — later tests build on earlier setup.

---

## Before You Start

1. Open Telegram and search `@Casper_2369_bot`, or tap the link above.
2. Confirm the health check URL returns `{"status":"ok"}` in a browser.
3. Have your bank login handy if you want to test Plaid (Test 4).

---

## Test 1 — Basic Connectivity

These work with zero setup. Every response should arrive within 2 seconds.

| Send | Expected response |
|------|------------------|
| `/start` | Welcome message listing all feature areas |
| `/help` | Full command list grouped by category |
| `/status` | "Casper Bot is online and running!" |

**Pass:** All three reply promptly.
**Fail:** No reply after 5s → check health URL; if it returns 200, check Cloud Run logs.

---

## Test 2 — AI Conversation

Casper routes any non-command message through the orchestrator (Claude via the Anthropic API). These tests hit the real LLM.

### Free-text (just type, no slash)

```
What did I spend the most money on last month?
```
Expected: A thoughtful reply from Casper. If no Plaid data is connected yet, it should acknowledge that and offer to help once connected.

```
Remind me what you can do
```
Expected: A natural-language summary of Casper's capabilities.

### `/ask` command

```
/ask What's the difference between a Roth IRA and a traditional IRA?
/ask Best time to visit Japan
/ask Give me a 3-month savings plan for a $5,000 emergency fund
```
Each should return a well-formatted AI response within ~3 seconds. The conversation history carries over within the session, so follow-up questions work:

```
/ask Which one is better for someone in a high tax bracket?
```
(Should correctly refer back to the IRA question.)

### `/insights`

```
/insights
```
Expected: 3 specific, actionable recommendations (spending + life optimization). No command arguments needed.

### `/travel` and `/weather`

```
/travel Tokyo
/weather Lisbon
/travel without a destination
```
- First two should return detailed AI responses.
- Third (no argument) should return usage instructions, not an error.

**Pass:** All AI responses are coherent and relevant.
**Fail:** "Couldn't reach the AI" → Gemini API key may be missing or quota exceeded.

---

## Test 3 — Health Tracking

Manual logging works immediately; tracker integrations require OAuth setup first.

### Manual logging (no setup needed)

```
/activity 30 min run
/activity 1 hour gym — legs day
/meals oatmeal with berries for breakfast
/meals chicken salad for lunch
/meals coffee at 3pm
```
Each should confirm "✅ Activity Logged" or "✅ Meal Logged" immediately.

### View the dashboard

```
/health
```
Expected: Shows the logged activities and meals from today. If Fitbit/Google Fit aren't connected yet, it shows the manual log only and prompts to connect the trackers.

### Connect Fitbit

```
/fitbit
```
Expected: A Fitbit OAuth link (expires in 15 min). After authorizing, send `/fitbit` again — it should show today's steps, calories, active time, and sleep.

### Connect Google Fit

```
/googlefit
```
Same flow as Fitbit. After OAuth, `/googlefit` shows today's activity summary.

### Unified dashboard after connecting

```
/health
```
After connecting at least one tracker, `/health` should aggregate Fitbit data, Google Fit data, and your manual logs in a single view.

**Pass:** Logging confirms immediately; `/health` shows what was logged; tracker data appears after OAuth.
**Fail (manual logging):** No confirmation → Firestore write issue.
**Fail (tracker):** OAuth link not generated → check Fitbit/Google client ID secrets.

---

## Test 4 — Financial (requires Plaid)

### Step 1: Check status without Plaid

```
/dashboard
/balance
/spending monthly
```
All three should return a "no bank connected" message and prompt you to run `/connect`. They should NOT error out.

### Step 2: Connect a bank

```
/connect
```
Expected: A secure Plaid link URL (expires in 15 min). Open the link, select your bank, complete the Plaid flow.

If already connected, it tells you which institution is linked and offers `/disconnect` to swap.

### Step 3: Verify connection

```
/dashboard
```
Expected: Institution name, total cash balance, total 30-day spending, and a per-account breakdown (up to 5 accounts).

```
/balance
```
Expected: Live balances for each account, labeled with account type (checking/savings/credit) and masked account number.

### Step 4: Spending breakdown

```
/spending
/spending weekly
/spending daily
/spending yearly
```
- Default (no argument) uses monthly.
- Each returns total spent, per-category breakdown with percentages, and up to 5 recent transactions.

```
/spending badperiod
```
Expected: Error message listing valid periods. Should not crash.

### Step 5: AI spending analysis

```
/analyze
```
Expected: Pulls last 30 days of transactions, sends to Gemini, returns 3 specific spending insights. Takes ~3-5 seconds.

### Step 6: Placeholder commands

```
/budget
/portfolio
/goals
```
All three should return a "coming soon" / informational message — not a crash or "unknown command".

**Pass:** Plaid data flows through to all commands; responses match the connected institution.
**Fail:** `/connect` fails to generate link → Plaid credentials issue; check `casper-plaid-client-id` and `casper-plaid-secret` in Secret Manager.

---

## Test 5 — Proactive Messages (scheduled jobs)

These arrive automatically — you don't trigger them manually. Verify they arrive at the expected times.

| Job | Schedule (Eastern) | Expected content |
|-----|-------------------|-----------------|
| Morning brief | 6:00 AM daily | Today's date, calendar summary, key financial snapshot |
| News brief | 7:30 AM daily | Curated news items based on your interests |
| Meeting brief | Every 15 min | Upcoming calendar events in the next 15 minutes (only fires if there's something) |
| Anomaly scan | Every 6 hours | Alert if any transaction looks unusual (only fires if something is flagged) |

**To verify the jobs are scheduled:**
```bash
gcloud scheduler jobs list --project=casper-2369 --location=us-central1
```
All 4 jobs should show `STATE: ENABLED`.

**If a brief arrives:** Read it and confirm it's coherent and matches your actual data.
**If no brief arrives at the expected time:** Check Cloud Scheduler logs for the job — it may have fired and the job endpoint returned an error. Check Cloud Run logs around the scheduled time.

---

## Test 6 — Autonomy Callbacks

When Casper detects something that warrants action (e.g., an unusual transaction), it sends a message with **Approve / Reject** inline buttons instead of acting automatically.

This only fires when the anomaly scan detects something, so it may not trigger on the first test cycle. To manually verify the button mechanism works:

1. Wait for an anomaly scan to fire (or wait for a proactive message of any kind).
2. If Casper sends a proposal with buttons, tap **Approve** — it should confirm the action was taken and log it.
3. Tap **Reject** on a separate proposal — it should acknowledge the rejection.

If no anomaly fires during testing, the callback infrastructure is still covered by the voice shell smoke tests in CI. Move on.

---

## Test 7 — Edge Cases

Quick checks to confirm the bot handles bad input gracefully.

| Send | Expected |
|------|---------|
| `/unknowncommand` | "Unknown command. Use /help..." |
| `/ask` (no text) | Usage instructions with examples |
| `/activity` (no text) | Usage instructions with examples |
| `/travel` (no text) | Usage instructions with examples |
| `/weather` (no text) | Prompt for city name |
| A very long message (500+ chars) | Should process without crashing |
| A message containing emoji only 🎉🔥 | Orchestrator should handle it, even if awkwardly |

**Pass:** Every case returns a sensible response. No 500 errors, no silent failures.

---

## Logs and Debugging

**Tail live logs:**
```
https://console.cloud.google.com/logs/query;query=resource.type%3D%22cloud_run_revision%22%20resource.labels.service_name%3D%22casper-bot%22;project=casper-2369
```

**Health endpoint:**
```
https://casper-bot-54afjmwjhq-uc.a.run.app/health
```

**What to look for in logs:**
- `severity: ERROR` entries → something broke in processing
- `"Webhook processing failed"` → async handler threw; the bot returned 200 to Telegram but the action didn't complete
- `"Telegram API error: chat not found"` → harmless if from a test with a fake user ID
- `"Secret '...' not found"` → a required secret is missing from Cloud Run env

**Rate limit:** 30 messages per minute per Telegram user ID. If you send more than 30 rapid-fire messages in testing, the 31st will be silently dropped (no error returned to you). Wait a minute and continue.
