# Casper AI Personal Assistant - Cloud Run Deployment
# Wires the bot module to deploy the Telegram bot as a Cloud Run service

# -----------------------------------------------------------------------
# Container image variable
# -----------------------------------------------------------------------

variable "container_image" {
  description = "Full container image URL to deploy"
  type        = string
  default     = "us-central1-docker.pkg.dev/casper-2369/casper-docker/casper-api:latest"
}

variable "cloud_run_min_instances" {
  description = "Minimum Cloud Run instances (set to 1 to avoid cold starts)"
  type        = number
  default     = 1
}

variable "cloud_run_max_instances" {
  description = "Maximum Cloud Run instances"
  type        = number
  default     = 20
}

# -----------------------------------------------------------------------
# Bot / Cloud Run module
# -----------------------------------------------------------------------

module "bot" {
  source = "./modules/bot"

  project_id  = var.project_id
  region      = var.region
  environment = var.environment

  container_image       = var.container_image
  webhook_url           = "https://casper-bot-54afjmwjhq-uc.a.run.app"
  webhook_path          = "/webhook"
  service_account_email = module.iam.service_accounts["api-gateway"].email

  # Secret Manager secret names (created in secrets.tf / Secret Manager)
  bot_token_secret_name      = "casper-telegram-bot-token"
  webhook_secret_name        = "casper-webhook-secret-token"
  admin_user_ids_secret_name = "casper-admin-user-ids"

  # Additional secrets injected as env vars
  additional_secrets = {
    PLAID_CLIENT_ID            = "casper-plaid-client-id"
    PLAID_SECRET               = "casper-plaid-secret"
    GOOGLE_OAUTH_CLIENT_SECRET = "casper-google-oauth-secret"
    JWT_SECRET                 = "casper-jwt-secret"
    GEMINI_API_KEY             = "casper-gemini-api-key"
    FITBIT_CLIENT_ID           = "casper-fitbit-client-id"
    FITBIT_CLIENT_SECRET       = "casper-fitbit-client-secret"
    CASPER_SHORTCUT_SECRET     = "casper-shortcut-secret"
    CASPER_DEVICE_JWT_SECRET   = "casper-device-jwt-secret"
  }

  # Cloud Run sizing
  cpu_limit             = "1000m"
  memory_limit          = "512Mi"
  min_instances         = var.cloud_run_min_instances
  max_instances         = var.cloud_run_max_instances
  container_concurrency = 100
  timeout               = "300s"

  # VPC — connect to the VPC Serverless Connector (full resource ID required)
  vpc_connector_name = google_vpc_access_connector.casper_connector.id
  vpc_egress_setting = "PRIVATE_RANGES_ONLY"

  common_labels = {
    project     = "casper"
    environment = var.environment
    managed-by  = "terraform"
  }

  # Additional env vars not covered by the module defaults
  additional_env_vars = {
    GOOGLE_CLOUD_PROJECT              = var.project_id
    GCP_PROJECT                       = var.project_id
    GCP_PROJECT_ID                    = var.project_id
    GOOGLE_CLOUD_REGION               = var.region
    FIRESTORE_DATABASE_ID             = "(default)"
    VERTEX_AI_REGION                  = var.region
    VERTEX_AI_API_ENDPOINT            = "${var.region}-aiplatform.googleapis.com"
    PLAID_ENVIRONMENT                 = "sandbox"
    PLAID_CLIENT_NAME                 = "Casper"
    PLAID_DEFAULT_COUNTRY_CODES       = "US"
    PLAID_WEBHOOK_BASE_URL            = "https://casper-bot-54afjmwjhq-uc.a.run.app"
    GOOGLE_OAUTH_REDIRECT_URI         = "https://casper-bot-54afjmwjhq-uc.a.run.app/auth/google/callback"
    KMS_LOCATION                      = "global"
    ENCRYPTION_KEY_RING               = "casper-prod-user-data-keyring"
    ENCRYPTION_KEY_NAME               = "casper-prod-user-pii-key"
    PLAID_ENCRYPTION_KEY_ID           = "projects/casper-2369/locations/global/keyRings/casper-prod-financial-data-keyring/cryptoKeys/casper-prod-payment-key"
    DEK_KEK_RESOURCE_ID               = "projects/casper-2369/locations/global/keyRings/casper-prod-dek-keyring/cryptoKeys/casper-prod-dek-kek"
    GOOGLE_OAUTH_CLIENT_ID            = "380451803469-e0snk3n3r7nggt21qlqggdct15v6p5ha.apps.googleusercontent.com"
    LOG_LEVEL                         = "info"
    AUDIT_LOG_ENABLED                 = "true"
    GDPR_ENABLED                      = "true"
    MFA_ENABLED                       = "true"
  }

  depends_on = [
    module.iam,
    module.kms,
    module.secrets,
    google_redis_instance.casper_cache,
  ]
}

# -----------------------------------------------------------------------
# Cloud Run outputs
# -----------------------------------------------------------------------

output "cloud_run_url" {
  description = "The deployed Cloud Run service URL"
  value       = module.bot.service_url
}

output "cloud_run_service_name" {
  description = "Cloud Run service name"
  value       = module.bot.service_name
}
