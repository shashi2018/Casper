# Casper Telegram Bot Framework

Scalable Telegram bot framework for the Casper AI Personal Assistant, built with Express.js and deployed on Google Cloud Run.

## Architecture

```
src/bot/
├── index.ts              # Main entry point
├── server.ts             # Express server setup
├── webhook/
│   ├── handler.ts        # Webhook update processing
│   ├── validator.ts      # Webhook request validation
│   └── middleware.ts     # Express middleware
├── commands/
│   ├── router.ts         # Command routing and dispatch
│   ├── parser.ts         # Command text parsing
│   └── handlers/         # Command handler implementations
├── session/
│   ├── manager.ts        # Session lifecycle management
│   ├── storage.ts        # Firestore session storage
│   └── types.ts          # Session type definitions
├── rate-limiting/
│   ├── middleware.ts     # Rate limiting middleware
│   └── config.ts         # Rate limit configuration
├── database/
│   └── firestore.ts      # Firestore client and models
├── utils/
│   ├── logger.ts         # Structured logging
│   ├── errors.ts         # Error handling utilities
│   └── validation.ts     # Input validation
└── types/
    └── telegram.ts       # TypeScript type definitions
```

## Features

- **Webhook-based message handling** - Secure webhook endpoint with Telegram payload validation
- **Command routing system** - Modular command registration with aliases and categories
- **User session management** - Firestore-backed sessions with timeout and cleanup
- **Rate limiting** - User-based and IP-based rate limiting with admin bypass
- **Error handling** - Comprehensive error handling with structured logging
- **Security** - Secret token validation, Helmet security headers, input sanitization

## Quick Start

### Prerequisites

- Node.js 18+
- Google Cloud project with Firestore enabled
- Telegram Bot Token from @BotFather

### Installation

```bash
cd src/bot
npm install
```

### Environment Variables

```bash
# Required
TELEGRAM_BOT_TOKEN=your-bot-token-from-botfather
GOOGLE_CLOUD_PROJECT=your-gcp-project-id

# Optional
WEBHOOK_URL=https://your-service-url
WEBHOOK_PATH=/webhook
WEBHOOK_SECRET_TOKEN=your-secret-token
ADMIN_USER_IDS=123456,789012
NODE_ENV=production
PORT=8080
DEBUG_LOGGING=false
RATE_LIMIT_DEFAULT=30
RATE_LIMIT_ADMIN=100
RATE_LIMIT_WEBHOOK=1000
SESSION_TIMEOUT_MS=1800000
```

### Development

```bash
npm run dev
```

### Build

```bash
npm run build
```

### Start

```bash
npm start
```

## Adding Commands

Register new commands using the CommandRouter:

```typescript
import { CommandRouter } from './commands/router';
import { CommandContext } from './types/telegram';

const router = new CommandRouter(adminUserIds);

router.register({
  command: 'mycommand',
  description: 'Description of my command',
  handler: async (context: CommandContext) => {
    await context.reply('Hello!');
  },
  requiresSession: true,
  adminOnly: false,
  category: 'general'
});
```

## Testing

```bash
# From project root
cd tests/bot
npm test

# With coverage
npm run test:coverage
```

## Deployment

### Cloud Run

The bot is deployed using the Terraform module in `terraform/modules/bot/`:

```bash
cd terraform
terraform apply -target=module.bot
```

### Container Build

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY src/bot/package*.json ./
RUN npm ci --production
COPY src/bot/ ./
RUN npm run build
CMD ["node", "dist/index.js"]
```

## Integration Points

- **Encryption**: Uses `@casper/encryption` for sensitive data encryption
- **Secrets**: Uses `@casper/secrets` for Secret Manager access
- **Firestore**: Stores user sessions and data in Cloud Firestore
- **Cloud Logging**: Structured logging via Winston

## Security

- Webhook secret token validation (constant-time comparison)
- Rate limiting with admin bypass
- Input validation and sanitization
- Helmet security headers
- Service account with least privilege

## License

Private - Casper Project
