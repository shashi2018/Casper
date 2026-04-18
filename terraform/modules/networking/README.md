# Casper Networking Module

This module creates a secure VPC network infrastructure for the Casper AI Personal Assistant platform, following zero-trust principles and enterprise-grade networking practices.

## Architecture Overview

The networking module implements:
- Custom VPC (`casper-vpc`) with private subnets across multiple regions
- Zero-trust firewall rules (deny-all by default, explicit allow rules)
- Cloud NAT for secure outbound internet access
- Private Google Access for Google services
- Network security policies with logging and monitoring

## CIDR Allocation

| Subnet Type | Region | CIDR Block | Purpose |
|-------------|--------|------------|---------|
| Private Services | us-central1 | 10.0.1.0/24 | Core application services |
| Private Data | us-central1 | 10.0.2.0/24 | Database and storage |
| Private Services | us-east1 | 10.1.1.0/24 | Core application services (DR) |
| Private Data | us-east1 | 10.1.2.0/24 | Database and storage (DR) |
| Private Services | europe-west1 | 10.2.1.0/24 | Core application services (EU) |
| Private Data | europe-west1 | 10.2.2.0/24 | Database and storage (EU) |

## Usage

```hcl
module "networking" {
  source = "./modules/networking"

  project_id       = var.project_id
  environment      = var.environment
  network_name     = "casper-vpc"
  primary_region   = "us-central1"
  secondary_regions = ["us-east1", "europe-west1"]
  
  # Subnet configuration
  subnet_cidr_blocks = {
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

  # NAT configuration
  nat_ip_allocate_option = "AUTO_ONLY"
  nat_log_enabled        = true

  # Firewall rules
  enable_deny_all_default = true
  allow_internal_traffic  = true
  
  common_labels = {
    project     = "casper"
    environment = var.environment
    managed-by  = "terraform"
  }
}
```

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| project_id | The GCP project ID | `string` | n/a | yes |
| environment | Deployment environment (dev, staging, prod) | `string` | `"dev"` | no |
| network_name | Name of the VPC network | `string` | `"casper-vpc"` | no |
| primary_region | Primary region for the VPC | `string` | `"us-central1"` | no |
| secondary_regions | List of secondary regions for multi-region deployment | `list(string)` | `["us-east1", "europe-west1"]` | no |
| subnet_cidr_blocks | Map of region to subnet CIDR blocks | `map(map(string))` | See variables.tf | no |
| enable_private_google_access | Enable Private Google Access for all subnets | `bool` | `true` | no |
| enable_deny_all_default | Enable deny-all default firewall policy | `bool` | `true` | no |
| allow_internal_traffic | Allow internal traffic between subnets | `bool` | `true` | no |
| nat_ip_allocate_option | NAT IP allocation option (AUTO_ONLY or MANUAL_ONLY) | `string` | `"AUTO_ONLY"` | no |
| nat_log_enabled | Enable NAT logging | `bool` | `true` | no |
| common_labels | Common labels to apply to all resources | `map(string)` | `{}` | no |

## Outputs

| Name | Description |
|------|-------------|
| network_id | The ID of the VPC network |
| network_name | The name of the VPC network |
| network_self_link | The self-link of the VPC network |
| subnet_ids | Map of subnet IDs by region and type |
| subnet_self_links | Map of subnet self-links by region and type |
| subnet_names | Map of subnet names by region and type |
| nat_router_name | Name of the Cloud NAT router |
| nat_config_name | Name of the Cloud NAT configuration |
| firewall_rule_ids | Map of firewall rule IDs |

## Security Features

### Zero-Trust Architecture
- **Deny-all by default**: All ingress and egress traffic is denied unless explicitly allowed
- **Least privilege**: Firewall rules only allow required traffic
- **Network segmentation**: Separate subnets for services and data

### Private Google Access
- Enables private communication with Google APIs without internet exposure
- Prevents data exfiltration through public internet

### Cloud NAT
- Provides secure outbound internet access from private subnets
- No inbound internet access through NAT
- Logging enabled for audit and monitoring

### Firewall Rules
- Internal traffic rules for inter-subnet communication
- IAP (Identity-Aware Proxy) access for administrative access
- Health check rules for load balancer health checks

## Network Security Policies

The module implements the following security policies:

1. **Default Deny**: All traffic is denied unless explicitly allowed
2. **Internal Communication**: Only required internal traffic between subnets is allowed
3. **IAP Access**: Administrative access through Identity-Aware Proxy
4. **Health Checks**: Allow health check probes from Google health check ranges
5. **Logging**: All firewall rules have logging enabled for audit purposes
