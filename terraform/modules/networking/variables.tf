# Casper Networking Module - Variables
# Variable definitions for the networking module

variable "project_id" {
  description = "The GCP project ID where networking resources will be created"
  type        = string
}

variable "environment" {
  description = "The deployment environment (dev, staging, prod)"
  type        = string
  default     = "dev"
}

variable "network_name" {
  description = "Name of the VPC network"
  type        = string
  default     = "casper-vpc"
}

variable "network_description" {
  description = "Description of the VPC network"
  type        = string
  default     = "Casper AI Personal Assistant - Secure VPC Network"
}

variable "primary_region" {
  description = "Primary region for the VPC network"
  type        = string
  default     = "us-central1"
}

variable "secondary_regions" {
  description = "List of secondary regions for multi-region deployment"
  type        = list(string)
  default     = ["us-east1", "europe-west1"]
}

variable "vpc_cidr" {
  description = "CIDR block for the VPC network"
  type        = string
  default     = "10.0.0.0/16"
}

variable "subnet_cidr_blocks" {
  description = "Map of region to subnet CIDR blocks. Each region has 'services' and 'data' subnets."
  type = map(map(string))
  default = {
    us-central1 = {
      services = "10.0.1.0/24"
      data     = "10.0.2.0/24"
    }
    us-east1 = {
      services = "10.1.1.0/24"
      data     = "10.1.2.0/24"
    }
    europe-west1 = {
      services = "10.2.1.0/24"
      data     = "10.2.2.0/24"
    }
  }
}

variable "subnet_description" {
  description = "Description template for subnets"
  type        = string
  default     = "Casper %s subnet in %s"
}

variable "enable_private_google_access" {
  description = "Enable Private Google Access for all subnets"
  type        = bool
  default     = true
}

variable "enable_private_service_connect" {
  description = "Enable Private Service Connect for the VPC"
  type        = bool
  default     = true
}

variable "routing_mode" {
  description = "The network routing mode (REGIONAL or GLOBAL)"
  type        = string
  default     = "GLOBAL"
}

variable "mtu" {
  description = "Maximum Transmission Unit for the VPC (1460 or 1500)"
  type        = number
  default     = 1460
}

# -----------------------------------------------------------------------
# Firewall Configuration
# -----------------------------------------------------------------------

variable "enable_deny_all_default" {
  description = "Enable deny-all default ingress and egress firewall rules"
  type        = bool
  default     = true
}

variable "allow_internal_traffic" {
  description = "Allow internal traffic between subnets within the VPC"
  type        = bool
  default     = true
}

variable "internal_traffic_protocols" {
  description = "Protocols allowed for internal traffic"
  type        = list(string)
  default     = ["tcp", "udp", "icmp"]
}

variable "enable_iap_access" {
  description = "Enable Identity-Aware Proxy access for administrative connections"
  type        = bool
  default     = true
}

variable "iap_source_ranges" {
  description = "Source IP ranges allowed for IAP access"
  type        = list(string)
  default     = ["35.235.240.0/20"]
}

variable "iap_ports" {
  description = "Ports allowed for IAP access"
  type        = list(string)
  default     = ["22", "3389", "8080"]
}

variable "enable_health_check_rules" {
  description = "Enable firewall rules for health check probes"
  type        = bool
  default     = true
}

variable "health_check_source_ranges" {
  description = "Source ranges for health check probes"
  type        = list(string)
  default     = ["35.191.0.0/16", "130.211.0.0/22"]
}

variable "health_check_ports" {
  description = "Ports allowed for health check probes"
  type        = list(string)
  default     = ["80", "443", "8080"]
}

variable "custom_firewall_rules" {
  description = "Custom firewall rules to add to the VPC"
  type = list(object({
    name          = string
    description   = string
    direction     = string
    priority      = number
    source_ranges = list(string)
    target_tags   = list(string)
    allow = list(object({
      protocol = string
      ports    = list(string)
    }))
  }))
  default = []
}

# -----------------------------------------------------------------------
# Cloud NAT Configuration
# -----------------------------------------------------------------------

variable "enable_cloud_nat" {
  description = "Enable Cloud NAT for outbound internet access from private subnets"
  type        = bool
  default     = true
}

variable "nat_router_name" {
  description = "Name of the Cloud NAT router"
  type        = string
  default     = "casper-nat-router"
}

variable "nat_config_name" {
  description = "Name of the Cloud NAT configuration"
  type        = string
  default     = "casper-nat-config"
}

variable "nat_ip_allocate_option" {
  description = "NAT IP allocation option (AUTO_ONLY or MANUAL_ONLY)"
  type        = string
  default     = "AUTO_ONLY"
  validation {
    condition     = contains(["AUTO_ONLY", "MANUAL_ONLY"], var.nat_ip_allocate_option)
    error_message = "nat_ip_allocate_option must be AUTO_ONLY or MANUAL_ONLY."
  }
}

variable "nat_log_enabled" {
  description = "Enable logging for Cloud NAT"
  type        = bool
  default     = true
}

variable "nat_log_filter" {
  description = "Log filter for Cloud NAT (ERRORS_ONLY, TRANSLATIONS_ONLY, or ALL)"
  type        = string
  default     = "ALL"
  validation {
    condition     = contains(["ERRORS_ONLY", "TRANSLATIONS_ONLY", "ALL"], var.nat_log_filter)
    error_message = "nat_log_filter must be ERRORS_ONLY, TRANSLATIONS_ONLY, or ALL."
  }
}

variable "nat_min_ports_per_vm" {
  description = "Minimum number of ports allocated per VM for Cloud NAT"
  type        = number
  default     = 2048
}

variable "nat_max_ports_per_vm" {
  description = "Maximum number of ports allocated per VM for Cloud NAT"
  type        = number
  default     = 65536
}

variable "nat_endpoint_independent_mapping" {
  description = "Enable endpoint independent mapping for Cloud NAT"
  type        = bool
  default     = true
}

variable "nat_regions" {
  description = "Regions where Cloud NAT should be deployed"
  type        = list(string)
  default     = ["us-central1", "us-east1", "europe-west1"]
}

# -----------------------------------------------------------------------
# Network Security Policies
# -----------------------------------------------------------------------

variable "enable_network_security_policies" {
  description = "Enable network security policies for the VPC"
  type        = bool
  default     = true
}

variable "enable_flow_logs" {
  description = "Enable VPC flow logs for all subnets"
  type        = bool
  default     = true
}

variable "flow_logs_sampling" {
  description = "Sampling rate for VPC flow logs (0.0 to 1.0)"
  type        = number
  default     = 0.5
}

variable "flow_logs_aggregation_interval" {
  description = "Aggregation interval for VPC flow logs"
  type        = string
  default     = "INTERVAL_5_SEC"
  validation {
    condition = contains([
      "INTERVAL_5_SEC",
      "INTERVAL_30_SEC",
      "INTERVAL_1_MIN",
      "INTERVAL_5_MIN",
      "INTERVAL_10_MIN",
      "INTERVAL_15_MIN"
    ], var.flow_logs_aggregation_interval)
    error_message = "Invalid flow logs aggregation interval."
  }
}

variable "flow_logs_flow_sampling" {
  description = "Flow sampling rate for VPC flow logs"
  type        = number
  default     = 0.5
}

variable "flow_logs_metadata" {
  description = "Metadata fields to include in VPC flow logs"
  type        = string
  default     = "INCLUDE_ALL_METADATA"
}

# -----------------------------------------------------------------------
# Common Labels
# -----------------------------------------------------------------------

variable "common_labels" {
  description = "Common labels to apply to all networking resources"
  type        = map(string)
  default     = {}
}
