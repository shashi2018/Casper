# Casper Telegram Bot - Cloud Run Terraform Variables

# -----------------------------------------------------------------------
# Required Variables
# -----------------------------------------------------------------------

variable "project_id" {
  description = "GCP project ID"
  type        = string
}

variable "region" {
  description = "GCP region for Cloud Run"
  type        = string
  default     = "us-central1"
}

variable "service_account_email" {
  description = "Service account email for Cloud Run"
  type        = string
}

variable "container_image" {
  description = "Container image URL for the bot service"
  type        = string
}

variable "webhook_url" {
  description = "Public URL for the Telegram webhook"
  type        = string
}

# -----------------------------------------------------------------------
# Secret Manager References
# -----------------------------------------------------------------------

variable "bot_token_secret_name" {
  description = "Secret Manager secret name for Telegram bot token"
  type        = string
}

variable "webhook_secret_name" {
  description = "Secret Manager secret name for webhook secret token"
  type        = string
}

variable "admin_user_ids_secret_name" {
  description = "Secret Manager secret name for admin user IDs"
  type        = string
}

variable "bot_token_for_setup" {
  description = "Bot token for webhook setup (use with caution, prefer manual setup)"
  type        = string
  default     = ""
  sensitive   = true
}

# -----------------------------------------------------------------------
# Optional Variables
# -----------------------------------------------------------------------

variable "name_prefix" {
  description = "Name prefix for resources"
  type        = string
  default     = "casper"
}

variable "name_suffix" {
  description = "Name suffix for resources"
  type        = string
  default     = ""
}

variable "environment" {
  description = "Environment name"
  type        = string
  default     = "production"
}

variable "webhook_path" {
  description = "Webhook endpoint path"
  type        = string
  default     = "/webhook"
}

variable "common_labels" {
  description = "Common labels for resources"
  type        = map(string)
  default     = {}
}

# -----------------------------------------------------------------------
# Cloud Run Configuration
# -----------------------------------------------------------------------

variable "cpu_limit" {
  description = "CPU limit for Cloud Run container"
  type        = string
  default     = "1000m"
}

variable "memory_limit" {
  description = "Memory limit for Cloud Run container"
  type        = string
  default     = "512Mi"
}

variable "min_instances" {
  description = "Minimum number of Cloud Run instances"
  type        = number
  default     = 0
}

variable "max_instances" {
  description = "Maximum number of Cloud Run instances"
  type        = number
  default     = 10
}

variable "timeout" {
  description = "Request timeout in seconds"
  type        = string
  default     = "300s"
}

variable "container_concurrency" {
  description = "Maximum concurrent requests per instance"
  type        = number
  default     = 80
}

# -----------------------------------------------------------------------
# VPC Configuration
# -----------------------------------------------------------------------

variable "vpc_connector_name" {
  description = "VPC Serverless Connector name (optional)"
  type        = string
  default     = ""
}

variable "vpc_egress_setting" {
  description = "VPC egress setting"
  type        = string
  default     = "PRIVATE_RANGES_ONLY"
}

# -----------------------------------------------------------------------
# Monitoring & Logging
# -----------------------------------------------------------------------

variable "enable_logging" {
  description = "Enable logging configuration"
  type        = bool
  default     = true
}

variable "enable_monitoring" {
  description = "Enable monitoring alerts"
  type        = bool
  default     = true
}

variable "notification_channels" {
  description = "List of notification channel IDs for alerts"
  type        = list(string)
  default     = []
}

# -----------------------------------------------------------------------
# Additional Configuration
# -----------------------------------------------------------------------

variable "additional_env_vars" {
  description = "Additional environment variables"
  type        = map(string)
  default     = {}
}

variable "additional_secrets" {
  description = "Additional Secret Manager secrets to inject as env vars (map of ENV_VAR_NAME => secret_id)"
  type        = map(string)
  default     = {}
}

variable "set_webhook" {
  description = "Whether to automatically set the Telegram webhook"
  type        = bool
  default     = false
}

variable "deletion_protection" {
  description = "Enable deletion protection for Cloud Run service"
  type        = bool
  default     = true
}