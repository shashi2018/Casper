# Casper AI Assistant — User Guide

## Quick Start

**Open Telegram and search for: `@Casper_2369_bot`**

Or tap this link on mobile: `https://t.me/Casper_2369_bot`

Send `/start` to begin. Your admin account is already configured — you have full access to all features.

---

## What Casper Does

Casper is your personal AI assistant on Telegram. It connects your financial accounts, Google Calendar/Gmail, health data, and external services into a single chat interface.

| Module | What it does |
|--------|-------------|
| **Financial** | Bank transaction sync, spending analysis, budget tracking, portfolio overview |
| **Health** | Activity logging, nutrition tracking, goal monitoring |
| **Travel** | Destination research, visa info, cost of living, quality of life scores |
| **News** | Curated news digest filtered to your interests |
| **Recommendations** | Local restaurant and activity suggestions |
| **AI Insights** | Personalized spending patterns, time management, investment strategy |
| **Google Integration** | Gmail summaries, Calendar schedule management |

---

## All Commands

### General

| Command | Description |
|---------|-------------|
| `/start` | Initialize your session, see the main menu |
| `/help` | Show all available commands |
| `/status` | Confirm the bot is online |
| `/settings` | Manage your preferences |

### Financial

| Command | Description | Example |
|---------|-------------|---------|
| `/dashboard` | Full financial dashboard overview | `/dashboard` |
| `/spending` | Spending breakdown by category | `/spending monthly` |
| `/spending [period]` | Period options: `daily`, `weekly`, `monthly`, `yearly` | `/spending weekly` |
| `/budget` | Budget status and alerts | `/budget` |
| `/budget set [cat] [amount]` | Set a spending budget | `/budget set food 500` |
| `/portfolio` | Investment portfolio summary | `/portfolio` |
| `/goals` | Financial goals and progress | `/goals` |
| `/analyze [target]` | Deep-dive analysis | `/analyze food` or `/analyze trends` |

### Health

| Command | Description |
|---------|-------------|
| `/health` | Health dashboard overview |
| `/activity` | Log a new activity |
| `/meals` | View your meal plan and nutrition |

### Travel

| Command | Description | Example |
|---------|-------------|---------|
| `/travel` | Travel research hub | `/travel` |
| `/weather` | Current weather | `/weather` |

### AI & Insights

| Command | Description |
|---------|-------------|
| `/insights` | AI-generated personalized recommendations |
| `/ask [question]` | Ask Casper anything in natural language |

---

## What's Live Right Now

These work immediately without any additional setup:

- `/start`, `/help`, `/status` — session and navigation
- `/dashboard`, `/spending`, `/budget`, `/portfolio`, `/goals`, `/analyze` — commands respond (data populates once Plaid is connected)
- `/health`, `/travel`, `/weather`, `/insights`, `/ask` — commands respond
- All sessions persist across conversations via Firestore

---

## Setup Steps to Unlock Full Features

### 1. Connect Your Bank (Plaid)

Plaid is already integrated in the backend. To link your bank account:

1. Send `/start` to Casper
2. Send `/dashboard` — it will prompt you to connect a bank
3. Follow the Plaid Link flow (secure OAuth — Casper never sees your credentials)
4. Once linked, `/spending`, `/budget`, `/portfolio` will show real transaction data

**Supported banks:** Chase, Bank of America, Wells Fargo, Citi, and 10,000+ others via Plaid.

### 2. Connect Google (Gmail + Calendar)

1. Send `/settings` to Casper (Google OAuth flow will be added here)
2. Authorize Casper to read Gmail and Calendar
3. The OAuth callback URL is: `https://casper-bot-54afjmwjhq-uc.a.run.app/auth/google/callback`

Once connected:
- `/ask "What's on my calendar today?"` — reads your schedule
- `/ask "Summarize my unread emails"` — digests your inbox

### 3. Set Up Budget Alerts

After connecting Plaid:
```
/budget set groceries 400
/budget set dining 200
/budget set transport 150
```

Casper will alert you when you approach limits.

### 4. Configure News Preferences

Send `/settings` and set your news topics of interest (tech, finance, health, world news, etc.) for a personalized daily digest.

---

## Asking Questions in Natural Language

You don't always need a command. Casper understands free-text questions:

```
"How much did I spend on food last month?"
"Am I on track with my savings goal?"
"What are the visa requirements for Portugal?"
"Find me Italian restaurants nearby"
"What's a good budget for a trip to Tokyo?"
"Summarize my week"
```

Use `/ask` as a prefix or just type your question if the bot is in conversation mode.

---

## Admin Features

Your Telegram account (`5398172357`) has admin access. Admin-only capabilities:

- View system status and error logs
- Access all user sessions (for debugging)
- Trigger manual data syncs
- Modify bot configuration

---

## Tips

**Cold start:** The bot runs on Cloud Run with 1 minimum instance, so it's always warm — no delays on first message.

**Session persistence:** Your session state, preferences, and linked accounts are stored in Firestore and persist across app restarts.

**Rate limits:** Up to 100 concurrent requests per instance, 20 instances max. Casper scales automatically under load.

**Privacy:** All financial data is encrypted at rest using Cloud KMS. Plaid credentials are never stored — only access tokens (encrypted). Google OAuth tokens are encrypted with a dedicated KMS key. Audit logs capture all secret accesses.

**Data retention:** Secret versions expire after 90 days and rotate automatically. Transaction data retention follows Plaid's policies.

---

## Troubleshooting

| Issue | Fix |
|-------|-----|
| Bot not responding | Send `/status` — if no reply within 10s, check Cloud Run logs |
| "Unknown command" | Check spelling; use `/help` for the full list |
| Financial data not showing | Plaid link required — follow Setup Step 1 |
| Google features not working | Google OAuth required — follow Setup Step 2 |
| Slow response | First request after idle may take 1-2s; subsequent ones are fast |

**Check service health:**
```
https://casper-bot-54afjmwjhq-uc.a.run.app/health
```

**View Cloud Run logs (GCP Console):**
```
https://console.cloud.google.com/run/detail/us-central1/casper-prod-bot/logs?project=casper-2369
```

---

## Architecture (for reference)

```
You (Telegram) → Webhook → Cloud Run → Firestore
                                     → Vertex AI (insights)
                                     → Plaid (banking)
                                     → Google APIs (Gmail, Calendar)
                                     → Cloud Redis (session cache)
                                     → Secret Manager (all credentials)
```

- **Cloud Run URL:** `https://casper-bot-54afjmwjhq-uc.a.run.app`
- **GCP Project:** `casper-2369` / `us-central1`
- **Logs:** Cloud Logging → `casper-prod-bot-logs` sink
