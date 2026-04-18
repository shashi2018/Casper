# Time Management Optimization Model

## Overview

The Time Management Optimization Model is a comprehensive AI-powered system for analyzing calendar data, optimizing meetings, prioritizing tasks, resolving scheduling conflicts, and generating productivity insights. It is part of the Casper project's ML models suite and integrates with the existing Vertex AI Infrastructure and Google Services OAuth Integration.

## Directory Structure

```
src/ml/models/time-management/
├── index.ts                 # Main exports
├── types.ts                 # Type definitions
├── config.ts                # Configuration builder and presets
├── calendar-analysis.ts     # Calendar pattern analysis
├── meeting-optimization.ts  # Meeting recommendations
├── task-prioritization.ts   # Task priority algorithms
├── conflict-resolution.ts   # Schedule conflict handling
├── productivity-insights.ts # Historical data insights
├── service.ts               # Main service orchestrator
└── README.md                # This file
```

## Features

### 1. Calendar Analysis for Productivity Patterns

Analyzes calendar data to identify productivity patterns:
- Track meeting frequency, duration, and timing
- Identify optimal work blocks and focus time
- Detect productivity trends over time
- Calculate hourly and daily productivity distributions
- Detect energy patterns and peak productivity hours

### 2. Meeting Optimization Recommendations

Analyzes meeting effectiveness and suggests improvements:
- Evaluate meeting effectiveness based on duration, timing, attendees, and agenda
- Recommend optimal meeting times based on participant availability
- Suggest meeting duration optimizations
- Identify unnecessary or redundant meetings
- Find opportunities for async communication
- Suggest meeting consolidation and buffer time

### 3. Task Prioritization Algorithms

Implements algorithms to prioritize tasks:
- Multi-factor scoring based on deadlines, importance, and dependencies
- Consider user productivity patterns and energy levels
- Factor in calendar availability and time constraints
- Provide dynamic re-prioritization based on changing conditions
- Schedule tasks optimally considering energy patterns

### 4. Schedule Conflict Resolution

Detects and resolves scheduling conflicts:
- Automatic detection of time overlaps
- Travel time conflict detection
- Preparation time conflict detection
- Recurring event conflict detection
- Intelligent rescheduling algorithms with multiple resolution options
- Auto-resolution of minor conflicts

### 5. Productivity Insights Based on Historical Data

Generates actionable insights from historical data:
- Identify productivity trends and patterns
- Meeting overload detection
- Focus time opportunity identification
- Work-life balance analysis
- Task completion rate tracking
- After-hours and weekend work detection

## Usage

### Basic Usage

```typescript
import { 
  createTimeManagementOptimizationService,
  TimeManagementModelType
} from '@casper/ml/models/time-management';

// Create service with default configuration
const service = createTimeManagementOptimizationService();

// Analyze time management
const result = await service.analyzeTimeManagement({
  userId: 'user-123',
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-12-31'),
  events: calendarEvents,
  tasks: userTasks,
  analysisTypes: [
    TimeManagementModelType.CALENDAR_ANALYSIS,
    TimeManagementModelType.MEETING_OPTIMIZATION,
    TimeManagementModelType.TASK_PRIORITIZATION,
    TimeManagementModelType.CONFLICT_RESOLUTION,
    TimeManagementModelType.PRODUCTIVITY_INSIGHTS
  ],
  includeMeetingOptimization: true,
  includeTaskPrioritization: true,
  includeConflictResolution: true,
  includeProductivityInsights: true
});

console.log(result.calendarSummary.productivityScore);
console.log(result.meetingSuggestions);
console.log(result.insights);
```

### Custom Configuration

```typescript
import { 
  createTimeManagementOptimizationService,
  createFocusTimePreset
} from '@casper/ml/models/time-management';

// Create service with focus-time optimized preset
const service = createTimeManagementOptimizationService({
  ...createFocusTimePreset(),
  calendarAnalysis: {
    patternSensitivity: 0.85
  }
});
```

### Using Individual Services

```typescript
import { 
  createCalendarAnalysisService,
  createMeetingOptimizationService,
  createTaskPrioritizationService,
  createConflictResolutionService,
  createProductivityInsightsService
} from '@casper/ml/models/time-management';

// Calendar analysis
const calendarService = createCalendarAnalysisService();
const summary = calendarService.analyzeCalendar(userId, events, startDate, endDate);

// Meeting optimization
const meetingService = createMeetingOptimizationService();
const suggestions = meetingService.analyzeMeetings(events);

// Task prioritization
const taskService = createTaskPrioritizationService();
const prioritization = taskService.prioritizeTasks(tasks, events);

// Conflict resolution
const conflictService = createConflictResolutionService();
const conflicts = conflictService.detectConflicts(events);

// Productivity insights
const insightsService = createProductivityInsightsService();
const insights = insightsService.generateInsights(events, tasks, summary, suggestions);
```

## Configuration Presets

The module provides several configuration presets for different use cases:

| Preset | Description | Best For |
|--------|-------------|----------|
| `createBalancedPreset()` | Default balanced settings | Most users |
| `createConservativePreset()` | High-confidence, minimal disruption | Cautious optimization |
| `createAggressivePreset()` | More suggestions, lower thresholds | Power users |
| `createMeetingFocusedPreset()` | Optimized for heavy meeting schedules | Meeting-heavy roles |
| `createFocusTimePreset()` | Optimized for deep work time | Development/creative roles |

## Integration Points

### Google Calendar Integration

The module integrates with the existing Google Calendar service from `src/integrations/google/services/calendar.ts`:

```typescript
import { CalendarService } from '@casper/integrations/google/services/calendar';
import { createTimeManagementOptimizationService } from '@casper/ml/models/time-management';

// Get calendar events
const calendarService = new CalendarService(tokenManager);
const { events } = await calendarService.listEvents(userId, {
  timeMin: startDate.toISOString(),
  timeMax: endDate.toISOString()
});

// Analyze time management
const service = createTimeManagementOptimizationService();
const result = await service.analyzeTimeManagement({
  userId,
  startDate,
  endDate,
  events,
  // ...
});
```

### Vertex AI Infrastructure

The module is designed to integrate with the existing Vertex AI infrastructure:
- Uses the same patterns as other ML models in `src/ml/models/spending/`
- Supports feature store integration for pattern storage
- Compatible with Vertex AI model training pipelines
- Follows the same error handling and logging patterns

## API Reference

### TimeManagementOptimizationService

Main service class that orchestrates all components.

#### Methods

- `analyzeTimeManagement(request)` - Run comprehensive time management analysis
- `getCalendarAnalysisService()` - Get calendar analysis component
- `getMeetingOptimizationService()` - Get meeting optimization component
- `getTaskPrioritizationService()` - Get task prioritization component
- `getConflictResolutionService()` - Get conflict resolution component
- `getProductivityInsightsService()` - Get productivity insights component
- `getConfig()` - Get current configuration
- `updateConfig(config)` - Update configuration

### CalendarAnalysisService

Analyzes calendar data for productivity patterns.

#### Methods

- `analyzeCalendar(userId, events, startDate, endDate)` - Analyze calendar events
- `getHourlyProductivityBreakdown(blocks)` - Get hourly productivity data
- `getDailyMetrics(blocks, startDate, endDate)` - Get daily productivity metrics

### MeetingOptimizationService

Optimizes meetings for better productivity.

#### Methods

- `analyzeMeetings(events)` - Generate meeting optimization suggestions
- `analyzeMeetingEffectiveness(events)` - Analyze meeting effectiveness
- `findOptimalTimeSlots(duration, attendees, existingMeetings, preferredDates)` - Find best meeting times

### TaskPrioritizationService

Prioritizes and schedules tasks optimally.

#### Methods

- `prioritizeTasks(tasks, events, energyLevels)` - Prioritize tasks
- `reprioritizeTasks(tasks, completedTaskIds, newTasks, events)` - Dynamic re-prioritization
- `getTasksForDay(tasks, date, events)` - Get tasks for a specific day
- `getPriorityBreakdown(task, allTasks)` - Get priority score breakdown

### ConflictResolutionService

Detects and resolves scheduling conflicts.

#### Methods

- `detectConflicts(events)` - Detect all scheduling conflicts
- `resolveConflict(conflict, events, resolution)` - Resolve a specific conflict
- `autoResolveMinorConflicts(events)` - Auto-resolve minor conflicts
- `getConflictStatistics(events)` - Get conflict statistics

### ProductivityInsightsService

Generates productivity insights from data.

#### Methods

- `generateInsights(events, tasks, calendarSummary, meetingSuggestions, taskPrioritization, conflicts)` - Generate insights
- `calculateMetrics(events, tasks, period)` - Calculate productivity metrics

## Error Handling

All services implement consistent error handling patterns:
- Configuration validation with detailed error messages
- Graceful degradation when components are disabled
- Logging of warnings and errors with context
- Safe handling of missing or incomplete data

## Testing

The module follows the same testing patterns as other ML models in the project. See `tests/` directory for test examples.

## License

Part of the Casper project.