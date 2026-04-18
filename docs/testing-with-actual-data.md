# Casper AI - Testing with Actual Data Guide

## Overview

This guide provides step-by-step instructions for testing the Casper AI Personal Assistant with real API credentials and actual data. The project has a comprehensive test suite covering infrastructure, security, financial integration, bot functionality, and ML pipelines.

## Prerequisites

### Software Requirements
- **Node.js 18+** - [Download](https://nodejs.org/)
- **npm** - Package manager (comes with Node.js)
- **Google Cloud SDK** (optional, for GCP operations) - [Install](https://cloud.google.com/sdk/docs/install)
- **Terraform** (for infrastructure deployment) - [Install](https://developer.hashicorp.com/terraform/install)

### Account Requirements
- Google Cloud Platform account with billing enabled
- Telegram account (for bot testing)
- Plaid developer account (for financial integration)
- Google Cloud OAuth credentials configured

---

## Step 1: Environment Setup

### 1.1 Clone and Navigate to Project
```bash
cd C:\Users\shash\Documents\Casper
```

### 1.2 Install Dependencies
```bash
# Install test dependencies
cd tests
npm install
cd ..

# Install bot dependencies
cd src/bot
npm install
cd ../..

# Install integration dependencies
cd src/integrations/plaid
npm install
cd ../../../..
```

### 1.3 Configure Environment Variables
```bash
# Copy the example environment file
copy .env.example .env.development

# Edit .env.development with your API credentials
notepad .env.development
```

---

## Step 2: Obtain API Credentials

### 2.1 Google Cloud Platform

1. **Create/Select Project**: [Google Cloud Console](https://console.cloud.google.com/)
2. **Enable Required APIs**:
   - Cloud KMS API
   - Secret Manager API
   - Firestore API
   - Cloud Bigtable API
   - Gmail API
   - Google Calendar API
   - Vertex AI API

3. **Create Service Account**:
   ```bash
   gcloud iam service-accounts create casper-dev-local \
     --display-name="Casper Development Local"
   
   gcloud iam service-accounts keys create ./credentials/casper-dev-sa-key.json \
     --iam-account=casper-dev-local@YOUR_PROJECT_ID.iam.gserviceaccount.com
   ```

4. **Create OAuth 2.0 Credentials**:
   - Go to APIs & Services > Credentials
   - Create OAuth 2.0 Client ID
   - Set authorized redirect URI: `http://localhost:8080/auth/google/callback`

### 2.2 Telegram Bot

1. Open Telegram and search for **@BotFather**
2. Send `/newbot` command
3. Follow prompts to create bot
4. Copy the bot token (format: `123456789:ABCdefGHIjklMNOpqrsTUVwxyz`)
5. Update `.env.development`:
   ```
   TELEGRAM_BOT_TOKEN=your-bot-token-here
   ```

### 2.3 Plaid (Financial Integration)

1. Sign up at [Plaid Dashboard](https://dashboard.plaid.com/)
2. Navigate to **Keys** section
3. Copy your Sandbox credentials:
   - Client ID
   - Secret
4. Update `.env.development`:
   ```
   PLAID_CLIENT_ID=your_sandbox_client_id
   PLAID_SECRET=your_sandbox_secret
   PLAID_ENVIRONMENT=sandbox
   ```

### 2.4 News API

1. Sign up at [NewsAPI](https://newsapi.org/account)
2. Copy your API key
3. Update `.env.development`:
   ```
   NEWS_API_KEY=your-newsapi-key
   ```

---

## Step 3: Verify Environment Setup

Run the setup check:

```bash
# Windows (cmd.exe)
scripts\test-runner.bat setup

# Windows (PowerShell)
.\scripts\test-runner.sh setup
```

Expected output:
```
Environment Setup Check

[OK] Node.js installed: v18.x.x
[OK] npm installed: 9.x.x
[OK] .env.development file exists
[OK] tests directory exists
```

---

## Step 4: Run Tests

### 4.1 Phase 1: Infrastructure & Security

Tests the core infrastructure, encryption, and security components.

```bash
scripts\test-runner.bat infrastructure
```

**What's Tested:**
- KMS encryption/decryption
- Secret Manager integration
- Terraform configuration validation
- IAM permissions
- Envelope encryption patterns

**Expected Duration:** 5-10 minutes

### 4.2 Phase 2: Financial Integration

Tests Plaid integration and financial data processing.

```bash
scripts\test-runner.bat financial
```

**What's Tested:**
- Plaid sandbox connection
- Transaction categorization
- Financial data encryption
- Dashboard data aggregation
- PCI-DSS compliance validation

**Expected Duration:** 10-15 minutes

### 4.3 Phase 3: Bot Testing

Tests Telegram bot functionality.

```bash
scripts\test-runner.bat bot
```

**What's Tested:**
- Command parsing and routing
- Webhook signature validation
- Session management
- Rate limiting
- Error handling

**Expected Duration:** 5-10 minutes

### 4.4 Phase 4: ML Pipeline

Tests machine learning models and pipelines.

```bash
scripts\test-runner.bat ml
```

**What's Tested:**
- Investment analysis models
- NLP pipeline
- Spending prediction models
- Feature engineering

**Expected Duration:** 10-15 minutes

### 4.5 Run All Tests

```bash
scripts\test-runner.bat all
```

---

## Step 5: Test with Real Data

### 5.1 Plaid Sandbox Testing

Plaid provides sandbox institutions for testing. Use these test credentials:

| Institution | Username | Password |
|-------------|----------|----------|
| First Platypus Bank | user_good | pass_good |
| First Gingham Bank | user_good | pass_good |

**Test Flow:**
1. Create a Plaid link token
2. Use sandbox credentials to connect a test bank account
3. Verify transactions are retrieved
4. Test transaction categorization

### 5.2 Google OAuth Testing

**Test Flow:**
1. Navigate to OAuth authorization URL
2. Sign in with Google test account
3. Grant requested permissions
4. Verify token exchange
5. Test Gmail/Calendar API access

### 5.3 Telegram Bot Testing

**Test Commands:**
```
/start - Initialize bot and register user
/help - View available commands
/balance - Check financial balance
/spending - View spending analysis
/insights - Get ML-powered recommendations
```

---

## Step 6: Troubleshooting

### Common Issues

#### 1. KMS Connection Failed
**Error:** `Unable to connect to KMS`

**Solution:**
- Verify `GOOGLE_CLOUD_PROJECT` is set correctly
- Check service account has `Cloud KMS CryptoKey Encrypter/Decrypter` role
- Ensure KMS API is enabled: `gcloud services enable cloudkms.googleapis.com`

#### 2. Plaid Authentication Failed
**Error:** `Invalid Plaid credentials`

**Solution:**
- Verify `PLAID_CLIENT_ID` and `PLAID_SECRET` are correct
- Ensure `PLAID_ENVIRONMENT` matches your credentials (sandbox/development/production)
- Check for extra whitespace in environment variables

#### 3. OAuth Flow Fails
**Error:** `redirect_uri_mismatch`

**Solution:**
- Verify `GOOGLE_OAUTH_REDIRECT_URI` matches exactly what's configured in Google Cloud Console
- Check for trailing slashes or protocol mismatches (http vs https)

#### 4. Bot Not Responding
**Error:** No response from Telegram bot

**Solution:**
- Verify `TELEGRAM_BOT_TOKEN` is correct
- Check webhook URL is accessible from the internet
- Ensure port 8080 is not blocked by firewall

### Getting Help

- Check logs: `npm run test -- --verbose`
- Review error messages in test output
- Consult the [Testing Guide](plans/testing-guide.md)
- Review the [Implementation Roadmap](plans/implementation-roadmap.md)

---

## Step 7: Next Steps

After successful testing:

1. **Deploy Infrastructure**: 
   ```bash
   cd terraform
   terraform init
   terraform plan
   terraform apply
   ```

2. **Configure Production Environment**:
   - Copy `.env.example` to `.env.production`
   - Update with production API credentials
   - Use production Plaid environment

3. **Set Up CI/CD**:
   - Configure GitHub Actions or similar
   - Add environment secrets
   - Set up automated test runs

4. **Monitor and Observe**:
   - Set up Cloud Monitoring dashboards
   - Configure alerting policies
   - Enable audit logging

---

## Environment Variables Reference

| Variable | Description | Required | Source |
|----------|-------------|----------|--------|
| `GOOGLE_CLOUD_PROJECT` | GCP project ID | Yes | Google Cloud Console |
| `GOOGLE_APPLICATION_CREDENTIALS` | Path to service account key | Yes | Service account key file |
| `TELEGRAM_BOT_TOKEN` | Telegram bot token | Yes | @BotFather |
| `PLAID_CLIENT_ID` | Plaid API client ID | For financial tests | Plaid Dashboard |
| `PLAID_SECRET` | Plaid API secret | For financial tests | Plaid Dashboard |
| `PLAID_ENVIRONMENT` | Plaid environment | No (default: sandbox) | Plaid Dashboard |
| `GOOGLE_OAUTH_CLIENT_ID` | Google OAuth client ID | For OAuth tests | Google Cloud Console |
| `GOOGLE_OAUTH_CLIENT_SECRET` | Google OAuth client secret | For OAuth tests | Google Cloud Console |
| `JWT_SECRET` | JWT signing secret | Yes | Generate randomly |
| `NEWS_API_KEY` | News API key | For news tests | NewsAPI.org |

---

## Test Coverage Summary

| Component | Test Files | Coverage |
|-----------|------------|----------|
| Security | 3 | Encryption, KMS, Secret Manager |
| Financial | 4 | Categorization, Dashboard, Encryption |
| Bot | 2 | Commands, Webhooks |
| ML | 5 | Investment, NLP, Spending |
| Integration | 3 | End-to-end flows |
| Terraform | 1 | Infrastructure validation |

**Total Tests:** 18+ test files
**Estimated Runtime:** 30-45 minutes for full suite
