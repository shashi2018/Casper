# Casper Firestore Module - Main Resources
# Firestore database, indexes, and security rules for the Casper application

# -----------------------------------------------------------------------
# Locals
# -----------------------------------------------------------------------

locals {
  # Resource naming helper
  name = var.name_suffix != "" ? "${var.name_prefix}-${var.name_suffix}" : var.name_prefix

  # Common labels
  labels = merge(var.common_labels, {
    managed-by = "terraform"
    component  = "firestore"
  })
}

# -----------------------------------------------------------------------
# Firestore Database
# -----------------------------------------------------------------------

resource "google_firestore_database" "main" {
  project                     = var.project_id
  name                        = var.database_id
  location_id                 = var.location_id
  type                        = var.type
  app_engine_integration_mode = var.app_engine_integration_mode
  concurrency_mode            = "OPTIMISTIC"
  delete_protection_state     = var.delete_protection_state
  point_in_time_recovery_enable = var.point_in_time_recovery_enable

  labels = local.labels

  lifecycle {
    prevent_destroy = true
  }
}

# -----------------------------------------------------------------------
# Firestore Security Rules
# -----------------------------------------------------------------------

resource "google_firestore_rules" "main" {
  count   = var.enable_security_rules ? 1 : 0
  project = var.project_id
  name    = "cloud.firestore/${var.database_id}"

  ruleset_source {
    files {
      name    = "firestore.rules"
      content = file("${path.module}/${var.security_rules_file}")
    }
  }

  depends_on = [google_firestore_database.main]
}

# -----------------------------------------------------------------------
# Firestore Indexes
# -----------------------------------------------------------------------

# Note: Firestore indexes are typically managed via the Firebase CLI or
# the gcloud CLI. This resource uses the google_firestore_index resource
# for individual index creation.
# 
# For production, consider using the Firebase CLI to deploy indexes:
# firebase deploy --only firestore:indexes
#
# The indexes/firestore.indexes.json file serves as the source of truth
# and can be deployed via CI/CD pipeline.

# Create individual composite indexes
resource "google_firestore_index" "composite_indexes" {
  for_each = var.enable_indexes ? {
    for idx in local.all_indexes : "${idx.collection_group}-${join("-", [for f in idx.fields : "${f.field_path}-${f.order != null ? f.order : f.array_config}"])}" => idx
  } : {}

  project            = var.project_id
  collection         = each.value.collection_group
  query_scope        = each.value.query_scope

  dynamic "fields" {
    for_each = each.value.fields
    content {
      field_path   = fields.value.field_path
      order        = lookup(fields.value, "order", null)
      array_config = lookup(fields.value, "array_config", null)
    }
  }

  depends_on = [google_firestore_database.main]
}

# Local variable to flatten indexes from the JSON file
locals {
  # Read indexes from JSON file if it exists
  indexes_from_file = try(jsondecode(file("${path.module}/${var.indexes_file}")).indexes, [])
  
  # Combine file indexes with custom indexes
  all_indexes = concat(local.indexes_from_file, var.custom_indexes)
}

# -----------------------------------------------------------------------
# Firestore Field Overrides (TTL, etc.)
# -----------------------------------------------------------------------

resource "google_firestore_field" "field_overrides" {
  for_each = {
    for override in var.field_overrides : "${override.collection_group}-${override.field_path}" => override
  }

  project           = var.project_id
  collection        = each.value.collection_group
  field             = each.value.field_path
  ttl_config        = each.value.ttl_config

  dynamic "indexes" {
    for_each = each.value.indexes
    content {
      order        = lookup(indexes.value, "order", null)
      array_config = lookup(indexes.value, "array_config", null)
      query_scope  = indexes.value.query_scope
    }
  }

  depends_on = [google_firestore_database.main]
}

# -----------------------------------------------------------------------
# Firestore Backup Schedule
# -----------------------------------------------------------------------

resource "google_firestore_backup_schedule" "main" {
  count   = var.enable_backup ? 1 : 0
  project = var.project_id

  daily_recurrence {}

  retention = "${var.backup_retention_days * 86400}s"

  database = google_firestore_database.main.name

  depends_on = [google_firestore_database.main]
}

# -----------------------------------------------------------------------
# IAM Bindings for Firestore Access
# -----------------------------------------------------------------------

# Grant Firestore user role to service accounts that need read/write access
resource "google_project_iam_member" "firestore_user" {
  for_each = toset(var.firestore_user_service_accounts)

  project = var.project_id
  role    = "roles/datastore.user"
  member  = each.value
}

# Grant Firestore owner role to admin service accounts
resource "google_project_iam_member" "firestore_owner" {
  for_each = toset(var.firestore_owner_service_accounts)

  project = var.project_id
  role    = "roles/datastore.owner"
  member  = each.value
}

# Grant Firestore viewer role to read-only service accounts
resource "google_project_iam_member" "firestore_viewer" {
  for_each = toset(var.firestore_viewer_service_accounts)

  project = var.project_id
  role    = "roles/datastore.viewer"
  member  = each.value
}

# -----------------------------------------------------------------------
# Firestore Index Deployment Script (Optional)
# -----------------------------------------------------------------------

# This null_resource can be used to deploy indexes via the Firebase CLI
# when the indexes file changes. This is an alternative to using the
# google_firestore_index resources.

resource "null_resource" "deploy_indexes" {
  count = var.enable_indexes && var.deploy_indexes_via_cli ? 1 : 0

  triggers = {
    indexes_hash = md5(file("${path.module}/${var.indexes_file}"))
  }

  provisioner "local-exec" {
    command = <<-EOT
      echo "Deploying Firestore indexes..."
      firebase firestore:indexes > /tmp/current-indexes.json 2>/dev/null || true
      firebase deploy --only firestore:indexes --project ${var.project_id}
    EOT

    environment = {
      GOOGLE_CLOUD_PROJECT = var.project_id
    }
  }

  depends_on = [google_firestore_database.main]
}

# -----------------------------------------------------------------------
# Firestore Security Rules Deployment Script (Optional)
# -----------------------------------------------------------------------

resource "null_resource" "deploy_security_rules" {
  count = var.enable_security_rules && var.deploy_rules_via_cli ? 1 : 0

  triggers = {
    rules_hash = md5(file("${path.module}/${var.security_rules_file}"))
  }

  provisioner "local-exec" {
    command = <<-EOT
      echo "Deploying Firestore security rules..."
      firebase deploy --only firestore:rules --project ${var.project_id}
    EOT

    environment = {
      GOOGLE_CLOUD_PROJECT = var.project_id
    }
  }

  depends_on = [google_firestore_database.main]
}
