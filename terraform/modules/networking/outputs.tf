# Casper Networking Module - Outputs
# Output definitions for network resources

# -----------------------------------------------------------------------
# VPC Network Outputs
# -----------------------------------------------------------------------

output "network_id" {
  description = "The ID of the VPC network"
  value       = google_compute_network.casper_vpc.id
}

output "network_name" {
  description = "The name of the VPC network"
  value       = google_compute_network.casper_vpc.name
}

output "network_self_link" {
  description = "The self-link of the VPC network"
  value       = google_compute_network.casper_vpc.self_link
}

output "network_gateway_ipv4" {
  description = "The IPv4 gateway address for the VPC"
  value       = google_compute_network.casper_vpc.gateway_ipv4
}

# -----------------------------------------------------------------------
# Subnet Outputs
# -----------------------------------------------------------------------

output "subnet_ids" {
  description = "Map of subnet IDs by region and type"
  value = {
    for key, subnet in google_compute_subnetwork.casper_subnets : key => subnet.id
  }
}

output "subnet_self_links" {
  description = "Map of subnet self-links by region and type"
  value = {
    for key, subnet in google_compute_subnetwork.casper_subnets : key => subnet.self_link
  }
}

output "subnet_names" {
  description = "Map of subnet names by region and type"
  value = {
    for key, subnet in google_compute_subnetwork.casper_subnets : key => subnet.name
  }
}

output "subnet_ip_ranges" {
  description = "Map of subnet IP CIDR ranges by region and type"
  value = {
    for key, subnet in google_compute_subnetwork.casper_subnets : key => subnet.ip_cidr_range
  }
}

output "subnet_regions" {
  description = "Map of subnet regions by key"
  value = {
    for key, subnet in google_compute_subnetwork.casper_subnets : key => subnet.region
  }
}

output "subnet_gateway_addresses" {
  description = "Map of subnet gateway addresses by region and type"
  value = {
    for key, subnet in google_compute_subnetwork.casper_subnets : key => subnet.gateway_address
  }
}

# -----------------------------------------------------------------------
# Firewall Rule Outputs
# -----------------------------------------------------------------------

output "firewall_rule_ids" {
  description = "Map of firewall rule IDs"
  value = {
    deny_all_ingress   = try(google_compute_firewall.deny_all_ingress[0].id, null)
    deny_all_egress    = try(google_compute_firewall.deny_all_egress[0].id, null)
    allow_internal     = try(google_compute_firewall.allow_internal_traffic[0].id, null)
    allow_iap          = try(google_compute_firewall.allow_iap_access[0].id, null)
    allow_health_checks = try(google_compute_firewall.allow_health_checks[0].id, null)
  }
}

output "firewall_rule_names" {
  description = "Map of firewall rule names"
  value = {
    deny_all_ingress   = try(google_compute_firewall.deny_all_ingress[0].name, null)
    deny_all_egress    = try(google_compute_firewall.deny_all_egress[0].name, null)
    allow_internal     = try(google_compute_firewall.allow_internal_traffic[0].name, null)
    allow_iap          = try(google_compute_firewall.allow_iap_access[0].name, null)
    allow_health_checks = try(google_compute_firewall.allow_health_checks[0].name, null)
  }
}

output "custom_firewall_rule_ids" {
  description = "Map of custom firewall rule IDs"
  value = {
    for key, rule in google_compute_firewall.custom_rules : key => rule.id
  }
}

# -----------------------------------------------------------------------
# Cloud NAT Outputs
# -----------------------------------------------------------------------

output "nat_router_ids" {
  description = "Map of Cloud NAT router IDs by region"
  value = {
    for key, router in google_compute_router.nat_routers : key => router.id
  }
}

output "nat_router_names" {
  description = "Map of Cloud NAT router names by region"
  value = {
    for key, router in google_compute_router.nat_routers : key => router.name
  }
}

output "nat_config_ids" {
  description = "Map of Cloud NAT configuration IDs by region"
  value = {
    for key, nat in google_compute_router_nat.nat_configs : key => nat.id
  }
}

output "nat_config_names" {
  description = "Map of Cloud NAT configuration names by region"
  value = {
    for key, nat in google_compute_router_nat.nat_configs : key => nat.name
  }
}

# -----------------------------------------------------------------------
# Network Security Policy Outputs
# -----------------------------------------------------------------------

output "network_security_policy_id" {
  description = "The ID of the network security policy"
  value       = try(google_compute_network_firewall_policy.casper_security_policy[0].id, null)
}

output "network_security_policy_name" {
  description = "The name of the network security policy"
  value       = try(google_compute_network_firewall_policy.casper_security_policy[0].name, null)
}

output "network_security_policy_self_link" {
  description = "The self-link of the network security policy"
  value       = try(google_compute_network_firewall_policy.casper_security_policy[0].self_link, null)
}

output "network_security_policy_association_id" {
  description = "The ID of the network security policy association"
  value       = try(google_compute_network_firewall_policy_association.casper_vpc_association[0].id, null)
}

# -----------------------------------------------------------------------
# Combined Outputs for Easy Reference
# -----------------------------------------------------------------------

output "network_info" {
  description = "Combined network information for easy reference"
  value = {
    network_id       = google_compute_network.casper_vpc.id
    network_name     = google_compute_network.casper_vpc.name
    network_self_link = google_compute_network.casper_vpc.self_link
    gateway_ipv4     = google_compute_network.casper_vpc.gateway_ipv4
    routing_mode     = google_compute_network.casper_vpc.routing_mode
    mtu              = google_compute_network.casper_vpc.mtu
  }
}

output "subnets_by_region" {
  description = "Subnet information organized by region"
  value = {
    for region in distinct([for s in google_compute_subnetwork.casper_subnets : s.region]) : region => {
      subnets = {
        for key, subnet in google_compute_subnetwork.casper_subnets : key => {
          id            = subnet.id
          name          = subnet.name
          self_link     = subnet.self_link
          ip_cidr_range = subnet.ip_cidr_range
          gateway_address = subnet.gateway_address
        } if subnet.region == region
      }
    }
  }
}
