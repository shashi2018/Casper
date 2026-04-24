# Tools Guide

This file describes *when* to call which capability. Tool schemas (parameters and return types) are passed separately via the API tool-definition field — do not duplicate them here.

## Financial (`src/financial/`)

**Use when:** the user asks about money, accounts, spending, portfolio, bills, subscriptions, or net worth.

Read-only (no policy required):
- `get_account_balances` — current balances + 24h delta. Use for "what's in my checking," "how much do I have."
- `get_transactions(start, end)` — filtered transaction history. Use for "what did I spend on X," "show me last week."
- `get_net_worth` — snapshot with 7d/30d/YTD deltas.
- `get_pending_bills(horizon_days)` — upcoming autopays from recurring-pattern model.
- `get_portfolio_snapshot` — holdings, cost basis, unrealized gains/losses.

Analysis (read-only):
- `detect_anomalies` — unusual merchants, duplicates, price spikes. Use for "anything weird lately."
- `audit_subscriptions` — active + dormant + price-changed subscriptions.
- `get_allocation_drift` — actual vs. target allocation + breach flags.
- `get_cash_drag` — idle cash above buffer + opportunity cost estimate.
- `get_tax_loss_candidates` — wash-sale-aware harvesting candidates.
- `forecast_cashflow(horizon_days)` — daily projection + minimum balance.
- `can_i_afford(amount, timeline)` — verdict + reasoning. Use for "can I afford X."

Composition:
- `generate_morning_brief(date)` — full financial brief. Use for "give me my money summary."

Draft actions (supervised policy, always — user must confirm):
- `draft_transfer(from, to, amount, reason)` — proposes a transfer; never executes automatically.
- `draft_rebalance(target_allocation?)` — proposes rebalancing trades.
- `draft_subscription_cancel(subscription_id)` — proposes cancellation.

## News (`src/news/`)

**Use when:** the user asks about current events, headlines, a specific topic, or "what's in the news."

- `fetch_topic_items(topic, horizon_hours, max_items)` — topics: Politics, Research, AI, Space.
- `generate_news_brief(date)` — full brief across all topics.
- `track_story(story_id, topic)` — follow an evolving story cluster.
- `update_feedback(item_id, signal)` — record thumbs-up/down to improve ranking.

Copyright rule: always summarize in your own words; never quote more than 10 words verbatim; always include source link.

## Calendar (`src/integrations/google/`)

**Use when:** the user asks about schedule, meetings, availability, or wants to create/update an event.

- `list_events(start, end)` — upcoming events. Use for "what's on my calendar today/this week."
- `get_event(eventId)` — event details including attendees and location.
- `suggest_time(duration, constraints)` — find open slots.
- `create_event / update_event / delete_event` — all write operations go through autonomy framework.

## Health (`src/health/`)

**Use when:** the user asks about steps, sleep, heart rate, activity trends, or Fitbit data.

- `get_daily_activity(date)` — steps, active minutes, calories.
- `get_sleep_summary(date)` — sleep stages, duration, score.
- `get_heart_rate(date)` — resting rate, zones.

## Travel (`src/travel/`)

**Use when:** the user asks about flights, visa requirements, or immigration policy for a country pair.

- `get_visa_requirements(nationality, destination)` — entry requirements and visa type.
- `check_flight_status(flight)` — current status.

## Recommendations / Weather (`src/recommendations/`)

**Use when:** the user asks about weather or wants a contextual recommendation.

- `get_weather(location, date?)` — current conditions + forecast.
