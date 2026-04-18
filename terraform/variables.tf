# Casper AI Personal Assistant - GCP Project Setup
# Variables Configuration

variable "project_id" {
  description = "The GCP project ID for the Casper application"
  type        = string
  default     = "casper-ai-assistant"
}

variable "project_name" {
  description = "The display name for the GCP project"
  type        = string
  default     = "Casper AI Personal Assistant"
}

variable "organization_id" {
  description = "The GCP organization ID"
  type        = string
  default     = ""
}

variable "billing_account" {
  description = "The billing account ID to associate with the project"
  type        = string
  default     = ""
}

variable "region" {
  description = "The default region for GCP resources"
  type        = string
  default     = "us-central1"
}

variable "zone" {
  description = "The default zone for GCP resources"
  type        = string
  default     = "us-central1-a"
}

variable "multi_region" {
  description = "Multi-region for Cloud Storage and other multi-regional services"
  type        = string
  default     = "US"
}

variable "environment" {
  description = "The deployment environment (dev, staging, prod)"
  type        = string
  default     = "dev"
}

variable "enable_apis" {
  description = "List of APIs to enable for the Casper project"
  type        = list(string)
  default = [
    "compute.googleapis.com",
    "container.googleapis.com",
    "run.googleapis.com",
    "cloudfunctions.googleapis.com",
    "cloudbuild.googleapis.com",
    "artifactregistry.googleapis.com",
    "sqladmin.googleapis.com",
    "firestore.googleapis.com",
    # "bigtable.googleapis.com", # REMOVED - Bigtable not used to reduce costs
    "storage-api.googleapis.com",
    "pubsub.googleapis.com",
    "workflows.googleapis.com",
    "cloudscheduler.googleapis.com",
    "cloudresourcemanager.googleapis.com",
    "iam.googleapis.com",
    "cloudkms.googleapis.com",
    "secretmanager.googleapis.com",
    "monitoring.googleapis.com",
    "logging.googleapis.com",
    "aiplatform.googleapis.com",
    "automl.googleapis.com",
    "apigee.googleapis.com",
    "servicenetworking.googleapis.com",
    "vpcaccess.googleapis.com",
    "redis.googleapis.com",
    "dns.googleapis.com",
    "certificatemanager.googleapis.com",
    "billingbudgets.googleapis.com"
  ]
}

variable "billing_alert_amount" {
  description = "The budget amount for billing alerts"
  type        = number
  default     = 100.0
}

variable "alert_email" {
  description = "Email address for billing and monitoring alerts"
  type        = string
  default     = ""
}

variable "alert_pubsub_topic" {
  description = "Pub/Sub topic for billing alerts"
  type        = string
  default     = "billing-alerts"
}

# -----------------------------------------------------------------------
# KMS Configuration
# -----------------------------------------------------------------------

variable "kms_location" {
  description = "The location for KMS key rings (global or specific region)"
  type        = string
  default     = "global"
}
