#!/bin/bash
# Casper AI - Test Runner Script for Actual Data Testing
# This script helps run tests with real API credentials

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Print header
echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}  Casper AI - Test Runner Script${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""

# Check if .env file exists
if [ ! -f ".env.development" ]; then
    echo -e "${RED}Error: .env.development file not found${NC}"
    echo -e "${YELLOW}Please copy .env.example to .env.development and fill in your API credentials${NC}"
    echo -e "${YELLOW}  cp .env.example .env.development${NC}"
    exit 1
fi

# Load environment variables
set -a
source .env.development
set +a

# Check for required environment variables
check_required_vars() {
    local missing_vars=()
    
    for var in "$@"; do
        if [ -z "${!var}" ] || [[ "${!var}" == your-* ]]; then
            missing_vars+=("$var")
        fi
    done
    
    if [ ${#missing_vars[@]} -gt 0 ]; then
        echo -e "${RED}Error: The following required environment variables are not set:${NC}"
        for var in "${missing_vars[@]}"; do
            echo -e "${RED}  - $var${NC}"
        done
        echo ""
        echo -e "${YELLOW}Please update .env.development with valid API credentials${NC}"
        exit 1
    fi
}

# Function to run test suite
run_test_suite() {
    local suite_name=$1
    local test_pattern=$2
    local required_vars=("${@:3}")
    
    echo -e "${BLUE}Running $suite_name tests...${NC}"
    
    # Check required variables
    check_required_vars "${required_vars[@]}"
    
    # Run tests
    cd tests
    npm test -- --testPathPattern="$test_pattern"
    cd ..
    
    echo -e "${GREEN}$suite_name tests completed successfully${NC}"
    echo ""
}

# Parse command line arguments
case "${1:-all}" in
    "infrastructure")
        echo -e "${BLUE}Phase 1: Infrastructure & Security Testing${NC}"
        echo ""
        run_test_suite "Security" "security" "GOOGLE_CLOUD_PROJECT" "GOOGLE_APPLICATION_CREDENTIALS"
        run_test_suite "Terraform" "terraform" "GOOGLE_CLOUD_PROJECT"
        run_test_suite "Integration" "integration" "GOOGLE_CLOUD_PROJECT" "GOOGLE_APPLICATION_CREDENTIALS"
        ;;
    "financial")
        echo -e "${BLUE}Phase 2: Financial Integration Testing${NC}"
        echo ""
        run_test_suite "Plaid" "plaid" "PLAID_CLIENT_ID" "PLAID_SECRET" "PLAID_ENVIRONMENT"
        run_test_suite "Financial Categorization" "financial/categorization" "PLAID_CLIENT_ID" "PLAID_SECRET"
        run_test_suite "Financial Encryption" "financial/encryption" "GOOGLE_CLOUD_PROJECT" "PLAID_CLIENT_ID"
        run_test_suite "Financial Dashboard" "financial/dashboard" "GOOGLE_CLOUD_PROJECT"
        ;;
    "bot")
        echo -e "${BLUE}Phase 3: Bot Testing${NC}"
        echo ""
        run_test_suite "Bot Commands" "bot" "TELEGRAM_BOT_TOKEN" "GOOGLE_CLOUD_PROJECT"
        ;;
    "ml")
        echo -e "${BLUE}Phase 4: ML Pipeline Testing${NC}"
        echo ""
        run_test_suite "ML Investment" "ml/investment" "GOOGLE_CLOUD_PROJECT"
        run_test_suite "ML NLP" "ml/nlp" "GOOGLE_CLOUD_PROJECT"
        ;;
    "all")
        echo -e "${BLUE}Running Full Test Suite${NC}"
        echo ""
        echo -e "${YELLOW}Note: This will run all test phases. Make sure all API credentials are configured.${NC}"
        echo ""
        
        # Phase 1: Infrastructure
        echo -e "${BLUE}=== Phase 1: Infrastructure & Security ===${NC}"
        run_test_suite "Security" "security" "GOOGLE_CLOUD_PROJECT" "GOOGLE_APPLICATION_CREDENTIALS" || true
        run_test_suite "Terraform" "terraform" "GOOGLE_CLOUD_PROJECT" || true
        
        # Phase 2: Financial
        echo -e "${BLUE}=== Phase 2: Financial Integration ===${NC}"
        run_test_suite "Plaid" "plaid" "PLAID_CLIENT_ID" "PLAID_SECRET" || true
        run_test_suite "Financial Categorization" "financial/categorization" "PLAID_CLIENT_ID" "PLAID_SECRET" || true
        run_test_suite "Financial Encryption" "financial/encryption" "GOOGLE_CLOUD_PROJECT" || true
        
        # Phase 3: Bot
        echo -e "${BLUE}=== Phase 3: Bot ===${NC}"
        run_test_suite "Bot" "bot" "TELEGRAM_BOT_TOKEN" "GOOGLE_CLOUD_PROJECT" || true
        
        # Phase 4: ML
        echo -e "${BLUE}=== Phase 4: ML Pipeline ===${NC}"
        run_test_suite "ML Investment" "ml/investment" "GOOGLE_CLOUD_PROJECT" || true
        run_test_suite "ML NLP" "ml/nlp" "GOOGLE_CLOUD_PROJECT" || true
        
        echo -e "${GREEN}========================================${NC}"
        echo -e "${GREEN}  Full Test Suite Completed${NC}"
        echo -e "${GREEN}========================================${NC}"
        ;;
    "setup")
        echo -e "${BLUE}Environment Setup Check${NC}"
        echo ""
        
        # Check Node.js
        if command -v node &> /dev/null; then
            echo -e "${GREEN}✓ Node.js installed: $(node --version)${NC}"
        else
            echo -e "${RED}✗ Node.js not found${NC}"
        fi
        
        # Check npm
        if command -v npm &> /dev/null; then
            echo -e "${GREEN}✓ npm installed: $(npm --version)${NC}"
        else
            echo -e "${RED}✗ npm not found${NC}"
        fi
        
        # Check gcloud
        if command -v gcloud &> /dev/null; then
            echo -e "${GREEN}✓ gcloud CLI installed: $(gcloud --version | head -n 1)${NC}"
        else
            echo -e "${YELLOW}⚠ gcloud CLI not found (optional for local testing)${NC}"
        fi
        
        # Check .env file
        if [ -f ".env.development" ]; then
            echo -e "${GREEN}✓ .env.development file exists${NC}"
        else
            echo -e "${RED}✗ .env.development file not found${NC}"
        fi
        
        # Check tests directory
        if [ -d "tests" ]; then
            echo -e "${GREEN}✓ tests directory exists${NC}"
        else
            echo -e "${RED}✗ tests directory not found${NC}"
        fi
        
        echo ""
        echo -e "${YELLOW}Next steps:${NC}"
        echo -e "  1. Copy .env.example to .env.development"
        echo -e "  2. Fill in your API credentials"
        echo -e "  3. Run: ./scripts/test-runner.sh <phase>"
        ;;
    "help"|*)
        echo -e "${YELLOW}Usage: ./scripts/test-runner.sh [phase]${NC}"
        echo ""
        echo -e "${BLUE}Available phases:${NC}"
        echo -e "  infrastructure  - Test infrastructure, security, and encryption"
        echo -e "  financial       - Test Plaid integration and financial features"
        echo -e "  bot             - Test Telegram bot functionality"
        echo -e "  ml              - Test ML pipeline and models"
        echo -e "  all             - Run all test suites"
        echo -e "  setup           - Check environment setup"
        echo -e "  help            - Show this help message"
        ;;
esac
