# Casper IAM Module - Main Resources
# Core IAM resources for the Casper project

# -----------------------------------------------------------------------
# Locals
# -----------------------------------------------------------------------

locals {
  # Combined service accounts from both legacy and microservice configurations
  all_service_accounts = merge(
    { for key, sa in var.service_accounts : key => {
      display_name = sa.display_name
      description  = sa.description
      disabled     = sa.disabled
      roles        = []
      custom_roles = []
    }},
    { for key, sa in var.microservice_accounts : key => {
      display_name = sa.display_name
      description  = sa.description
      disabled     = false
      roles        = sa.roles
      custom_roles = sa.custom_roles
    }}
  )

  # Resource naming helper
  name = var.name_suffix != "" ? "${var.name_prefix}-${var.name_suffix}" : var.name_prefix

  # Audit log filter
  audit_log_filter = compact(concat(
    ["protoPayload.methodName=\"google.iam\""],
    ["protoPayload.methodName=\"SetIamPolicy\""],
    ["protoPayload.methodName=\"TestIamPermissions\""],
    ["protoPayload.methodName=\"GetIamPolicy\""],
    ["resource.type=\"service_account\""],
    var.audit_log_include_permissions
  ))
}

# -----------------------------------------------------------------------
# Custom IAM Roles
# -----------------------------------------------------------------------

# Custom role for data processing operations
resource "google_project_iam_custom_role" "data_processor" {
  project     = var.project_id
  role_id     = "casperDataProcessor"
  title       = try(var.custom_roles["data_processor"].title, "Casper Data Processor Role")
  description = try(var.custom_roles["data_processor"].description, "Custom role for data processing operations with minimal required permissions")
  permissions = try(var.custom_roles["data_processor"].permissions, [
    # "bigtable.tables.readRows", # REMOVED - Bigtable not used
    # "bigtable.tables.mutateRows", # REMOVED - Bigtable not used
    "datastore.entities.get",
    "datastore.entities.list",
    "datastore.entities.create",
    "datastore.entities.update",
    "datastore.entities.delete",
    "storage.objects.get",
    "storage.objects.list",
    "storage.objects.create",
    "storage.objects.delete",
    "pubsub.topics.publish",
    "pubsub.subscriptions.consume",
  ])
  stage = try(var.custom_roles["data_processor"].stage, "GA")
}

# Custom role for API gateway operations
resource "google_project_iam_custom_role" "api_gateway" {
  project     = var.project_id
  role_id     = "casperApiGateway"
  title       = try(var.custom_roles["api_gateway"].title, "Casper API Gateway Role")
  description = try(var.custom_roles["api_gateway"].description, "Custom role for API gateway operations")
  permissions = try(var.custom_roles["api_gateway"].permissions, [
    "apigee.environments.get",
    "apigee.environments.list",
    "apigee.deployments.get",
    "apigee.deployments.list",
    "apigee.apiproducts.get",
    "apigee.apiproducts.list",
    "apigee.developers.get",
    "apigee.developers.list",
    "servicemanagement.services.get",
    "servicemanagement.services.list",
    "serviceusage.services.get",
    "serviceusage.services.list",
  ])
  stage = try(var.custom_roles["api_gateway"].stage, "GA")
}

# Custom role for ML/AI operations
resource "google_project_iam_custom_role" "ml_operator" {
  project     = var.project_id
  role_id     = "casperMLOperator"
  title       = try(var.custom_roles["ml_operator"].title, "Casper ML Operator Role")
  description = try(var.custom_roles["ml_operator"].description, "Custom role for ML/AI operations with minimal permissions")
  permissions = try(var.custom_roles["ml_operator"].permissions, [
    "aiplatform.models.get",
    "aiplatform.models.list",
    "aiplatform.endpoints.get",
    "aiplatform.endpoints.list",
    "aiplatform.endpoints.predict",
    "aiplatform.batchPredictionJobs.get",
    "aiplatform.batchPredictionJobs.list",
    "aiplatform.batchPredictionJobs.create",
    "storage.objects.get",
    "storage.objects.list",
  ])
  stage = try(var.custom_roles["ml_operator"].stage, "GA")
}

# Custom role for monitoring and observability
resource "google_project_iam_custom_role" "monitoring_operator" {
  project     = var.project_id
  role_id     = "casperMonitoringOperator"
  title       = try(var.custom_roles["monitoring_operator"].title, "Casper Monitoring Operator Role")
  description = try(var.custom_roles["monitoring_operator"].description, "Custom role for monitoring and observability operations")
  permissions = try(var.custom_roles["monitoring_operator"].permissions, [
    "monitoring.dashboards.get",
    "monitoring.dashboards.list",
    "monitoring.metricDescriptors.get",
    "monitoring.metricDescriptors.list",
    "monitoring.timeSeries.list",
    "monitoring.alertPolicies.get",
    "monitoring.alertPolicies.list",
    "logging.logEntries.list",
    "logging.logs.list",
    "logging.logMetrics.get",
    "logging.logMetrics.list",
  ])
  stage = try(var.custom_roles["monitoring_operator"].stage, "GA")
}

# Custom role for CI/CD operations
resource "google_project_iam_custom_role" "cicd_operator" {
  project     = var.project_id
  role_id     = "casperCICDOperator"
  title       = try(var.custom_roles["cicd_operator"].title, "Casper CI/CD Operator Role")
  description = try(var.custom_roles["cicd_operator"].description, "Custom role for CI/CD pipeline operations")
  permissions = try(var.custom_roles["cicd_operator"].permissions, [
    "cloudbuild.builds.create",
    "cloudbuild.builds.get",
    "cloudbuild.builds.list",
    "cloudbuild.builds.update",
    "artifactregistry.repositories.get",
    "artifactregistry.repositories.list",
    "artifactregistry.dockerimages.get",
    "artifactregistry.dockerimages.list",
    "artifactregistry.versions.get",
    "artifactregistry.versions.list",
    "storage.objects.get",
    "storage.objects.list",
    "storage.objects.create",
  ])
  stage = try(var.custom_roles["cicd_operator"].stage, "GA")
}

# Additional custom roles from variable input (excluding the built-in ones)
resource "google_project_iam_custom_role" "additional" {
  for_each = {
    for k, v in var.custom_roles : k => v
    if !contains(["data_processor", "api_gateway", "ml_operator", "monitoring_operator", "cicd_operator"], k)
  }
  project     = var.project_id
  role_id     = "casper${replace(title(replace(each.key, "_", " ")), " ", "")}"
  title       = each.value.title
  description = each.value.description
  permissions = each.value.permissions
  stage       = each.value.stage

}

# -----------------------------------------------------------------------
# Service Accounts
# -----------------------------------------------------------------------

# Create service accounts for microservices
resource "google_service_account" "microservice" {
  for_each     = local.all_service_accounts
  project      = var.project_id
  account_id   = "${local.name}-${each.key}"
  display_name = each.value.display_name
  description  = each.value.description
  disabled     = each.value.disabled
}

# -----------------------------------------------------------------------
# IAM Role Bindings for Service Accounts
# -----------------------------------------------------------------------

# Bind predefined roles to microservice accounts
resource "google_project_iam_member" "microservice_roles" {
  for_each = merge([
    for sa_key, sa in local.all_service_accounts : {
      for role in sa.roles : "${sa_key}-${role}" => {
        sa_key = sa_key
        role   = role
      }
    }
  ]...)

  project = var.project_id
  role    = each.value.role
  member  = "serviceAccount:${google_service_account.microservice[each.value.sa_key].email}"
}

# Bind custom roles to microservice accounts
resource "google_project_iam_member" "microservice_custom_roles" {
  for_each = merge([
    for sa_key, sa in local.all_service_accounts : {
      for custom_role in sa.custom_roles : "${sa_key}-${custom_role}" => {
        sa_key    = sa_key
        role_name = custom_role
      }
    }
  ]...)

  project = var.project_id
  role    = "projects/${var.project_id}/roles/${each.value.role_name}"
  member  = "serviceAccount:${google_service_account.microservice[each.value.sa_key].email}"

  depends_on = [
    google_project_iam_custom_role.data_processor,
    google_project_iam_custom_role.api_gateway,
    google_project_iam_custom_role.ml_operator,
    google_project_iam_custom_role.monitoring_operator,
    google_project_iam_custom_role.cicd_operator,
  ]
}

# Additional role bindings from variable
resource "google_project_iam_member" "additional_bindings" {
  for_each = var.role_bindings

  project = var.project_id
  role    = each.value.role
  member  = each.value.members[0]

  dynamic "condition" {
    for_each = each.value.condition_name != null ? [1] : []
    content {
      title      = each.value.condition_name
      expression = each.value.condition_expr
    }
  }
}

# -----------------------------------------------------------------------
# KMS & Secret Manager Access Bindings
# -----------------------------------------------------------------------

# Grant KMS encrypt/decrypt access to configured service accounts
resource "google_project_iam_member" "kms_encrypter_decrypter" {
  for_each = var.kms_encrypter_decrypter_members

  project = var.project_id
  role    = "roles/cloudkms.cryptoKeyEncrypterDecrypter"
  member  = each.value
}

# Grant Secret Manager accessor role to configured service accounts
resource "google_project_iam_member" "secret_accessor" {
  for_each = var.secret_accessor_members

  project = var.project_id
  role    = "roles/secretmanager.secretAccessor"
  member  = each.value
}

# -----------------------------------------------------------------------
# Service Account Keys (Optional - for non-workload identity scenarios)
# -----------------------------------------------------------------------

resource "google_service_account_key" "microservice_keys" {
  for_each           = var.create_service_account_keys ? google_service_account.microservice : {}
  service_account_id = each.value.name
  public_key_type    = "TYPE_X509_PEM_FILE"

}

# -----------------------------------------------------------------------
# Key Rotation Configuration via Organization Policies
# -----------------------------------------------------------------------

# Organization policy to restrict service account key age
resource "google_project_organization_policy" "service_account_key_restriction" {
  count      = var.enable_key_rotation && var.enable_organization_policies ? 1 : 0
  project    = var.project_id
  constraint = "iam.disableServiceAccountKeyCreation"

  boolean_policy {
    enforced = var.disable_service_account_key_creation
  }
}

# Organization policy to restrict allowed key types
resource "google_project_organization_policy" "allowed_key_types" {
  count      = var.enable_key_rotation && var.enable_organization_policies && length(var.allowed_service_account_key_types) > 0 ? 1 : 0
  project    = var.project_id
  constraint = "iam.allowedServiceAccountKeyTypes"

  list_policy {
    allow {
      values = var.allowed_service_account_key_types
    }
  }
}

# -----------------------------------------------------------------------
# Audit Logging Configuration
# -----------------------------------------------------------------------

# Audit log sink for IAM operations
resource "google_project_iam_audit_config" "audit_config" {
  count   = var.enable_audit_logging ? 1 : 0
  project = var.project_id
  service = "allServices"

  audit_log_config {
    log_type = "ADMIN_READ"
  }

  audit_log_config {
    log_type = "DATA_READ"
  }

  audit_log_config {
    log_type = "DATA_WRITE"
  }
}

# Pub/Sub topic for audit log exports
resource "google_pubsub_topic" "audit_logs" {
  count   = var.enable_audit_logging && var.audit_log_sink_destination == "" ? 1 : 0
  project = var.project_id
  name    = "${local.name}-audit-logs"


  message_retention_duration = "604800s" # 7 days
}

# Log sink for IAM audit logs
resource "google_logging_project_sink" "iam_audit_sink" {
  count                  = var.enable_audit_logging ? 1 : 0
  project                = var.project_id
  name                   = "${local.name}-iam-audit-sink"
  destination            = var.audit_log_sink_destination != "" ? var.audit_log_sink_destination : "pubsub.googleapis.com/${google_pubsub_topic.audit_logs[0].id}"
  filter                 = length(local.audit_log_filter) > 0 ? join(" OR ", local.audit_log_filter) : "protoPayload.methodName:\"google.iam\""
  unique_writer_identity = true

  # Exclude specific services if configured
  dynamic "exclusions" {
    for_each = var.audit_log_exclude_services
    content {
      name        = "exclude-${exclusions.value}"
      description = "Exclude ${exclusions.value} from audit logging"
      filter      = "protoPayload.serviceName=\"${exclusions.value}\""
    }
  }
}

# Grant log writer permissions to the sink
resource "google_project_iam_member" "audit_sink_writer" {
  count   = var.enable_audit_logging && var.audit_log_sink_destination == "" ? 1 : 0
  project = var.project_id
  role    = "roles/pubsub.publisher"
  member  = google_logging_project_sink.iam_audit_sink[0].writer_identity
}

# -----------------------------------------------------------------------
# Workload Identity Federation (Optional)
# -----------------------------------------------------------------------

# Workload Identity Pools
resource "google_iam_workload_identity_pool" "pools" {
  for_each                  = var.workload_identity_pools
  project                   = var.project_id
  workload_identity_pool_id = "${local.name}-${each.key}"
  display_name              = each.value.display_name
  description               = each.value.description

}

# Workload Identity Providers
resource "google_iam_workload_identity_pool_provider" "providers" {
  for_each                           = var.workload_identity_providers
  project                            = var.project_id
  workload_identity_pool_id          = each.value.pool_id
  workload_identity_pool_provider_id = each.value.provider_id
  display_name                       = each.key
  attribute_mapping                  = each.value.attribute_mapping
  attribute_condition                = each.value.attribute_condition

  oidc {
    issuer_uri = each.value.issuer_uri
  }
}

# -----------------------------------------------------------------------
# Security Monitoring - Log-based Metrics
# -----------------------------------------------------------------------

# Log-based metric for service account key creation
resource "google_logging_metric" "sa_key_creation" {
  count   = var.enable_audit_logging ? 1 : 0
  project = var.project_id
  name    = "${local.name}/iam/sa_key_creation"
  filter  = "protoPayload.methodName=\"google.iam.admin.v1.CreateServiceAccountKey\" resource.type=\"service_account\""
  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
    unit        = "1"
    labels {
      key         = "service_account_id"
      value_type  = "STRING"
      description = "The service account ID where key was created"
    }
  }
  label_extractors = {
    "service_account_id" = "REGEXP_EXTRACT(protoPayload.resourceName, \"projects/.+/serviceAccounts/(.+)\")"
  }
}

# Log-based metric for IAM policy changes
resource "google_logging_metric" "iam_policy_changes" {
  count   = var.enable_audit_logging ? 1 : 0
  project = var.project_id
  name    = "${local.name}/iam/policy_changes"
  filter  = "protoPayload.methodName=\"SetIamPolicy\" protoPayload.@type=\"type.googleapis.com/google.cloud.audit.AuditLog\""
  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
    unit        = "1"
    labels {
      key         = "changed_role"
      value_type  = "STRING"
      description = "The role that was changed"
    }
  }
  label_extractors = {
    "changed_role" = "REGEXP_EXTRACT(protoPayload.response.bindings[0].role, \"roles/(.+)\")"
  }
}

# Log-based metric for service account impersonation
resource "google_logging_metric" "sa_impersonation" {
  count   = var.enable_audit_logging ? 1 : 0
  project = var.project_id
  name    = "${local.name}/iam/sa_impersonation"
  filter  = "protoPayload.methodName=\"GenerateAccessToken\" protoPayload.authenticationInfo.principalEmail!=\"\""
  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
    unit        = "1"
    labels {
      key         = "impersonated_sa"
      value_type  = "STRING"
      description = "The service account that was impersonated"
    }
  }
  label_extractors = {
    "impersonated_sa" = "REGEXP_EXTRACT(protoPayload.request.name, \"projects/.+/serviceAccounts/(.+)\")"
  }
}
