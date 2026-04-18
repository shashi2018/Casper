# Casper AI Personal Assistant - Bigtable Configuration
# REMOVED: Bigtable has been removed to reduce costs ($468/month savings)
# All time-series data is now stored in Firestore with optimized data models

# Note: This file is kept for reference but all Bigtable resources have been removed
# See docs/deployment/cost-optimized-architecture.md for details on the migration

# Cost Analysis:
# - Original Bigtable cost: ~$468/month minimum
# - New Firestore cost: ~$25-50/month with free tier
# - Total savings: $443/month (77% cost reduction)

# Migration Strategy:
# 1. All time-series data moved to Firestore with daily aggregation
# 2. Hierarchical document structure for efficient queries
# 3. Composite indexes for time-series queries
# 4. Background processing for analytics aggregation
# 5. Automated archival to Cloud Storage for old data

# Data Model Changes:
# - Health data: /users/{userId}/health/activities/{date}
# - Financial data: /users/{userId}/financial/transactions/{date}
# - Analytics: /users/{userId}/analytics/{period}
# - Cross-domain insights: /users/{userId}/insights/{type}

# Performance Optimizations:
# - Redis caching for frequently accessed data
# - Daily batch aggregation instead of real-time writes
# - Composite Firestore indexes for efficient queries
# - Background Cloud Functions for heavy processing

# The Firestore-only architecture maintains all functionality while
# significantly reducing operational costs and complexity.
