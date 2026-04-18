# Casper NLP Pipeline

Comprehensive Natural Language Processing pipeline for the Casper AI Assistant. This module provides intent classification, sentiment analysis, content summarization, query understanding, and conversational AI capabilities.

## Features

- **Intent Classification**: Classifies bot commands into predefined categories (financial, calendar, health, general) with multi-intent detection and confidence scoring
- **Sentiment Analysis**: Analyzes user feedback sentiment with emotion detection, confidence scores, and contextual sentiment analysis
- **Content Summarization**: Extractive and abstractive summarization for news articles, documents, and long-form content
- **Query Understanding**: Parses complex user requests into structured data with entity extraction and intent disambiguation
- **Conversational AI**: Natural language response generation with context maintenance and personality-consistent responses

## Installation

This module is part of the Casper AI Assistant monorepo. No separate installation is required.

## Quick Start

```typescript
import { 
  NLPService,
  NLPModelType,
  createNLPService
} from '@casper/ml/models/nlp';

// Create service with default configuration
const service = createNLPService();

// Process user input
const result = await service.processInput({
  userId: 'user-123',
  text: 'How much did I spend last month?',
  analysisTypes: [
    NLPModelType.INTENT_CLASSIFICATION,
    NLPModelType.SENTIMENT_ANALYSIS,
    NLPModelType.QUERY_UNDERSTANDING,
    NLPModelType.CONVERSATIONAL_AI
  ]
});

console.log(result.intentResult?.intent); // IntentType.SPENDING_ANALYSIS
console.log(result.conversationalResponse?.text); // Generated response
```

## Architecture

### Components

```
NLPService
├── IntentClassificationService
│   ├── Command parsing (/command args)
│   ├── Keyword matching
│   ├── Pattern recognition (regex)
│   └── Multi-intent detection
├── SentimentAnalysisService
│   ├── Lexicon-based scoring
│   ├── Emotion detection
│   ├── Contextual sentiment
│   └── Sentiment tracking
├── ContentSummarizationService
│   ├── Extractive summarization
│   ├── Abstractive summarization
│   ├── Key point extraction
│   └── Bullet point generation
├── QueryUnderstandingService
│   ├── Entity extraction
│   ├── Intent disambiguation
│   ├── Parameter building
│   └── Clarification generation
└── ConversationalAIService
    ├── Response templates
    ├── Personality application
    ├── Context maintenance
    └── Suggested actions
```

### Configuration

The NLP pipeline is highly configurable through environment variables or programmatic configuration:

```typescript
import { buildNLPModelConfig, createBalancedPreset } from '@casper/ml/models/nlp';

// Using preset
const config = buildNLPModelConfig(createBalancedPreset());

// Custom configuration
const customConfig = buildNLPModelConfig({
  intentClassification: {
    confidenceThreshold: 0.75,
    maxIntents: 3
  },
  conversationalAI: {
    personality: {
      formality: 0.6,
      friendliness: 0.9,
      humor: 0.2
    }
  }
});
```

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `NLP_IC_ENABLED` | Enable intent classification | `true` |
| `NLP_IC_CONFIDENCE_THRESHOLD` | Confidence threshold | `0.7` |
| `NLP_SA_ENABLED` | Enable sentiment analysis | `true` |
| `NLP_SA_ENABLE_EMOTION` | Enable emotion detection | `true` |
| `NLP_CS_ENABLED` | Enable content summarization | `true` |
| `NLP_QU_ENABLED` | Enable query understanding | `true` |
| `NLP_CA_ENABLED` | Enable conversational AI | `true` |
| `NLP_VAI_ENABLED` | Enable Vertex AI integration | `true` |
| `NLP_VAI_PROJECT_ID` | Vertex AI project ID | `''` |
| `NLP_VAI_REGION` | Vertex AI region | `us-central1` |
| `NLP_RL_MAX_PER_MINUTE` | Rate limit per minute | `60` |
| `NLP_FF_DEBUG` | Enable debug logging | `false` |

## Usage

### Intent Classification

```typescript
import { createIntentClassificationService, createDefaultIntentClassifierConfig } from '@casper/ml/models/nlp';

const classifier = createIntentClassificationService(
  createDefaultIntentClassifierConfig(nlpConfig)
);

// Classify natural language
const result = classifier.classifyIntent('How much did I spend on food?');
// { intent: IntentType.SPENDING_ANALYSIS, category: IntentCategory.FINANCIAL, confidence: 0.85 }

// Classify Telegram command
const cmdResult = classifier.classifyCommand('spending', ['last', 'month']);
// { intent: IntentType.SPENDING_ANALYSIS, confidence: 1.0 }
```

### Sentiment Analysis

```typescript
import { createSentimentAnalysisService, createDefaultSentimentAnalyzerConfig } from '@casper/ml/models/nlp';

const analyzer = createSentimentAnalysisService(
  createDefaultSentimentAnalyzerConfig(nlpConfig)
);

const result = analyzer.analyzeSentiment('I love this feature, it is amazing!');
// { polarity: SentimentPolarity.VERY_POSITIVE, score: 0.9, primaryEmotion: EmotionType.JOY }
```

### Content Summarization

```typescript
import { createContentSummarizationService, SummaryType, SummaryLength } from '@casper/ml/models/nlp';

const summarizer = createContentSummarizationService({
  defaultSummaryType: SummaryType.ABSTRACTIVE,
  defaultSummaryLength: SummaryLength.MEDIUM,
  maxContentLength: 50000,
  minContentLength: 100
});

const result = summarizer.summarize(longArticle, SummaryType.KEY_POINTS, SummaryLength.SHORT);
// { summary: '...', keyPoints: ['Point 1', 'Point 2', 'Point 3'], topics: ['topic1', 'topic2'] }
```

### Query Understanding

```typescript
import { createQueryUnderstandingService, createDefaultQueryProcessorConfig } from '@casper/ml/models/nlp';

const processor = createQueryUnderstandingService(
  createDefaultQueryProcessorConfig(nlpConfig)
);

const result = processor.processQuery('Show me transactions from last week over $100');
// {
//   intent: IntentType.TRANSACTION_HISTORY,
//   entities: [
//     { type: EntityType.DATE, value: 'last week' },
//     { type: EntityType.MONEY, value: 100 }
//   ],
//   parameters: { date: 'last week', amount: 100 }
// }
```

### Conversational AI

```typescript
import { createConversationalAIService, createDefaultConversationalAIConfig } from '@casper/ml/models/nlp';

const ai = createConversationalAIService(
  createDefaultConversationalAIConfig(nlpConfig)
);

// Create conversation context
const context = ai.createContext('user-123', 'conv-001');

// Generate response
const response = ai.generateResponse(
  IntentType.GREETING,
  IntentCategory.GENERAL,
  context
);
// { text: "Hello! I'm Casper, your AI assistant. How can I help you today?", responseType: 'answer' }
```

### Telegram Bot Integration

```typescript
import { createNLPService } from '@casper/ml/models/nlp';

const nlpService = createNLPService();

// In your Telegram bot handler
async function handleMessage(message: TelegramMessage) {
  const userId = message.from?.id.toString() || 'unknown';
  const text = message.text || '';
  
  // Check if it's a command
  if (text.startsWith('/')) {
    const match = text.match(/^\/(\w+)(?:\s+(.*))?$/);
    if (match) {
      const [, command, argsStr] = match;
      const args = argsStr ? argsStr.split(/\s+/) : [];
      
      const result = await nlpService.processCommand(command, args, userId);
      await replyToMessage(message.chat.id, result.conversationalResponse?.text);
      return;
    }
  }
  
  // Process as natural language
  const result = await nlpService.processInput({
    userId,
    text,
    analysisTypes: [
      NLPModelType.INTENT_CLASSIFICATION,
      NLPModelType.SENTIMENT_ANALYSIS,
      NLPModelType.QUERY_UNDERSTANDING,
      NLPModelType.CONVERSATIONAL_AI
    ]
  });
  
  await replyToMessage(message.chat.id, result.conversationalResponse?.text);
}
```

## Intent Categories and Types

### Financial Intents
- `CHECK_BALANCE` - Check account balance
- `SPENDING_ANALYSIS` - View spending analysis
- `BUDGET_QUERY` - View or manage budget
- `TRANSACTION_HISTORY` - View transaction history
- `INVESTMENT_QUERY` - Investment queries

### Calendar Intents
- `SCHEDULE_QUERY` - View schedule
- `CREATE_EVENT` - Create calendar event
- `MODIFY_EVENT` - Modify event
- `CANCEL_EVENT` - Cancel event
- `MEETING_OPTIMIZATION` - Meeting optimization

### Health Intents
- `HEALTH_TRACKING` - Health tracking
- `EXERCISE_LOG` - Exercise logging
- `SLEEP_ANALYSIS` - Sleep analysis
- `WELLNESS_CHECK` - Wellness check

### Task Intents
- `CREATE_TASK` - Create task
- `UPDATE_TASK` - Update task
- `DELETE_TASK` - Delete task
- `TASK_PRIORITIZATION` - Task prioritization

### General Intents
- `GREETING` - Greeting
- `FAREWELL` - Farewell
- `THANK_YOU` - Thank you
- `HELP_REQUEST` - Help request
- `CHIT_CHAT` - Chit-chat

## Vertex AI Integration

The NLP pipeline is designed to integrate with Vertex AI for enhanced ML capabilities. Configure Vertex AI endpoints for:

- Custom intent classification models
- Advanced sentiment analysis
- Abstractive summarization
- Enhanced query understanding

```typescript
const config = buildNLPModelConfig({
  vertexAI: {
    enabled: true,
    projectId: 'your-project-id',
    region: 'us-central1',
    endpoints: {
      intentClassification: 'projects/your-project/locations/us-central1/endpoints/intent-model',
      sentimentAnalysis: 'projects/your-project/locations/us-central1/endpoints/sentiment-model',
      summarization: 'projects/your-project/locations/us-central1/endpoints/summarization-model'
    }
  }
});
```

## Testing

Run the test suite:

```bash
npm test -- tests/ml/nlp/
```

## License

Internal use only - Casper AI Assistant
