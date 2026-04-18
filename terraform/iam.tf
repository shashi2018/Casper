# Casper AI Personal Assistant - IAM Configuration
# Uses the modular IAM module for comprehensive IAM management

# -----------------------------------------------------------------------
# Locals for IAM Module Configuration
# -----------------------------------------------------------------------

locals {
  # Legacy service accounts (maintained for backward compatibility)
  legacy_service_accounts = {
    casper-app = {
      display_name = "Casper Application Service Account"
      description  = "Service account for the Casper AI Assistant application"
    }
    casper-ci = {
      display_name = "Casper CI/CD Service Account"
      description  = "Service account for CI/CD pipeline operations"
    }
    casper-monitoring = {
      display_name = "Casper Monitoring Service Account"
      description  = "Service account for monitoring and alerting"
    }
  }

  # Microservice-specific service accounts with granular permissions
  microservice_accounts = {
    api-gateway = {
      display_name = "Casper API Gateway Service"
      description  = "Service account for API gateway and Cloud Run operations"
      roles = [
        "roles/run.invoker",
        "roles/cloudfunctions.invoker",
        "roles/datastore.user",
        "roles/logging.logWriter",
        "roles/aiplatform.user",
      ]
      custom_roles = ["casperApiGateway"]
    }
    data-pipeline = {
      display_name = "Casper Data Pipeline Service"
      description  = "Service account for data processing and ETL operations"
      roles = [
        "roles/pubsub.publisher",
        "roles/pubsub.subscriber",
      ]
      custom_roles = ["casperDataProcessor"]
    }
    ml-service = {
      display_name = "Casper ML Service"
      description  = "Service account for ML/AI model operations"
      roles = [
        "roles/storage.objectViewer",
      ]
      custom_roles = ["casperMLOperator"]
    }
    monitoring = {
      display_name = "Casper Monitoring Service"
      description  = "Service account for monitoring and observability"
      roles = [
        "roles/monitoring.viewer",
        "roles/logging.logWriter",
      ]
      custom_roles = ["casperMonitoringOperator"]
    }
    cicd = {
      display_name = "Casper CI/CD Service"
      description  = "Service account for CI/CD pipeline operations"
      roles = [
        "roles/cloudbuild.builds.builder",
        "roles/artifactregistry.writer",
        "roles/iam.serviceAccountUser",
      ]
      custom_roles = ["casperCICDOperator"]
    }
  }

  # Custom role definitions (additional to module defaults)
  custom_roles = {}

  # Additional role bindings with conditions
  role_bindings = {
    # Example: Time-limited access for developers
    # developer-temp-access = {
    #   role           = "roles/editor"
    #   members        = ["group:developers@example.com"]
    #   condition_name = "business_hours_only"
    #   condition_expr = "request.time.getHours() >= 9 && request.time.getHours() <= 17"
    # }
  }
}

# -----------------------------------------------------------------------
# IAM Module
# -----------------------------------------------------------------------

module "iam" {
  source = "./modules/iam"

  project_id  = var.project_id
  environment = var.environment

  # Service accounts
  service_accounts      = local.legacy_service_accounts
  microservice_accounts = local.microservice_accounts

  # Custom roles
  custom_roles  = local.custom_roles
  role_bindings = local.role_bindings

  # Key rotation configuration
  enable_key_rotation          = true
  key_rotation_period_days     = 90
  max_keys_per_service_account = 2
  create_service_account_keys  = false # Use workload identity instead

  # Audit logging configuration
  enable_audit_logging       = true
  audit_log_sink_type        = "pubsub"
  audit_log_exclude_services = []

  # Organization policies
  disable_service_account_key_creation = false # Set true to disable key creation entirely

  # Naming
  name_prefix = "casper"
  name_suffix = var.environment

  # Labels
  common_labels = local.common_labels
}
