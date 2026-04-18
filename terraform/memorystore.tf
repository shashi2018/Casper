# Casper AI Personal Assistant - Cloud Memorystore (Redis)
# Provides the Redis cache layer required by src/cache/redis-client.ts

# -----------------------------------------------------------------------
# Redis Instance
# -----------------------------------------------------------------------

resource "google_redis_instance" "casper_cache" {
  name           = "casper-cache-${var.environment}"
  tier           = "BASIC"           # Use STANDARD_HA for production HA
  memory_size_gb = 1
  region         = var.region
  project        = var.project_id

  redis_version     = "REDIS_7_0"
  display_name      = "Casper Cache (${var.environment})"
  reserved_ip_range = "10.0.1.0/29"

  authorized_network = google_compute_network.casper_vpc.id

  transit_encryption_mode = "DISABLED"
  auth_enabled            = false

  labels = {
    project     = "casper"
    environment = var.environment
    managed-by  = "terraform"
    component   = "cache"
  }

  depends_on = [google_project_service.casper_apis, google_compute_network.casper_vpc]
}

# -----------------------------------------------------------------------
# Store Redis connection details in Secret Manager
# -----------------------------------------------------------------------

resource "google_secret_manager_secret" "redis_url" {
  secret_id = "casper-redis-url"
  project   = var.project_id

  replication {
    auto {}
  }

  labels = {
    environment = var.environment
    managed-by  = "terraform"
  }

  depends_on = [google_project_service.casper_apis, module.secrets]
}

resource "google_secret_manager_secret_version" "redis_url" {
  secret      = google_secret_manager_secret.redis_url.id
  secret_data = "redis://${google_redis_instance.casper_cache.host}:${google_redis_instance.casper_cache.port}"
}

# -----------------------------------------------------------------------
# Outputs
# -----------------------------------------------------------------------

output "redis_host" {
  description = "Redis instance host IP"
  value       = google_redis_instance.casper_cache.host
}

output "redis_port" {
  description = "Redis instance port"
  value       = google_redis_instance.casper_cache.port
}

output "redis_url_secret" {
  description = "Secret Manager path for the Redis connection URL"
  value       = google_secret_manager_secret.redis_url.id
  sensitive   = true
}
