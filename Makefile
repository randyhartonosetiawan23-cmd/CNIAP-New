# ==============================================================================
# CAMPUS NMS v2 - MAKEFILE (Production-Ready)
# ==============================================================================
# Automated operations for development, testing, and production deployment
# Version: 2.0.0 | Date: 2026-01-16
# ==============================================================================

.PHONY: backup restore health-check health audit
.PHONY: migrate migrate-new migrate-history shell-backend shell-frontend setup rebuild clean-slate
.PHONY: audit-polyglot audit-polyglot-full audit-version-matrix

# Default target
.DEFAULT_GOAL := help

# ==============================================================================
# VARIABLES
# ==============================================================================
# Environment Flags for performance
export DOCKER_BUILDKIT := 1
export COMPOSE_DOCKER_CLI_BUILD := 1

COMPOSE_DEV := docker compose -f deployment/docker-compose.dev.yml
COMPOSE_PROD := docker compose -f deployment/docker-compose.prod.yml
BACKEND_CONTAINER := cniap-v2-core-backend-v2
FRONTEND_CONTAINER := cniap-v2-ui-frontend
RADIUS_CONTAINER := cniap-v2-auth-radius
RUST_ENGINE_CONTAINER := cniap-v2-engine-rust
GO_ENGINE_CONTAINER := cniap-v2-engine-go

# Colors for output
RED := \033[0;31m
GREEN := \033[0;32m
YELLOW := \033[0;33m
BLUE := \033[0;34m
NC := \033[0m # No Color

# ==============================================================================
# HELP
# ==============================================================================
help: ## Show this help message
	@echo "$(BLUE)╔══════════════════════════════════════════════════════════════╗$(NC)"
	@echo "$(BLUE)║          CNIAP Enterprise v2 - Makefile Commands                 ║$(NC)"
	@echo "$(BLUE)╚══════════════════════════════════════════════════════════════╝$(NC)"
	@echo ""
	@echo "$(GREEN)🔧 CLEANUP & MAINTENANCE:$(NC)"
	@grep -E '^clean.*:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  $(YELLOW)%-20s$(NC) %s\n", $$1, $$2}'
	@echo ""
	@echo "$(GREEN)🚀 DEVELOPMENT:$(NC)"
	@grep -E '^dev-.*:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  $(YELLOW)%-20s$(NC) %s\n", $$1, $$2}'
	@echo ""
	@echo "$(GREEN)🏭 PRODUCTION:$(NC)"
	@grep -E '^prod-.*:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  $(YELLOW)%-20s$(NC) %s\n", $$1, $$2}'
	@echo ""
	@echo "$(GREEN)🧪 TESTING:$(NC)"
	@grep -E '^test.*:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  $(YELLOW)%-20s$(NC) %s\n", $$1, $$2}'
	@echo ""
	@echo "$(GREEN)✨ LINTING:$(NC)"
	@grep -E '^lint-.*:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  $(YELLOW)%-20s$(NC) %s\n", $$1, $$2}'
	@echo ""
	@echo "$(GREEN)💾 BACKUP & MONITORING:$(NC)"
	@grep -E '^(backup|restore|health-check|health|audit|audit-.*):.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  $(YELLOW)%-20s$(NC) %s\n", $$1, $$2}'
	@echo ""
	@echo "$(GREEN)🗄️  DATABASE MIGRATIONS:$(NC)"
	@grep -E '^migrate-?.*:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  $(YELLOW)%-20s$(NC) %s\n", $$1, $$2}'
	@echo ""
	@echo "$(GREEN)🛠️  UTILITIES:$(NC)"
	@grep -E '^(setup|rebuild|shell-.*):.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  $(YELLOW)%-20s$(NC) %s\n", $$1, $$2}'

# ==============================================================================
# CLEANUP OPERATIONS
# ==============================================================================
clean: ## Clean all Docker resources (containers, networks, volumes)
	@echo "$(RED)⚠️  WARNING: This will remove ALL CNIAP Enterprise containers and volumes!$(NC)"
	@echo "$(YELLOW)Press Ctrl+C within 5 seconds to cancel...$(NC)"
	@sleep 5
	@echo "$(BLUE)🧹 Stopping all containers...$(NC)"
	-$(COMPOSE_DEV) down -v 2>/dev/null || true
	-$(COMPOSE_PROD) down -v 2>/dev/null || true
	@echo "$(BLUE)🧹 Removing stuck containers...$(NC)"
	-docker ps -a -q --filter "name=cniap-v2-" | xargs -r docker rm -f
	@echo "$(GREEN)✅ Cleanup complete!$(NC)"

clean-docker: ## Force clean Docker system (use with caution!)
	@echo "$(RED)⚠️  WARNING: This will prune Docker system!$(NC)"
	@echo "$(YELLOW)Press Ctrl+C within 5 seconds to cancel...$(NC)"
	@sleep 5
	@echo "$(BLUE)🧹 Pruning Docker system...$(NC)"
	docker system prune -af
	@echo "$(GREEN)✅ Docker system cleaned!$(NC)"

clean-slate: ## Deep cleanup (containers, networks, orphans, volumes)
	@echo "$(RED)⚠️  WARNING: This will remove ALL containers and orphans!$(NC)"
	@$(COMPOSE_DEV) down -v --remove-orphans
	@$(COMPOSE_PROD) down -v --remove-orphans
	@echo "$(GREEN)✅ Clean slate achieved!$(NC)"

clean-soft: ## Soft clean (stop containers only, keep volumes)
	@echo "$(BLUE)🧹 Stopping containers (keeping volumes)...$(NC)"
	-$(COMPOSE_DEV) down 2>/dev/null || true
	-$(COMPOSE_PROD) down 2>/dev/null || true
	@echo "$(GREEN)✅ Containers stopped!$(NC)"

# ==============================================================================
# DEVELOPMENT OPERATIONS
# ==============================================================================
dev-up: ## Start development environment
	@echo "$(BLUE)🚀 Starting development environment...$(NC)"
	$(COMPOSE_DEV) up -d
	@echo "$(GREEN)✅ Development environment started!$(NC)"
	@echo "$(YELLOW)📊 Waiting for services to be healthy (30s)...$(NC)"
	@sleep 30
	@$(MAKE) dev-status

dev-down: ## Stop development environment
	@echo "$(BLUE)🛑 Stopping development environment...$(NC)"
	$(COMPOSE_DEV) down
	@echo "$(GREEN)✅ Development environment stopped!$(NC)"

dev-restart: dev-down dev-up ## Restart development environment

dev-logs: ## Show development logs (follow mode)
	$(COMPOSE_DEV) logs -f

dev-logs-tail: ## Show last 100 lines of development logs
	$(COMPOSE_DEV) logs --tail=100

dev-status: ## Check development environment status
	@echo "$(BLUE)📊 Development Environment Status:$(NC)"
	@$(COMPOSE_DEV) ps
	@echo ""
	@echo "$(BLUE)🏥 Health Status:$(NC)"
	@$(COMPOSE_DEV) ps --format json | jq -r '.[] | "\(.Name): \(.Health)"'

# ==============================================================================
# TESTING OPERATIONS
# ==============================================================================
test: test-backend ## Run all tests

test-backend-local: ## Run backend tests locally (outside Docker)
	@echo "$(BLUE)🧪 Running backend tests locally...$(NC)"
	@echo "$(YELLOW)Ensuring database is available...$(NC)"
	@$(COMPOSE_DEV) up -d db redis rabbitmq
	@sleep 5
	@echo "$(BLUE)Running pytest with coverage...$(NC)"
	cd backend && uv run pytest -v --cov=app --cov-report=term-missing --cov-report=html
	@echo "$(GREEN)✅ Tests completed! Coverage report: backend/htmlcov/index.html$(NC)"

test-backend-fast: ## Run backend tests without coverage (fast)
	@echo "$(BLUE)🧪 Running backend tests (fast mode)...$(NC)"
	@$(COMPOSE_DEV) up -d db redis rabbitmq
	@sleep 3
	cd backend && uv run pytest -v --tb=short

test-backend-watch: ## Run tests in watch mode
	@echo "$(BLUE)🔄 Running tests in watch mode...$(NC)"
	@$(COMPOSE_DEV) up -d db redis rabbitmq
	cd backend && uv run ptw -- -v --tb=short

test-coverage: ## Generate and open coverage report
	@$(MAKE) test-backend
	@echo "$(BLUE)📊 Opening coverage report...$(NC)"
	@xdg-open backend/htmlcov/index.html 2>/dev/null || open backend/htmlcov/index.html 2>/dev/null || echo "Please open: backend/htmlcov/index.html"

rebuild: ## Force rebuild and recreate development containers
	@echo "$(BLUE)🏗️  Rebuilding development environment...$(NC)"
	$(COMPOSE_DEV) up -d --build --force-recreate --remove-orphans
	@echo "$(GREEN)✅ Rebuild complete!$(NC)"

setup: ## First-time setup (clean -> build -> up -> migrate)
	@echo "$(BLUE)🏗️  Performing full setup...$(NC)"
	@$(MAKE) clean-slate
	@$(MAKE) dev-up
	@echo "$(YELLOW)⏳ Waiting for DB to be ready...$(NC)"
	@sleep 10
	@$(MAKE) migrate
	@echo "$(GREEN)✅ Setup complete!$(NC)"

# ==============================================================================
# PRODUCTION OPERATIONS
# ==============================================================================
prod-build: ## Build production images (fresh, no cache, with host network for Go proxy)
	@echo "$(BLUE)🏗️  Building production images (this may take 10-15 minutes)...$(NC)"
	@echo "$(YELLOW)📡 Using host network mode to bypass Docker bridge TLS issues$(NC)"
	COMPOSE_DOCKER_CLI_BUILD=1 DOCKER_BUILDKIT=1 $(COMPOSE_PROD) build --no-cache --build-arg BUILDKIT_INLINE_CACHE=1
	@echo "$(GREEN)✅ Production images built!$(NC)"

prod-up: ## Start production environment
	@echo "$(BLUE)🚀 Starting production environment...$(NC)"
	$(COMPOSE_PROD) up -d
	@echo "$(GREEN)✅ Production environment started!$(NC)"
	@echo "$(YELLOW)📊 Waiting for services to be healthy (60s)...$(NC)"
	@sleep 60
	@$(MAKE) prod-status

prod-down: ## Stop production environment
	@echo "$(BLUE)🛑 Stopping production environment...$(NC)"
	$(COMPOSE_PROD) down
	@echo "$(GREEN)✅ Production environment stopped!$(NC)"

prod-restart: prod-down prod-up ## Restart production environment

prod-logs: ## Show production logs (follow mode)
	$(COMPOSE_PROD) logs -f

prod-logs-tail: ## Show last 100 lines of production logs
	$(COMPOSE_PROD) logs --tail=100

prod-status: ## Check production environment status
	@echo "$(BLUE)📊 Production Environment Status:$(NC)"
	@$(COMPOSE_PROD) ps
	@echo ""
	@echo "$(BLUE)🏥 Health Status:$(NC)"
	@$(COMPOSE_PROD) ps | grep -E "(healthy|unhealthy)" || echo "$(YELLOW)⏳ Services starting...$(NC)"
	@echo ""
	@echo "$(BLUE)💾 Resource Usage:$(NC)"
	@docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}" | grep "cniap-v2-" || true

prod-validate: ## Validate production logs for errors
	@echo "$(BLUE)🔍 Validating production logs...$(NC)"
	@$(COMPOSE_PROD) logs --tail=200 2>&1 | grep -iE "(error|fail|exception|critical)" | grep -v "ERROR_LEVEL" || echo "$(GREEN)✅ No critical errors found!$(NC)"

# ==============================================================================
# TESTING OPERATIONS
# ==============================================================================
test-backend: ## Run backend tests with coverage
	@echo "$(BLUE)🧪 Running backend tests...$(NC)"
	docker exec $(BACKEND_CONTAINER) pytest tests/ -v --cov=app --cov-report=term-missing --cov-report=html
	@echo "$(GREEN)✅ Backend tests complete!$(NC)"

test-frontend: ## Run frontend tests with coverage
	@echo "$(BLUE)🧪 Running frontend tests...$(NC)"
	docker exec $(FRONTEND_CONTAINER) pnpm test -- --coverage --run
	@echo "$(GREEN)✅ Frontend tests complete!$(NC)"

test-engines: ## Run engine tests
	@echo "$(BLUE)🧪 Running Go engine tests...$(NC)"
	@if docker exec $(GO_ENGINE_CONTAINER) sh -lc 'command -v go >/dev/null 2>&1'; then \
		docker exec $(GO_ENGINE_CONTAINER) go test -v ./... -cover; \
	else \
		echo "$(YELLOW)⚠️  Go toolchain not found in container, using host toolchain.$(NC)"; \
		cd go_engine && go test -v ./... -cover; \
	fi
	@echo "$(BLUE)🧪 Running Rust engine tests...$(NC)"
	@if docker exec $(RUST_ENGINE_CONTAINER) sh -lc 'command -v cargo >/dev/null 2>&1'; then \
		docker exec $(RUST_ENGINE_CONTAINER) cargo test --release; \
	else \
		echo "$(YELLOW)⚠️  Cargo not found in container, using host toolchain.$(NC)"; \
		cd rust_engine && cargo test --release; \
	fi
	@echo "$(GREEN)✅ Engine tests complete!$(NC)"

test-all: ## Run all tests sequentially
	@echo "$(BLUE)🧪 Running complete test suite...$(NC)"
	@$(MAKE) test-backend
	@$(MAKE) test-frontend
	@$(MAKE) test-engines
	@echo "$(GREEN)✅ All tests complete!$(NC)"

# ==============================================================================
# LINTING OPERATIONS
# ==============================================================================
lint-backend: ## Run backend linting (Ruff + Mypy)
	@echo "$(BLUE)✨ Running backend linting...$(NC)"
	docker exec $(BACKEND_CONTAINER) ruff check app --select ALL --ignore D
	docker exec $(BACKEND_CONTAINER) mypy app --strict --no-error-summary
	@echo "$(GREEN)✅ Backend linting complete!$(NC)"

lint-frontend: ## Run frontend linting (ESLint + TypeScript)
	@echo "$(BLUE)✨ Running frontend linting...$(NC)"
	docker exec $(FRONTEND_CONTAINER) pnpm run lint
	docker exec $(FRONTEND_CONTAINER) npx tsc --noEmit
	@echo "$(GREEN)✅ Frontend linting complete!$(NC)"

lint-all: ## Run all linting checks
	@$(MAKE) lint-backend
	@$(MAKE) lint-frontend
	@echo "$(GREEN)✅ All linting complete!$(NC)"

# ==============================================================================
# DATABASE MIGRATIONS (ALEMBIC)
# ==============================================================================
migrate: ## Apply all pending database migrations
	@echo "$(BLUE)🗄️  Applying database migrations...$(NC)"
	docker exec $(BACKEND_CONTAINER) alembic upgrade head
	@echo "$(GREEN)✅ Migrations applied!$(NC)"

migrate-new: ## Create a new migration script (e.g., make migrate-new m="add_user_table")
	@echo "$(BLUE)🗄️  Creating new migration...$(NC)"
	@if [ -z "$(m)" ]; then echo "$(RED)❌ Error: m variable missing! Use: make migrate-new m='message'$(NC)"; exit 1; fi
	docker exec $(BACKEND_CONTAINER) alembic revision --autogenerate -m "$(m)"
	@echo "$(GREEN)✅ Migration script created!$(NC)"

migrate-history: ## View migration history
	@docker exec $(BACKEND_CONTAINER) alembic history --verbose | head -n 20

# ==============================================================================
# BACKUP & MONITORING
# ==============================================================================
backup: ## Backup production database
	@echo "$(BLUE)💾 Creating database backup...$(NC)"
	@mkdir -p backups
	docker exec cniap-v2-db-timescale pg_dump -U postgres db_cniap > backups/backup_$$(date +%Y%m%d_%H%M%S).sql
	@echo "$(GREEN)✅ Backup created in backups/ directory!$(NC)"

restore: ## Restore database from backup (requires BACKUP_FILE variable)
	@echo "$(BLUE)💾 Restoring database from $(BACKUP_FILE)...$(NC)"
	@if [ -z "$(BACKUP_FILE)" ]; then echo "$(RED)❌ Error: BACKUP_FILE not specified!$(NC)"; exit 1; fi
	docker exec -i cniap-v2-db-timescale psql -U postgres db_cniap < $(BACKUP_FILE)
	@echo "$(GREEN)✅ Database restored!$(NC)"

health-check: ## Comprehensive health check (detailed)
	@$(MAKE) health
	@echo ""
	@echo "$(YELLOW)📝 Recent Critical Errors:$(NC)"
	@$(COMPOSE_DEV) logs --tail=100 2>&1 | grep -iE "(error|fail|exception|fatal|critical)" | grep -v "ERROR_LEVEL" | head -n 10 || echo "$(GREEN)✅ No critical errors found$(NC)"

health: ## Quick health status summary
	@echo "$(BLUE)🏥 CNIAP Stack Health:$(NC)"
	@docker ps --filter "name=cniap-v2-" --format "table {{.Names}}\t{{.Status}}" | sed 's/ (healthy)/  [OK]/g' | sed 's/ (unhealthy)/ [FAIL]/g'

audit: ## Deep log audit across all containers
	@echo "$(BLUE)🔍 Auditing all container logs for errors...$(NC)"
	@for container in $$(docker ps --filter "name=cniap-v2-" --format "{{.Names}}"); do \
		echo -n "$$container: "; \
		errors=$$(docker logs $$container 2>&1 | grep -iE "(error|fail|exception|fatal|critical)" | grep -v "ERROR_LEVEL" | wc -l); \
		if [ $$errors -gt 0 ]; then \
			echo "$(RED)$$errors errors found!$(NC) (use 'docker logs $$container' to inspect)"; \
		else \
			echo "$(GREEN)Clean$(NC)"; \
		fi; \
	done

# ==============================================================================
# POLYGLOT AUDIT
# ==============================================================================
audit-polyglot: ## Run strict polyglot audit (lint/type parity)
	@echo "$(BLUE)🔎 Running strict polyglot audit...$(NC)"
	bash scripts/validation/audit_polyglot_strict.sh

audit-polyglot-full: ## Run strict polyglot audit including tests
	@echo "$(BLUE)🔎 Running strict polyglot audit with tests...$(NC)"
	bash scripts/validation/audit_polyglot_strict.sh --with-tests

audit-version-matrix: ## Generate version compatibility matrix report
	@echo "$(BLUE)📋 Generating version compatibility matrix...$(NC)"
	python3 scripts/validation/audit_version_matrix.py

# ==============================================================================
# SHELL ACCESS
# ==============================================================================
shell-backend: ## Access backend container shell
	docker exec -it $(BACKEND_CONTAINER) /bin/bash

shell-frontend: ## Access frontend container shell
	docker exec -it $(FRONTEND_CONTAINER) /bin/sh

shell-db: ## Access database shell
	docker exec -it cniap-v2-db-timescale psql -U postgres db_cniap

# ==============================================================================
# DEPLOYMENT WORKFLOW
# ==============================================================================
deploy-prod: clean prod-build prod-up ## Full production deployment (clean → build → deploy)
	@echo "$(GREEN)✅ Production deployment complete!$(NC)"
	@echo "$(YELLOW)📊 Verify with: make prod-status$(NC)"
	@echo "$(YELLOW)📝 Check logs: make prod-logs-tail$(NC)"

deploy-dev: clean dev-up ## Full development deployment (clean → deploy)
	@echo "$(GREEN)✅ Development deployment complete!$(NC)"

# ==============================================================================
# QUICK SHORTCUTS
# ==============================================================================
up: dev-up ## Alias for dev-up
down: dev-down ## Alias for dev-down
restart: dev-restart ## Alias for dev-restart
logs: dev-logs-tail ## Alias for dev-logs-tail
status: dev-status ## Alias for dev-status
