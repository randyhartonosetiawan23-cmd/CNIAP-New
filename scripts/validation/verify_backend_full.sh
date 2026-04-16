#!/bin/bash
set -e

# Colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${YELLOW}Starting Comprehensive Backend Validation...${NC}"

# Source configurations and envs
# Ensure Rust and Go are in path if just installed
export PATH=$PATH:/usr/local/go/bin:$HOME/go/bin:$HOME/.cargo/bin

# 1. Validation Configuration Check
if [ ! -f "validation_config.yaml" ]; then
    echo -e "${RED}Error: validation_config.yaml not found!${NC}"
    exit 1
fi
echo -e "${GREEN}✓ Configuration found${NC}"

# 2. Go Engine Validation
echo -e "\n${YELLOW}=== Validating Go Engine ===${NC}"
cd go_engine
echo "Running Go Linters..."
golangci-lint run ./...
echo -e "${GREEN}✓ Go Lint passed${NC}"

echo "Running Go Tests..."
go test -v ./...
echo -e "${GREEN}✓ Go Tests passed${NC}"
cd ..

# 3. Rust Engine Validation
echo -e "\n${YELLOW}=== Validating Rust Engine ===${NC}"
cd rust_engine
echo "Running Rust Fmt Check..."
cargo fmt --check
echo -e "${GREEN}✓ Rust Fmt passed${NC}"

echo "Running Rust Clippy..."
cargo clippy -- -D warnings
echo -e "${GREEN}✓ Rust Clippy passed${NC}"

echo "Running Rust Tests..."
cargo test
echo -e "${GREEN}✓ Rust Tests passed${NC}"
cd ..

# 4. Python Backend Validation
echo -e "\n${YELLOW}=== Validating Python Backend ===${NC}"
cd backend
# Assume venv is active or we use full path. Using 'poetry run' or similar if applicable, 
# but based on file list, there is a .venv.
if [ -d ".venv" ]; then
    source .venv/bin/activate
fi

echo "Running Ruff..."
ruff check .
echo -e "${GREEN}✓ Python Ruff passed${NC}"

echo "Running Mypy..."
mypy .
echo -e "${GREEN}✓ Python Mypy passed${NC}"

echo "Running Pytest..."
pytest
echo -e "${GREEN}✓ Python Tests passed${NC}"
cd ..

echo -e "\n${GREEN}=== ALL BACKEND VALIDATION STEPS PASSED ===${NC}"
