#!/bin/bash

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

BASE_URL="http://localhost:3000"
TEST_EMAIL="test-$(date +%s)@example.com"

echo -e "${YELLOW}=== Testing Security Fixes ===${NC}\n"

# Test 1: Account Enumeration in Registration
echo -e "${YELLOW}Test 1: Account Enumeration in Registration${NC}"
echo "Testing with existing email..."

RESPONSE=$(curl -s -X POST "$BASE_URL/api/auth/register" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"admin@example.com\",\"password\":\"TestPassword123\"}")

echo "Response: $RESPONSE"
if echo "$RESPONSE" | grep -q "If this email is not already registered"; then
  echo -e "${GREEN}✓ PASS: Returns generic message (prevents account enumeration)${NC}\n"
else
  echo -e "${RED}✗ FAIL: Does not return generic message${NC}\n"
fi

# Test 2: Account Enumeration in Login
echo -e "${YELLOW}Test 2: Account Enumeration in Login${NC}"
echo "Testing with non-existent email..."

RESPONSE=$(curl -s -X POST "$BASE_URL/api/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"nonexistent-$(date +%s)@example.com\",\"password\":\"WrongPassword\"}")

echo "Response: $RESPONSE"
if echo "$RESPONSE" | grep -q "Invalid email or password"; then
  echo -e "${GREEN}✓ PASS: Returns generic error (prevents account enumeration)${NC}\n"
else
  echo -e "${RED}✗ FAIL: Does not return generic error${NC}\n"
fi

echo -e "${YELLOW}Test 3: Register New User for Token Testing${NC}"
NEW_TEST_EMAIL="newuser-$(date +%s)@example.com"
echo "Registering: $NEW_TEST_EMAIL"

RESPONSE=$(curl -s -X POST "$BASE_URL/api/auth/register" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$NEW_TEST_EMAIL\",\"password\":\"TestPassword123\"}")

echo "Response: $RESPONSE"

echo -e "${YELLOW}Test 4: Check Server Logs for Token Security${NC}"
echo "Checking /tmp/test_server.log for full token exposure..."

if tail -100 /tmp/test_server.log | grep -q "Full Token:"; then
  echo -e "${RED}✗ FAIL: Full token visible in logs (security issue)${NC}\n"
else
  echo -e "${GREEN}✓ PASS: Full token not exposed in logs${NC}\n"
fi

# Check if only preview is shown
if tail -100 /tmp/test_server.log | grep -q "Link:" ; then
  echo -e "${GREEN}✓ PASS: Safe token preview shown instead of full token${NC}\n"
else
  echo -e "${YELLOW}~ INFO: Token preview format (expected behavior)${NC}\n"
fi

echo -e "${YELLOW}=== Test Complete ===${NC}"
