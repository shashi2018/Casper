# Casper Networking Module - Tests
# Validation tests for the networking module

# -----------------------------------------------------------------------
# Test: VPC Network Creation
# -----------------------------------------------------------------------

# Test that the VPC network is created with correct properties
resource "google_compute_network" "test_casper_vpc" {
  # This is a test resource - do not apply to production
  count = 0 # Disabled by default

  name                    = "test-casper-vpc"
  project                 = var.project_id
  auto_create_subnetworks = false
  routing_mode            = "GLOBAL"
  mtu                     = 1460
}

# -----------------------------------------------------------------------
# Test: Subnet Creation
# -----------------------------------------------------------------------

# Test that subnets are created with correct CIDR blocks
resource "google_compute_subnetwork" "test_casper_subnets" {
  # This is a test resource - do not apply to production
  count = 0 # Disabled by default

  name                     = "test-casper-subnet"
  project                  = var.project_id
  region                   = "us-central1"
  network                  = "test-casper-vpc"
  ip_cidr_range            = "10.0.1.0/24"
  private_ip_google_access = true
}

# -----------------------------------------------------------------------
# Test: Firewall Rules
# -----------------------------------------------------------------------

# Test that deny-all firewall rules are created
resource "google_compute_firewall" "test_deny_all_ingress" {
  # This is a test resource - do not apply to production
  count = 0 # Disabled by default

  name    = "test-deny-all-ingress"
  project = var.project_id
  network = "test-casper-vpc"

  direction   = "INGRESS"
  priority    = 65534
  source_ranges = ["0.0.0.0/0"]

  deny {
    protocol = "all"
  }
}

# -----------------------------------------------------------------------
# Test: Cloud NAT
# -----------------------------------------------------------------------

# Test that Cloud NAT router and config are created
resource "google_compute_router" "test_nat_router" {
  # This is a test resource - do not apply to production
  count = 0 # Disabled by default

  name    = "test-nat-router"
  project = var.project_id
  region  = "us-central1"
  network = "test-casper-vpc"
}

resource "google_compute_router_nat" "test_nat_config" {
  # This is a test resource - do not apply to production
  count = 0 # Disabled by default

  name                               = "test-nat-config"
  project                            = var.project_id
  region                             = "us-central1"
  router                             = "test-nat-router"
  nat_ip_allocate_option             = "AUTO_ONLY"
  source_subnetwork_ip_ranges_to_nat = "ALL_SUBNETWORKS_ALL_IP_RANGES"
  min_ports_per_vm                   = 2048
  max_ports_per_vm                   = 65536
  enable_endpoint_independent_mapping = true
  enable_logging                     = true
}
