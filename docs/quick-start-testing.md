# Casper AI - Quick Start Guide for Testing

## Overview

This guide provides a streamlined path to start testing the Casper AI Personal Assistant with actual data. The project is **~80% complete** with solid infrastructure, security, financial integration, bot functionality, and Google OAuth services already implemented.

---

## Quick Assessment

### What's Already Working ✅
- **Infrastructure**: GCP project setup, VPC, IAM, KMS, Secret Manager
- **Security**: Envelope encryption, key rotation, compliance frameworks
- **Telegram Bot**: Command handlers, session management, webhook processing
- **Financial Integration**: Plaid SDK integration, transaction sync, encryption
- **Google OAuth**: Full OAuth 2.0 flow with PKCE, token management
- **Gmail Service**: Email reading, analysis, categorization, sentiment analysis
- **Calendar Service**: Event management, availability checking
- **ML Models**: Investment analysis, NLP pipeline, spending prediction
- **Test Suite**: 18+ test files covering all major components

### What Needs Configuration 🔧
- API credentials (see below)
- Environment variables
- GCP service account setup

---

## Step 1: Get API Credentials (15 minutes)

### Required Credentials

| Service | Credential | Where to Get |
|---------|-----------|--------------|
| **Google Cloud** | Project ID, Service Account Key | [Cloud Console](https://console.cloud.google.com/) |
| **Telegram** | Bot Token | [@BotFather](https://t.me/botfather) |
| **Plaid** | Client ID, Secret (Sandbox) | [Plaid Dashboard](https://dashboard.plaid.com/) |
| **Google OAuth** | Client ID, Client Secret | Cloud Console > Credentials |

### Quick Setup Commands

```bash
# 1. Navigate to project
cd C:\Users\shash\Documents\Casper

# 2. Copy environment template
copy .env.example .env.development

# 3. Edit with your credentials
notepad .env.development
```

---

## Step 2: Install Dependencies (5 minutes)

```bash
# Install test dependencies
cd tests
npm install
cd ..

# Install bot dependencies
cd src\bot
npm install
cd ..\..

# Install Plaid integration dependencies
cd src\integrations\plaid
npm install
cd ..\..\..
```

---

## Step 3: Run Tests (10-30 minutes)

### Option A: Run All Tests
```bash
scripts\test-runner.bat all
```

### Option B: Run Specific Phases

```bash
# Phase 1: Infrastructure & Security (5-10 min)
scripts\test-runner.bat infrastructure

# Phase 2: Financial Integration (10-15 min)
scripts\test-runner.bat financial

# Phase 3: Bot Testing (5-10 min)
scripts\test-runner.bat bot

# Phase 4: ML Pipeline (10-15 min)
scripts\test-runner.bat ml
```

### Option C: Check Setup First
```bash
scripts\test-runner.bat setup
```

---

## Step 4: Test with Real Data

### Plaid Sandbox Testing

Use these test credentials for sandbox banks:

| Bank | Username | Password |
|------|----------|----------|
| First Platypus Bank | user_good | pass_good |
| First Gingham Bank | user_good | pass_good |

### Telegram Bot Commands

Once the bot is running, test these commands:

```
/start - Initialize bot and see welcome message
/help - View available commands
/status - Check bot status
/dashboard - View financial dashboard
/spending - Spending analysis
/budget - Budget tracking
/portfolio - Investment portfolio
```

---

## Troubleshooting

### Common Issues

**1. "TELEGRAM_BOT_TOKEN environment variable is required"**
- Solution: Add your bot token to `.env.development`

**2. "GOOGLE_CLOUD_PROJECT environment variable is required"**
- Solution: Add your GCP project ID to `.env.development`

**3. Tests fail with "Unable to connect to KMS"**
- Solution: Ensure service account has KMS permissions
- Run: `gcloud auth application-default login`

**4. Plaid tests fail**
- Solution: Verify `PLAID_ENVIRONMENT=sandbox`
- Check credentials at [Plaid Dashboard](https://dashboard.plaid.com/)

---

## Next Steps After Testing

1. **Deploy Infrastructure**
   ```bash
   cd terraform
   terraform init
   terraform plan
   terraform apply
   ```

2. **Configure Production Environment**
   - Copy `.env.example` to `.env.production`
   - Update with production credentials

3. **Set Up CI/CD**
   - Add environment secrets to your CI/CD platform
   - Configure automated test runs

---

## File Reference

| File | Purpose |
|------|---------|
| [`.env.example`](../.env.example) | Environment variable template |
| [`.env.development`](../.env.development) | Development configuration template |
| [`scripts/test-runner.bat`](../scripts/test-runner.bat) | Test runner script (Windows) |
| [`scripts/test-runner.sh`](../scripts/test-runner.sh) | Test runner script (Unix/PowerShell) |
| [`docs/testing-with-actual-data.md`](./testing-with-actual-data.md) | Detailed testing guide |
| [`plans/missing-components-implementation-plan.md`](../plans/missing-components-implementation-plan.md) | Implementation plan for remaining components |

---

## Support

- **Detailed Testing Guide**: [`docs/testing-with-actual-data.md`](./testing-with-actual-data.md)
- **Implementation Plan**: [`plans/missing-components-implementation-plan.md`](../plans/missing-components-implementation-plan.md)
- **Architecture Blueprint**: [`plans/casper-architecture-blueprint.md`](../plans/casper-architecture-blueprint.md)
- **Testing Guide**: [`plans/testing-guide.md`](../plans/testing-guide.md)
