#!/bin/bash
# Casper Networking Module - Validation Script
# This script validates the Terraform networking module configuration

set -e

echo "========================================="
echo "Casper Networking Module Validation"
echo "========================================="

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Track test results
TESTS_PASSED=0
TESTS_FAILED=0

# Function to run a test
run_test() {
    local test_name=$1
    local test_command=$2
    
    echo -n "Running: $test_name... "
    
    if eval "$test_command" > /dev/null 2>&1; then
        echo -e "${GREEN}PASSED${NC}"
        TESTS_PASSED=$((TESTS_PASSED + 1))
    else
        echo -e "${RED}FAILED${NC}"
        TESTS_FAILED=$((TESTS_FAILED + 1))
    fi
}

# Change to the module directory
cd "$(dirname "$0")"

echo ""
echo "1. Terraform Format Check"
echo "-------------------------"
run_test "terraform fmt" "terraform fmt -check -recursive"

echo ""
echo "2. Terraform Init"
echo "-----------------"
run_test "terraform init" "terraform init -backend=false"

echo ""
echo "3. Terraform Validate"
echo "---------------------"
run_test "terraform validate" "terraform validate"

echo ""
echo "4. Terraform Plan (Dry Run)"
echo "---------------------------"
# Note: This requires a valid GCP project and credentials
# Skip if credentials are not available
if [ -n "$GOOGLE_APPLICATION_CREDENTIALS" ] || gcloud auth list 2>/dev/null | grep -q "ACTIVE"; then
    run_test "terraform plan" "terraform plan -var-file=terraform.tfvars.example -out=tfplan"
else
    echo -e "${YELLOW}SKIPPED${NC} - No GCP credentials available"
fi

echo ""
echo "5. File Structure Validation"
echo "----------------------------"
run_test "main.tf exists" "test -f main.tf"
run_test "variables.tf exists" "test -f variables.tf"
run_test "outputs.tf exists" "test -f outputs.tf"
run_test "README.md exists" "test -f README.md"

echo ""
echo "6. Variable Validation"
echo "----------------------"
# Check that required variables have defaults
run_test "project_id has no default (required)" "! grep -q 'default.*=' variables.tf | grep -A1 'project_id'"
run_test "environment has default" "grep -A3 'variable \"environment\"' variables.tf | grep -q 'default'"
run_test "network_name has default" "grep -A3 'variable \"network_name\"' variables.tf | grep -q 'default'"

echo ""
echo "7. Resource Validation"
echo "----------------------"
# Check that required resources are defined
run_test "VPC network defined" "grep -q 'google_compute_network' main.tf"
run_test "Subnets defined" "grep -q 'google_compute_subnetwork' main.tf"
run_test "Firewall rules defined" "grep -q 'google_compute_firewall' main.tf"
run_test "Cloud NAT defined" "grep -q 'google_compute_router_nat' main.tf"
run_test "Private Google Access enabled" "grep -q 'private_ip_google_access' main.tf"

echo ""
echo "8. Security Validation"
echo "----------------------"
# Check security configurations
run_test "Deny-all ingress firewall" "grep -q 'deny_all_ingress' main.tf"
run_test "Deny-all egress firewall" "grep -q 'deny_all_egress' main.tf"
run_test "Flow logs enabled" "grep -q 'log_config' main.tf"
run_test "NAT logging enabled" "grep -q 'enable_logging' main.tf"

echo ""
echo "9. Output Validation"
echo "--------------------"
# Check that required outputs are defined
run_test "network_id output" "grep -q 'network_id' outputs.tf"
run_test "network_name output" "grep -q 'network_name' outputs.tf"
run_test "subnet_ids output" "grep -q 'subnet_ids' outputs.tf"
run_test "firewall_rule_ids output" "grep -q 'firewall_rule_ids' outputs.tf"
run_test "nat_config_names output" "grep -q 'nat_config_names' outputs.tf"

echo ""
echo "========================================="
echo "Validation Summary"
echo "========================================="
echo -e "Tests Passed: ${GREEN}$TESTS_PASSED${NC}"
echo -e "Tests Failed: ${RED}$TESTS_FAILED${NC}"
echo ""

if [ $TESTS_FAILED -eq 0 ]; then
    echo -e "${GREEN}All validation tests passed!${NC}"
    exit 0
else
    echo -e "${RED}Some validation tests failed. Please review and fix the issues.${NC}"
    exit 1
fi
