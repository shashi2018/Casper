# Casper Networking Module - Main
# VPC, Subnets, Firewall Rules, Cloud NAT, and Private Google Access

# -----------------------------------------------------------------------
# VPC Network
# -----------------------------------------------------------------------

resource "google_compute_network" "casper_vpc" {
  name                    = var.network_name
  description             = var.network_description
  project                 = var.project_id
  auto_create_subnetworks = false
  routing_mode            = var.routing_mode
  mtu                     = var.mtu

  # Enable Private Google Access at the VPC level
  enable_ula_internal_ipv6 = false

  labels = var.common_labels
}

# -----------------------------------------------------------------------
# Subnets - Multi-region with Private Google Access
# -----------------------------------------------------------------------

locals {
  # Flatten the subnet CIDR map for easier iteration
  subnet_config = flatten([
    for region, cidrs in var.subnet_cidr_blocks : [
      for type, cidr in cidrs : {
        region = region
        type   = type
        cidr   = cidr
      }
    ]
  ])
}

resource "google_compute_subnetwork" "casper_subnets" {
  for_each = {
    for config in local.subnet_config : "${config.region}-${config.type}" => config
  }

  name                     = "${var.network_name}-${each.value.region}-${each.value.type}"
  description              = format(var.subnet_description, title(each.value.type), each.value.region)
  project                  = var.project_id
  region                   = each.value.region
  network                  = google_compute_network.casper_vpc.id
  ip_cidr_range            = each.value.cidr
  private_ip_google_access = var.enable_private_google_access

  # Enable flow logs for security monitoring
  dynamic "log_config" {
    for_each = var.enable_flow_logs ? [{
      aggregation_interval = var.flow_logs_aggregation_interval
      flow_sampling        = var.flow_logs_flow_sampling
      metadata             = var.flow_logs_metadata
    }] : []

    content {
      aggregation_interval = log_config.value.aggregation_interval
      flow_sampling        = log_config.value.flow_sampling
      metadata             = log_config.value.metadata
    }
  }

  labels = merge(var.common_labels, {
    region = each.value.region
    type   = each.value.type
  })
}

# -----------------------------------------------------------------------
# Firewall Rules - Zero Trust (Deny All by Default)
# -----------------------------------------------------------------------

# Deny all ingress traffic by default
resource "google_compute_firewall" "deny_all_ingress" {
  count = var.enable_deny_all_default ? 1 : 0

  name    = "${var.network_name}-deny-all-ingress"
  project = var.project_id
  network = google_compute_network.casper_vpc.name

  description = "Default deny all ingress traffic - Zero Trust principle"
  direction   = "INGRESS"
  priority    = 65534

  source_ranges = ["0.0.0.0/0"]

  deny {
    protocol = "all"
  }

  labels = merge(var.common_labels, {
    security-policy = "deny-all-default"
  })
}

# Deny all egress traffic by default
resource "google_compute_firewall" "deny_all_egress" {
  count = var.enable_deny_all_default ? 1 : 0

  name    = "${var.network_name}-deny-all-egress"
  project = var.project_id
  network = google_compute_network.casper_vpc.name

  description = "Default deny all egress traffic - Zero Trust principle"
  direction   = "EGRESS"
  priority    = 65534

  destination_ranges = ["0.0.0.0/0"]

  deny {
    protocol = "all"
  }

  labels = merge(var.common_labels, {
    security-policy = "deny-all-default"
  })
}

# -----------------------------------------------------------------------
# Firewall Rules - Allow Internal Traffic
# -----------------------------------------------------------------------

# Allow internal traffic between subnets
resource "google_compute_firewall" "allow_internal_traffic" {
  count = var.allow_internal_traffic ? 1 : 0

  name    = "${var.network_name}-allow-internal"
  project = var.project_id
  network = google_compute_network.casper_vpc.name

  description = "Allow internal traffic between subnets within the VPC"
  direction   = "INGRESS"
  priority    = 1000

  source_ranges = [var.vpc_cidr]

  allow {
    protocol = "tcp"
  }

  allow {
    protocol = "udp"
  }

  allow {
    protocol = "icmp"
  }

  labels = merge(var.common_labels, {
    security-policy = "allow-internal"
  })
}

# -----------------------------------------------------------------------
# Firewall Rules - IAP Access
# -----------------------------------------------------------------------

# Allow IAP TCP forwarding for administrative access
resource "google_compute_firewall" "allow_iap_access" {
  count = var.enable_iap_access ? 1 : 0

  name    = "${var.network_name}-allow-iap"
  project = var.project_id
  network = google_compute_network.casper_vpc.name

  description = "Allow IAP TCP forwarding for administrative access"
  direction   = "INGRESS"
  priority    = 1000

  source_ranges = var.iap_source_ranges
  target_tags   = ["iap-enabled"]

  dynamic "allow" {
    for_each = var.iap_ports
    content {
      protocol = "tcp"
      ports    = [allow.value]
    }
  }

  labels = merge(var.common_labels, {
    security-policy = "allow-iap"
  })
}

# -----------------------------------------------------------------------
# Firewall Rules - Health Checks
# -----------------------------------------------------------------------

# Allow health check probes from Google health check ranges
resource "google_compute_firewall" "allow_health_checks" {
  count = var.enable_health_check_rules ? 1 : 0

  name    = "${var.network_name}-allow-health-checks"
  project = var.project_id
  network = google_compute_network.casper_vpc.name

  description = "Allow health check probes from Google health check ranges"
  direction   = "INGRESS"
  priority    = 1000

  source_ranges = var.health_check_source_ranges
  target_tags   = ["health-check-enabled"]

  dynamic "allow" {
    for_each = var.health_check_ports
    content {
      protocol = "tcp"
      ports    = [allow.value]
    }
  }

  labels = merge(var.common_labels, {
    security-policy = "allow-health-checks"
  })
}

# -----------------------------------------------------------------------
# Custom Firewall Rules
# -----------------------------------------------------------------------

resource "google_compute_firewall" "custom_rules" {
  for_each = {
    for rule in var.custom_firewall_rules : rule.name => rule
  }

  name        = "${var.network_name}-${each.value.name}"
  project     = var.project_id
  network     = google_compute_network.casper_vpc.name

  description = each.value.description
  direction   = each.value.direction
  priority    = each.value.priority

  source_ranges      = each.value.direction == "INGRESS" ? each.value.source_ranges : null
  destination_ranges = each.value.direction == "EGRESS" ? each.value.source_ranges : null
  target_tags        = each.value.target_tags

  dynamic "allow" {
    for_each = each.value.allow
    content {
      protocol = allow.value.protocol
      ports    = allow.value.ports
    }
  }

  labels = merge(var.common_labels, {
    security-policy = "custom-rule"
  })
}

# -----------------------------------------------------------------------
# Cloud NAT - Secure Outbound Internet Access
# -----------------------------------------------------------------------

# Cloud NAT Routers (one per region)
resource "google_compute_router" "nat_routers" {
  for_each = toset(var.nat_regions)

  name    = "${var.nat_router_name}-${each.value}"
  project = var.project_id
  region  = each.value
  network = google_compute_network.casper_vpc.id

  labels = merge(var.common_labels, {
    region = each.value
  })
}

# Cloud NAT Configurations
resource "google_compute_router_nat" "nat_configs" {
  for_each = toset(var.nat_regions)

  name                               = "${var.nat_config_name}-${each.value}"
  project                            = var.project_id
  region                             = each.value
  router                             = google_compute_router.nat_routers[each.value].name

  nat_ip_allocate_option             = var.nat_ip_allocate_option
  source_subnetwork_ip_ranges_to_nat = "ALL_SUBNETWORKS_ALL_IP_RANGES"

  # Port allocation
  min_ports_per_vm = var.nat_min_ports_per_vm
  max_ports_per_vm = var.nat_max_ports_per_vm

  # Endpoint independent mapping
  enable_endpoint_independent_mapping = var.nat_endpoint_independent_mapping

  # Logging configuration
  enable_logging = var.nat_log_enabled

  dynamic "log_config" {
    for_each = var.nat_log_enabled ? [{
      filter = var.nat_log_filter
    }] : []

    content {
      enable = true
      filter = log_config.value.filter
    }
  }

  labels = merge(var.common_labels, {
    region = each.value
  })
}

# -----------------------------------------------------------------------
# Network Security Policies
# -----------------------------------------------------------------------

# Hierarchical Firewall Policy (if enabled)
resource "google_compute_network_firewall_policy" "casper_security_policy" {
  count = var.enable_network_security_policies ? 1 : 0

  name        = "${var.network_name}-security-policy"
  project     = var.project_id
  description = "Casper AI Personal Assistant - Network Security Policy"

  labels = var.common_labels
}

# Firewall Policy Rule - Deny all ingress (policy level)
resource "google_compute_network_firewall_policy_rule" "deny_all_ingress_rule" {
  count = var.enable_network_security_policies && var.enable_deny_all_default ? 1 : 0

  name            = "deny-all-ingress"
  project         = var.project_id
  firewall_policy = google_compute_network_firewall_policy.casper_security_policy[0].name
  priority        = 1000
  direction       = "INGRESS"

  match {
    layer4_configs {
      ip_protocol = "all"
    }
    src_ip_ranges = ["0.0.0.0/0"]
  }

  action = "deny"

  labels = merge(var.common_labels, {
    security-policy = "deny-all-default"
  })
}

# Firewall Policy Rule - Allow internal traffic (policy level)
resource "google_compute_network_firewall_policy_rule" "allow_internal_rule" {
  count = var.enable_network_security_policies && var.allow_internal_traffic ? 1 : 0

  name            = "allow-internal"
  project         = var.project_id
  firewall_policy = google_compute_network_firewall_policy.casper_security_policy[0].name
  priority        = 900
  direction       = "INGRESS"

  match {
    layer4_configs {
      ip_protocol = "tcp"
    }
    src_ip_ranges = [var.vpc_cidr]
  }

  match {
    layer4_configs {
      ip_protocol = "udp"
    }
    src_ip_ranges = [var.vpc_cidr]
  }

  match {
    layer4_configs {
      ip_protocol = "icmp"
    }
    src_ip_ranges = [var.vpc_cidr]
  }

  action = "allow"

  labels = merge(var.common_labels, {
    security-policy = "allow-internal"
  })
}

# Associate firewall policy with VPC
resource "google_compute_network_firewall_policy_association" "casper_vpc_association" {
  count = var.enable_network_security_policies ? 1 : 0

  name            = "${var.network_name}-policy-association"
  project         = var.project_id
  firewall_policy = google_compute_network_firewall_policy.casper_security_policy[0].name
  attachment_target = google_compute_network.casper_vpc.id
}
