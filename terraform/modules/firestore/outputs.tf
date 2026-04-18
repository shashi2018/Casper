# Casper Firestore Module - Outputs
# Output values for the Firestore module

# -----------------------------------------------------------------------
# Database Outputs
# -----------------------------------------------------------------------

output "database_id" {
  description = "The Firestore database ID"
  value       = google_firestore_database.main.name
}

output "database_name" {
  description = "The full resource name of the Firestore database"
  value       = google_firestore_database.main.id
}

output "database_location" {
  description = "The location of the Firestore database"
  value       = google_firestore_database.main.location_id
}

output "database_type" {
  description = "The type of the Firestore database"
  value       = google_firestore_database.main.type
}

output "database_url" {
  description = "The URL of the Firestore database in Google Cloud Console"
  value       = "https://console.cloud.google.com/firestore/data/${google_firestore_database.main.name}?project=${var.project_id}"
}

# -----------------------------------------------------------------------
# Security Rules Outputs
# -----------------------------------------------------------------------

output "security_rules_deployed" {
  description = "Whether security rules were deployed"
  value       = var.enable_security_rules
}

output "security_rules_file" {
  description = "Path to the deployed security rules file"
  value       = var.enable_security_rules ? var.security_rules_file : null
}

# -----------------------------------------------------------------------
# Index Outputs
# -----------------------------------------------------------------------

output "indexes_deployed" {
  description = "Whether indexes were deployed"
  value       = var.enable_indexes
}

output "composite_index_count" {
  description = "Number of composite indexes created"
  value       = var.enable_indexes ? length(google_firestore_index.composite_indexes) : 0
}

output "index_names" {
  description = "Names of created composite indexes"
  value       = var.enable_indexes ? {
    for k, v in google_firestore_index.composite_indexes : k => v.name
  } : {}
}

# -----------------------------------------------------------------------
# Backup Outputs
# -----------------------------------------------------------------------

output "backup_enabled" {
  description = "Whether automated backups are enabled"
  value       = var.enable_backup
}

output "backup_schedule_name" {
  description = "The name of the backup schedule"
  value       = var.enable_backup ? google_firestore_backup_schedule.main[0].name : null
}

output "backup_retention_days" {
  description = "Number of days backups are retained"
  value       = var.backup_retention_days
}

# -----------------------------------------------------------------------
# IAM Outputs
# -----------------------------------------------------------------------

output "firestore_user_service_accounts" {
  description = "List of service accounts with Firestore user access"
  value       = var.firestore_user_service_accounts
}

output "firestore_owner_service_accounts" {
  description = "List of service accounts with Firestore owner access"
  value       = var.firestore_owner_service_accounts
}

output "firestore_viewer_service_accounts" {
  description = "List of service accounts with Firestore viewer access"
  value       = var.firestore_viewer_service_accounts
}

# -----------------------------------------------------------------------
# Collection Names
# -----------------------------------------------------------------------

output "collection_names" {
  description = "Map of main collection names for reference"
  value = {
    users          = "users"
    financial_data = "financial_data"
    health_data    = "health_data"
    system_data    = "system_data"
  }
}

output "subcollection_names" {
  description = "Map of subcollection names for reference"
  value = {
    financial_data = {
      transactions = "transactions"
      budgets      = "budgets"
    }
    health_data = {
      activities = "activities"
      meals      = "meals"
      metrics    = "metrics"
    }
    system_data = {
      logs      = "logs"
      analytics = "analytics"
      errors    = "errors"
    }
  }
}
