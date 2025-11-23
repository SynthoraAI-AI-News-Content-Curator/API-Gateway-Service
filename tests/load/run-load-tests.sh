#!/bin/bash

# Load Testing Script for API Gateway
# Runs both k6 and Artillery tests

set -e

echo "========================================="
echo "API Gateway Load Testing Suite"
echo "========================================="

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
BASE_URL=${BASE_URL:-"http://localhost:8080"}
ADMIN_TOKEN=${ADMIN_TOKEN:-""}

# Check if services are running
echo -e "\n${YELLOW}Checking if API Gateway is running...${NC}"
if ! curl -sf "${BASE_URL}/health" > /dev/null; then
    echo -e "${RED}Error: API Gateway is not running at ${BASE_URL}${NC}"
    exit 1
fi
echo -e "${GREEN}✓ API Gateway is running${NC}"

# Create results directory
mkdir -p results

# Run k6 tests
echo -e "\n${YELLOW}Running k6 load tests...${NC}"
if command -v k6 &> /dev/null; then
    k6 run \
        --out json=results/k6-results.json \
        --summary-export=results/k6-summary.json \
        -e BASE_URL="${BASE_URL}" \
        -e ADMIN_TOKEN="${ADMIN_TOKEN}" \
        k6-load-test.js
    echo -e "${GREEN}✓ k6 tests completed${NC}"
else
    echo -e "${YELLOW}⚠ k6 not installed, skipping k6 tests${NC}"
    echo "Install k6: https://k6.io/docs/getting-started/installation/"
fi

# Run Artillery tests
echo -e "\n${YELLOW}Running Artillery load tests...${NC}"
if command -v artillery &> /dev/null; then
    BASE_URL="${BASE_URL}" artillery run \
        --output results/artillery-results.json \
        artillery-config.yml

    # Generate HTML report
    artillery report results/artillery-results.json \
        --output results/artillery-report.html

    echo -e "${GREEN}✓ Artillery tests completed${NC}"
    echo -e "HTML report: results/artillery-report.html"
else
    echo -e "${YELLOW}⚠ Artillery not installed, skipping Artillery tests${NC}"
    echo "Install Artillery: npm install -g artillery"
fi

# Performance benchmarks
echo -e "\n${YELLOW}Running performance benchmarks...${NC}"
echo "Testing /health endpoint..."
ab -n 10000 -c 100 -g results/health-benchmark.tsv "${BASE_URL}/health" > results/health-benchmark.txt 2>&1 || true

echo "Testing /api/v1/articles endpoint..."
ab -n 5000 -c 50 -g results/articles-benchmark.tsv "${BASE_URL}/api/v1/articles" > results/articles-benchmark.txt 2>&1 || true

echo -e "${GREEN}✓ Performance benchmarks completed${NC}"

# Summary
echo -e "\n========================================="
echo -e "${GREEN}Load Testing Complete!${NC}"
echo -e "========================================="
echo "Results saved in ./results/ directory"
echo ""
echo "Files generated:"
echo "  - k6-results.json"
echo "  - k6-summary.json"
echo "  - artillery-results.json"
echo "  - artillery-report.html"
echo "  - health-benchmark.txt"
echo "  - articles-benchmark.txt"
echo ""
echo "View Artillery HTML report:"
echo "  open results/artillery-report.html"
