# Casper AI Personal Assistant - Networking
# VPC, subnets, and Serverless VPC Connector for Cloud Run → Redis connectivity

# -----------------------------------------------------------------------
# VPC Network
# -----------------------------------------------------------------------

resource "google_compute_network" "casper_vpc" {
  name                    = "casper-vpc"
  project                 = var.project_id
  auto_create_subnetworks = false

  depends_on = [google_project_service.casper_apis]
}

# -----------------------------------------------------------------------
# Subnet
# -----------------------------------------------------------------------

resource "google_compute_subnetwork" "casper_subnet" {
  name          = "casper-subnet"
  project       = var.project_id
  region        = var.region
  network       = google_compute_network.casper_vpc.id
  ip_cidr_range = "10.0.0.0/24"

  private_ip_google_access = true
}

# -----------------------------------------------------------------------
# Serverless VPC Connector (for Cloud Run → Redis)
# -----------------------------------------------------------------------

resource "google_vpc_access_connector" "casper_connector" {
  name          = "casper-vpc-connector"
  project       = var.project_id
  region        = var.region
  network       = google_compute_network.casper_vpc.name
  ip_cidr_range = "10.8.0.0/28"

  min_throughput = 200
  max_throughput = 300

  depends_on = [
    google_project_service.casper_apis,
    google_compute_network.casper_vpc,
  ]
}
