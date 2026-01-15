# ╔══════════════════════════════════════════════════════════════════════════════╗
# ║                      🏫 CNIAP - AUTO PILOT v2.0                               ║
# ║                      Campus Network Intelligence & Automation Platform        ║
# ║                      Secure SDLC • Zero Trust Ready                           ║
# ║                      Polyglot: Python | Go | Rust                             ║
# ╚══════════════════════════════════════════════════════════════════════════════╝

# [SOLUSI 1] FORCE UTF-8 (Mandatory for Emojis)
export LANG := C.UTF-8
export LC_ALL := C.UTF-8
export PYTHONUTF8 := 1

# ┌──────────────────────────────────────────────────────────────────────────────┐
# │ CONFIGURATION                                                                 │
# └──────────────────────────────────────────────────────────────────────────────┘

COMPOSE_FILE := deployment/docker-compose.dev.yml
# Environment Files (Split by Environment + Service - Enterprise Standard)
ENV_SHARED := deployment/environments/shared/common.env
ENV_INFRA  := deployment/environments/dev/infrastructure.env

PROJECT_NAME := cniap-v2
VERSION      := 2.0.0

# Stack versions (Dec 2025)
GO_VERSION   := 1.25
RUST_VERSION := 1.92
NODE_VERSION := 22
PY_VERSION   := 3.13

# Clean output mode (plain = linear, no repeated lines)
export DOCKER_BUILDKIT := 1
export COMPOSE_DOCKER_CLI_BUILD := 1

# Docker Compose base command
# NOTE: Project name must match the `name:` in docker-compose.dev.yml (lowercased)
DC := BUILDKIT_PROGRESS=plain docker compose -p $(PROJECT_NAME) --env-file $(ENV_SHARED) --env-file $(ENV_INFRA) -f $(COMPOSE_FILE)

# Auto-detect TTY for CI compatibility
INTERACTIVE := $(shell test -t 0 && echo 1 || echo 0)
ifeq ($(INTERACTIVE),1)
	TTY_FLAG := -it
	EXEC_FLAG :=
else
	TTY_FLAG :=
	EXEC_FLAG := -T
endif

DC_RUN  := $(DC) run --rm $(TTY_FLAG)
DC_EXEC := $(DC) exec $(EXEC_FLAG)

# ┌──────────────────────────────────────────────────────────────────────────────┐
# │ COLOR PALETTE (Modern Terminal)                                               │
# └──────────────────────────────────────────────────────────────────────────────┘

# Primary Colors
CYAN    := \033[96m
GREEN   := \033[92m
YELLOW  := \033[93m
RED     := \033[91m
MAGENTA := \033[95m
BLUE    := \033[94m
WHITE   := \033[97m

# Styles
BOLD    := \033[1m
DIM     := \033[2m
RESET   := \033[0m

# ┌──────────────────────────────────────────────────────────────────────────────┐
# │ ICONS & SYMBOLS                                                               │
# └──────────────────────────────────────────────────────────────────────────────┘

# Symbols (Safe everywhere)
SYM_OK    := ✓
SYM_ERR   := ✖
SYM_WARN  := !
SYM_ARROW := →
SYM_INFO  := ℹ

# Emojis (Decorative)
EMO_ROCKET := 🚀
EMO_BUILD  := 🔨
EMO_DB     := 🗄️
EMO_SEC    := �️
EMO_LOG    := 📜
EMO_CLEAN  := 🧹
EMO_CHART  := 📊
EMO_TOOLS  := 🔧
EMO_SHELL  := 🖥️
EMO_WARN   := ⚠️
EMO_DEAD   := 💀
EMO_ZOMBIE := 🧟

# Language Icons
EMO_GO     := 🔵
EMO_RUST   := 🦀
EMO_PY     := 🐍
EMO_NODE   := ⚛️


# ┌──────────────────────────────────────────────────────────────────────────────┐
# │ HELPER FUNCTIONS                                                              │
# └──────────────────────────────────────────────────────────────────────────────┘

# Print section header (box style)
define HEADER
	@printf "\n$(BOLD)$(MAGENTA)╔═══════════════════════════════════════════════════════════════════╗$(RESET)\n"
	@printf "$(BOLD)$(MAGENTA)║ %-65s ║$(RESET)\n" "$(1)"
	@printf "$(BOLD)$(MAGENTA)╚═══════════════════════════════════════════════════════════════════╝$(RESET)\n"
endef

# Print mini header (line style)
define MINI_HEADER
	@printf "\n$(BOLD)$(CYAN)── $(1) ──$(RESET)\n\n"
endef

# Print step
define STEP
	@printf "$(CYAN)$(SYM_ARROW)$(RESET) $(1)\n"
endef

# Print success
define SUCCESS
	@printf "$(GREEN)$(SYM_OK)$(RESET) $(1)\n"
endef

# Print warning
define WARN
	@printf "$(YELLOW)$(SYM_WARN)$(RESET) $(1)\n"
endef

# Print error
define ERROR
	@printf "$(RED)$(SYM_ERR)$(RESET) $(1)\n"
endef

# Print info
define INFO
	@printf "$(BLUE)$(SYM_INFO)$(RESET)  $(DIM)$(1)$(RESET)\n"
endef

# Print table row
define TABLE_ROW
	@printf "  $(DIM)│$(RESET) $(CYAN)%-18s$(RESET) $(DIM)│$(RESET) %-40s $(DIM)│$(RESET)\n" "$(1)" "$(2)"
endef

# Retry command (3 attempts) - Robust against flaky network
define RETRY
	@for i in 1 2 3; do \
		if $(1); then exit 0; fi; \
		printf "\n$(YELLOW)$(SYM_WARN) Command failed (Attempt $$i/3). Retrying in 5s...$(RESET)\n\n"; \
		sleep 5; \
		done; \
	printf "$(RED)$(SYM_ERR) Command permanently failed after 3 attempts.$(RESET)\n"; \
	exit 1
endef

# ┌──────────────────────────────────────────────────────────────────────────────┐
# │ PHONY TARGETS                                                                 │
# └──────────────────────────────────────────────────────────────────────────────┘

# Core
.PHONY: help info dashboard dev up down down-force restart logs ps status health fix-zombies

# Build & Setup
.PHONY: setup build build-backend build-frontend build-rust build-go rebuild pull

# Database
.PHONY: migrate migrate-new migrate-down

# Quality & Security
.PHONY: lint fix test audit

# Shells
.PHONY: shell backend-shell frontend-shell rust-shell go-shell worker-shell scheduler-shell radius-shell db-shell redis-cli rabbit-shell

# Logs
.PHONY: logs-backend logs-worker logs-scheduler logs-db logs-redis logs-rabbit logs-radius logs-rust logs-go logs-frontend

# Cleanup & Maintenance
.PHONY: cleanup cleanup-deep docker-health clean nuke

# Monitoring
.PHONY: monitoring-up monitoring-down tools-up tools-down

.DEFAULT_GOAL := help

# ╔══════════════════════════════════════════════════════════════════════════════╗
# ║  HELP & INFO                                                                  ║
# ╚══════════════════════════════════════════════════════════════════════════════╝

# Help target moved to end of file

info: ## Show stack information
	$(call HEADER,Stack Information)
	@printf "\n"
	@printf "  $(BOLD)Project:$(RESET)     $(CYAN)$(PROJECT_NAME)$(RESET)\n"
	@printf "  $(BOLD)Version:$(RESET)     $(VERSION)\n"
	@printf "  $(BOLD)Compose:$(RESET)     $(COMPOSE_FILE)\n"
	@printf "\n"
	@printf "  $(BOLD)$(BLUE)Technology Stack:$(RESET)\n"
	@printf "  $(DIM)├─$(RESET) $(EMO_PY)  Python    $(PY_VERSION)-slim-bookworm\n"
	@printf "  $(DIM)├─$(RESET) $(EMO_GO)  Go        $(GO_VERSION)-bookworm\n"
	@printf "  $(DIM)├─$(RESET) $(EMO_RUST)  Rust      $(RUST_VERSION)-slim-bookworm (edition 2024)\n"
	@printf "  $(DIM)└─$(RESET) $(EMO_NODE)   Node      $(NODE_VERSION)-alpine\n"
	@printf "\n"
	@printf "  $(BOLD)$(BLUE)Infrastructure:$(RESET)\n"
	@printf "  $(DIM)├─$(RESET) 🐘 PostgreSQL + TimescaleDB\n"
	@printf "  $(DIM)├─$(RESET) 🐰 RabbitMQ 4.2\n"
	@printf "  $(DIM)├─$(RESET) 💾 Redis 8.4\n"
	@printf "  $(DIM)└─$(RESET) 🔐 FreeRADIUS 3.2\n"
	@printf "\n"

dashboard: ## Show live dashboard
	$(call HEADER,System Dashboard)
	@printf "\n"
	@printf "  $(BOLD)🐳 Container Status$(RESET)\n"
	@printf "  $(DIM)─────────────────────────────────────────────────────────$(RESET)\n"
	@$(DC) ps --format "table {{.Name}}\t{{.Status}}\t{{.Ports}}" 2>/dev/null || echo "  No containers running"
	@printf "\n"
	@printf "  $(BOLD)💾 Resource Usage$(RESET)\n"
	@printf "  $(DIM)─────────────────────────────────────────────────────────$(RESET)\n"
	@docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}" 2>/dev/null | head -12 || echo "  No stats available"
	@printf "\n"
	@printf "  $(BOLD)🔗 Quick Links$(RESET)\n"
	@printf "  $(DIM)─────────────────────────────────────────────────────────$(RESET)\n"
	@printf "  $(DIM)├─$(RESET) Backend API    → $(CYAN)http://127.0.0.1:8000$(RESET)\n"
	@printf "  $(DIM)├─$(RESET) Frontend       → $(CYAN)http://127.0.0.1:3000$(RESET)\n"
	@printf "  $(DIM)├─$(RESET) RabbitMQ UI    → $(CYAN)http://127.0.0.1:15672$(RESET)\n"
	@printf "  $(DIM)├─$(RESET) Rust Engine    → $(CYAN)http://127.0.0.1:8090$(RESET)\n"
	@printf "  $(DIM)└─$(RESET) Go Engine      → $(CYAN)http://127.0.0.1:8091$(RESET)\n"
	@printf "\n"

# ╔══════════════════════════════════════════════════════════════════════════════╗
# ║  DEVELOPMENT WORKFLOW                                                         ║
# ╚══════════════════════════════════════════════════════════════════════════════╝

##@ 🚀 Development

dev: ## Start services + follow logs (recommended)
	$(call HEADER,Starting Development Environment)
	$(call STEP,Starting all services...)
	@$(DC) up -d --wait --remove-orphans
	@printf "\n"
	@$(DC) ps --format "table {{.Name}}\t{{.Status}}"
	$(call SUCCESS,Services started!)
	@printf "\n"
	$(call INFO,Quick Links:)
	@printf "  $(DIM)•$(RESET) API:        $(CYAN)http://127.0.0.1:8000$(RESET)\n"
	@printf "  $(DIM)•$(RESET) Frontend:   $(CYAN)http://127.0.0.1:3000$(RESET)\n"
	@printf "  $(DIM)•$(RESET) RabbitMQ:   $(CYAN)http://127.0.0.1:15672$(RESET)\n"
	@printf "\n"
	$(call STEP,Following logs... (Ctrl+C to detach))
	@$(DC) logs -f

up: ## Start services (background)
	$(call HEADER,Starting Services)
	$(call STEP,Starting all services...)
	@$(DC) up -d --wait --remove-orphans
	@printf "\n"
	@$(DC) ps --format "table {{.Name}}\t{{.Status}}"
	@printf "\n"
	$(call SUCCESS,All services are running!)

# ==============================================================================
# PROD COMMANDS (Enterprise)
# ==============================================================================
# Production Compose Flags (Base + Prod Override)
PROD_FLAGS := -f $(COMPOSE_FILE) -f deployment/docker-compose.prod.yml

prod-up: ## Start PRODUCTION stack
	$(call HEADER,Deploying Production Stack)
	$(call STEP,Building optimized images...)
	@docker compose $(PROD_FLAGS) build
	$(call STEP,Starting production containers...)
	@docker compose $(PROD_FLAGS) up -d
	$(call SUCCESS,Production Deployed!)

prod-down: ## Stop PRODUCTION stack
	$(call HEADER,Stopping Production Stack)
	@docker compose $(PROD_FLAGS) down
	$(call SUCCESS,Production Stopped!)

deploy: prod-up ## Alias for prod-up

down: ## 🛑 Stop all services
	$(call HEADER,Stopping Services)
	$(call STEP,Stopping containers...)
	@$(DC) down --remove-orphans --timeout 30
	$(call SUCCESS,All services stopped!)

down-force: ## Force stop + remove zombie containers
	$(call HEADER,Force Stopping Services)
	$(call WARN,Force stopping all containers...)
	@docker ps -aq --filter "label=com.docker.compose.project=$(PROJECT_NAME)" | xargs -r docker stop -t 5 2>/dev/null || true
	@docker ps -aq --filter "label=com.docker.compose.project=$(PROJECT_NAME)" | xargs -r docker rm -f 2>/dev/null || true
	$(call SUCCESS,Force cleanup completed!)

fix-zombies: ## Kill zombie containers (name conflict fix)
	$(call HEADER,Killing Zombie Containers)
	$(call WARN,Searching for containers named 'cniap-*' or 'campus-niap-*'...)
	@docker ps -aq --filter "name=cniap-" | xargs -r docker rm -f
	@docker ps -aq --filter "name=cniap-v2-" | xargs -r docker rm -f
	@docker ps -aq --filter "name=campus-niap-" | xargs -r docker rm -f
	@docker ps -aq --filter "name=campus_nms_" | xargs -r docker rm -f
	$(call SUCCESS,Zombies neutralized! You can now run 'make up'.)

restart: down up ## Restart all services

logs: ## Stream logs from all services
	@$(DC) logs -f

ps: status ## Alias for status

status: ## Show container status
	$(call HEADER,Container Status)
	@$(DC) ps --format "table {{.Name}}\t{{.Status}}\t{{.Ports}}"

health: ## 🏥 Quick health check
	$(call HEADER,Service Health Check)
	@printf "\n"
	@printf "  $(BOLD)Checking services...$(RESET)\n\n"
	@$(DC) ps --format "  {{if eq .Status \"running\"}}$(GREEN)●$(RESET){{else}}$(RED)●$(RESET){{end}} {{.Name}}: {{.Status}}" 2>/dev/null || echo "  No containers"
	@printf "\n"
	$(call STEP,Testing endpoints...)
	@curl -sf http://localhost:8000/health >/dev/null 2>&1 && printf "  $(GREEN)●$(RESET) Backend API: healthy\n" || printf "  $(RED)●$(RESET) Backend API: not responding\n"
	@curl -sf http://localhost:15672 >/dev/null 2>&1 && printf "  $(GREEN)●$(RESET) RabbitMQ:    healthy\n" || printf "  $(RED)●$(RESET) RabbitMQ:    not responding\n"
	@curl -sf http://localhost:3000 >/dev/null 2>&1 && printf "  $(GREEN)●$(RESET) Frontend:    healthy\n" || printf "  $(RED)●$(RESET) Frontend:    not responding\n"
	@printf "\n"

# ╔══════════════════════════════════════════════════════════════════════════════╗
# ║  BUILD & SETUP                                                                ║
# ╚══════════════════════════════════════════════════════════════════════════════╝

##@ 🔨 Build & Setup

setup: ## First-time setup (certs → build → migrate)
	$(call HEADER,First-Time Setup)
	$(call STEP,[1/5] Generating certificates...)
	@if [ -d backend/radius-config/certs ]; then \
		cd backend/radius-config/certs && ./bootstrap 2>/dev/null || true; \
	fi
	$(call STEP,[2/5] Building images...)
	$(call RETRY,$(DC) build)
	$(call STEP,[3/5] Starting infrastructure...)
	@$(DC) up -d db redis rabbitmq
	@sleep 10
	$(call STEP,[4/5] Provisioning RabbitMQ user...)
	@docker exec cniap-v2-broker-rabbitmq rabbitmqctl add_user cniap_user "$$(grep RABBITMQ_PASS deployment/environments/dev/infrastructure.env | cut -d= -f2)" 2>/dev/null || true
	@docker exec cniap-v2-broker-rabbitmq rabbitmqctl set_permissions -p / cniap_user ".*" ".*" ".*" 2>/dev/null || true
	@docker exec cniap-v2-broker-rabbitmq rabbitmqctl set_user_tags cniap_user administrator 2>/dev/null || true
	$(call STEP,[5/5] Running migrations...)
	@$(DC) run --rm backend alembic upgrade head || true
	$(call SUCCESS,Setup complete! Run 'make dev' to start.)

build: ## Build all images (with retry)
	$(call HEADER,Building All Images)
	$(call STEP,$(EMO_PY) Building Python services...)
	$(call RETRY,$(DC) build backend taskiq_worker taskiq_scheduler)
	$(call STEP,$(EMO_NODE) Building frontend...)
	$(call RETRY,$(DC) build frontend)
	$(call STEP,$(EMO_RUST) Building Rust engine...)
	$(call RETRY,$(DC) build rust_engine)
	$(call STEP,$(EMO_GO) Building Go engine...)
	$(call RETRY,$(DC) build go_engine)
	$(call SUCCESS,All images built successfully!)

build-backend: ## Build backend only
	$(call HEADER,Building Backend)
	$(call RETRY,$(DC) build backend taskiq_worker taskiq_scheduler)
	$(call SUCCESS,Backend built!)

build-frontend: ## Build frontend only
	$(call HEADER,Building Frontend)
	$(call RETRY,$(DC) build frontend)
	$(call SUCCESS,Frontend built!)

build-rust: ## Build Rust engine only
	$(call HEADER,Building Rust Engine)
	$(call RETRY,$(DC) build rust_engine)
	$(call SUCCESS,Rust engine built!)

build-go: ## Build Go engine only
	$(call HEADER,Building Go Engine)
	$(call RETRY,$(DC) build go_engine)
	$(call SUCCESS,Go engine built!)

rebuild: ## Rebuild all (no cache)
	$(call HEADER,Rebuilding Images - No Cache)
	$(call WARN,This may take a while...)
	$(call RETRY,$(DC) build --no-cache)
	$(call SUCCESS,Rebuild complete!)

pull: ## Pull latest images
	$(call HEADER,Pulling Images)
	$(call RETRY,$(DC) pull)
	$(call SUCCESS,Images pulled!)

clean-simulation: ## 🧪 Full Clean Simulation (Wipe Data + Rebuild + Start)
	$(call HEADER,Starting Clean Simulation)
	$(call WARN,This will DESTROY all data and rebuild containers from scratch.)
	@$(DC) down -v --remove-orphans
	$(call STEP,Rebuilding images (no cache)...)
	@$(DC) build --no-cache
	$(call STEP,Starting system (automated init)...)
	@$(DC) up -d --wait --remove-orphans
	$(call SUCCESS,Simulation complete! System is fresh and running.)
	$(call INFO,Admin user: admin_core / DevAdmin@Cniap2025!)

# ╔══════════════════════════════════════════════════════════════════════════════╗
# ║  DATABASE & MIGRATION                                                         ║
# ╚══════════════════════════════════════════════════════════════════════════════╝


# ╔══════════════════════════════════════════════════════════════════════════════╗
# ║  DATABASE & MIGRATION                                                         ║
# ╚══════════════════════════════════════════════════════════════════════════════╝

##@ 🗄️ Database

migrate: ## Run database migrations (Safe & Idempotent)
	$(call HEADER,Database Migration)
	$(call STEP,Applying migrations safely...)
	@$(DC_RUN) backend python scripts/safe_migrate.py
	$(call SUCCESS,Migrations verified!)

migrate-force: ## ⚠️ Force run alembic upgrade head
	$(call HEADER,Force Migration)
	$(call WARN,Forcing alembic upgrade...)
	@$(DC_RUN) backend alembic upgrade head
	$(call SUCCESS,Force migration complete!)

migrate-new: ## Create new migration (usage: make migrate-new m="message")
	$(call HEADER,Creating New Migration)
	$(call STEP,Auto-generating migration...)
	@$(DC_RUN) backend alembic revision --autogenerate -m "$(or $(m),auto_migration)"
	$(call SUCCESS,Migration created!)

migrate-down: ## Rollback one migration
	$(call HEADER,Rolling Back Migration)
	$(call WARN,Rolling back one step...)
	@$(DC_RUN) backend alembic downgrade -1
	$(call SUCCESS,Rollback complete!)

db-reset: ## 💥 Reset Database (Dev Only - Wipes Data)
	$(call HEADER,Resetting Development Database)
	$(call WARN,This will DESTROY all data in Postgres & Redis!)
	@read -p "Type 'RESET' to confirm: " confirm && [ "$$confirm" = "RESET" ] && \
		$(DC) stop db redis && \
		$(DC) rm -f -v db redis && \
		docker volume rm -f campus-nms-dev_postgres_data_dev campus-nms-dev_redis_data_dev && \
		$(DC) up -d db redis && \
		$(call STEP,Waiting for DB to initialize...) && \
		sleep 5 && \
		$(call STEP,Running migrations...) && \
		$(DC_RUN) backend python scripts/safe_migrate.py && \
		$(call SUCCESS,Database reset & re-migrated!) || \
		printf "$(YELLOW)⚡ Cancelled.$(RESET)\n"

init-zabbix: ## 📊 Initialize Zabbix Database (Required on fresh builds)
	$(call HEADER,Initializing Zabbix Database)
	$(call STEP,Running Zabbix schema initialization...)
	@bash deployment/scripts/init_zabbix_db.sh
	$(call SUCCESS,Zabbix database initialized!)
	$(call STEP,Restarting Zabbix server...)
	@$(DC) restart zabbix-server
	$(call SUCCESS,Zabbix server restarted. Access at http://localhost:8081)

verify: ## 🔍 Verify environment health
	$(call HEADER,Environment Verification)
	$(call STEP,Checking container status...)
	@$(DC) ps --format "table {{.Name}}\t{{.Status}}\t{{.State}}"
	@printf "\n"
	$(call STEP,Checking endpoints...)
	@curl -sf -o /dev/null -w "  $(GREEN)✓$(RESET) Backend API:  %{http_code}\n" http://localhost:8000/health || printf "  $(RED)✗$(RESET) Backend API:  Unreachable\n"
	@curl -sf -o /dev/null -w "  $(GREEN)✓$(RESET) RabbitMQ:     %{http_code}\n" http://localhost:15672 || printf "  $(RED)✗$(RESET) RabbitMQ:     Unreachable\n"
	@curl -sf -o /dev/null -w "  $(GREEN)✓$(RESET) Frontend:     %{http_code}\n" http://localhost:3000 || printf "  $(RED)✗$(RESET) Frontend:     Unreachable\n"
	$(call SUCCESS,Verification finished.)


# ╔══════════════════════════════════════════════════════════════════════════════╗
# ║  QUALITY & SECURITY                                                           ║
# ╚══════════════════════════════════════════════════════════════════════════════╝

##@ 🛡️ Quality & Security

lint: ## Run all linters
	$(call HEADER,Running Linters)
	$(call STEP,[$(EMO_PY) Backend] Ruff check...)
	@$(DC_RUN) backend ruff check . || true
	$(call STEP,[$(EMO_PY) Backend] Mypy type check...)
	@$(DC_RUN) backend mypy . || true
	$(call STEP,[$(EMO_RUST) Rust] Clippy...)
	@$(DC_RUN) rust_engine cargo clippy -- -D warnings 2>/dev/null || true
	$(call STEP,[$(EMO_GO) Go] Vet...)
	@$(DC_RUN) go_engine go vet ./... 2>/dev/null || true
	$(call SUCCESS,Linting complete!)

fix: ## Auto-fix code style
	$(call HEADER,Auto-fixing Code Style)
	$(call STEP,[$(EMO_PY) Backend] Ruff format...)
	@$(DC_RUN) backend ruff format .
	$(call STEP,[$(EMO_PY) Backend] Ruff fix...)
	@$(DC_RUN) backend ruff check --fix . || true
	$(call STEP,[$(EMO_RUST) Rust] Cargo fmt...)
	@$(DC_RUN) rust_engine cargo fmt 2>/dev/null || true
	$(call STEP,[$(EMO_GO) Go] gofmt...)
	@$(DC_RUN) go_engine gofmt -w . 2>/dev/null || true
	$(call SUCCESS,Code formatted!)

test: ## Run tests
	$(call HEADER,Running Tests)
	$(call STEP,[$(EMO_PY) Backend] Pytest...)
	@$(DC_RUN) backend pytest -v
	$(call STEP,[$(EMO_NODE) Frontend] Unit Tests...)
	@$(DC_RUN) frontend pnpm test
	$(call STEP,[$(EMO_RUST) Rust] Cargo test...)
	@$(DC_RUN) rust_engine cargo test
	$(call STEP,[$(EMO_GO) Go] Go test...)
	@$(DC_RUN) go_engine go test -v ./...
	$(call SUCCESS,Tests complete!)

audit: ## Security audit
	$(call HEADER,Security Audit)
	$(call STEP,[$(EMO_PY) Backend] Bandit SAST...)
	@$(DC_RUN) backend bandit -r app -c pyproject.toml || true
	$(call STEP,[$(EMO_NODE) Frontend] PNPM audit...)
	@$(DC_RUN) frontend pnpm audit 2>/dev/null || true
	$(call SUCCESS,Audit complete!)

# ╔══════════════════════════════════════════════════════════════════════════════╗
# ║  SHELLS & CLI ACCESS                                                          ║
# ╚══════════════════════════════════════════════════════════════════════════════╝

##@ 🖥️ Shells

shell: backend-shell ## Default shell (backend)

backend-shell: ## Backend shell
	@$(DC_EXEC) backend /bin/bash

frontend-shell: ## Frontend shell
	@$(DC_EXEC) frontend /bin/sh

rust-shell: ## Rust engine shell
	@$(DC_EXEC) rust_engine /bin/bash 2>/dev/null || $(DC_EXEC) rust_engine /bin/sh

go-shell: ## Go engine shell
	@$(DC_EXEC) go_engine /bin/bash 2>/dev/null || $(DC_EXEC) go_engine /bin/sh

worker-shell: ## TaskIQ worker shell
	@$(DC_EXEC) taskiq_worker /bin/bash

scheduler-shell: ## TaskIQ scheduler shell
	@$(DC_EXEC) taskiq_scheduler /bin/bash

radius-shell: ## FreeRADIUS shell
	@$(DC_EXEC) radius /bin/sh

db-shell: ## PostgreSQL shell
	@$(DC_EXEC) db psql -U postgres -d db_cniap

redis-cli: ## Redis CLI
	@$(DC_EXEC) redis redis-cli

rabbit-shell: ## RabbitMQ shell
	@$(DC_EXEC) rabbitmq /bin/sh

# ╔══════════════════════════════════════════════════════════════════════════════╗
# ║  LOGS                                                                         ║
# ╚══════════════════════════════════════════════════════════════════════════════╝

##@ 📜 Logs

logs-backend: ## Backend logs
	@$(DC) logs -f backend

logs-worker: ## Worker logs
	@$(DC) logs -f taskiq_worker

logs-scheduler: ## Scheduler logs
	@$(DC) logs -f taskiq_scheduler

logs-db: ## Database logs
	@$(DC) logs -f db

logs-redis: ## Redis logs
	@$(DC) logs -f redis

logs-rabbit: ## RabbitMQ logs
	@$(DC) logs -f rabbitmq

logs-radius: ## FreeRADIUS logs
	@$(DC) logs -f radius

logs-rust: ## Rust engine logs
	@$(DC) logs -f rust_engine

logs-go: ## Go engine logs
	@$(DC) logs -f go_engine

logs-frontend: ## Frontend logs
	@$(DC) logs -f frontend

# ╔══════════════════════════════════════════════════════════════════════════════╗
# ║  CLEANUP & MAINTENANCE                                                        ║
# ╚══════════════════════════════════════════════════════════════════════════════╝

##@ 🧹 Cleanup

cleanup: ## Standard cleanup (recommended)
	$(call HEADER,Running Cleanup)
	$(call STEP,Removing stopped containers...)
	@docker container prune -f
	$(call STEP,Removing dangling images...)
	@docker image prune -f
	$(call STEP,Removing unused networks...)
	@docker network prune -f
	$(call SUCCESS,Cleanup complete!)

cleanup-deep: ## Deep cleanup (includes build cache)
	$(call HEADER,Deep Cleanup)
	$(call WARN,Removing ALL unused resources...)
	@docker system prune -af
	$(call SUCCESS,Deep cleanup complete!)

docker-health: ## Check Docker health
	$(call HEADER,Docker Health Check)
	$(call STEP,Running containers:)
	@docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Size}}"
	@printf "\n"
	$(call STEP,Disk usage:)
	@docker system df

clean-data: ## DANGER: Remove all data (volumes)
	$(call HEADER,DANGER: Removing All Data)
	$(call WARN,This will DELETE ALL VOLUMES!)
	@read -p "Type 'DELETE' to confirm: " confirm && [ "$$confirm" = "DELETE" ] && \
		$(DC) down -v --remove-orphans && \
		printf "$(GREEN)$(SYM_OK)$(RESET) All data removed!\n" || \
		printf "$(YELLOW)$(SYM_WARN)$(RESET) Cancelled.\n"

clean: ## Clean build artifacts (Safe)
	$(call MINI_HEADER, "Cleaning Build Artifacts")
	@find . -type d -name "__pycache__" -exec rm -rf {} +
	@find . -type f -name "*.pyc" -delete

clean-zombies: ## 🧟 Kill and remove all zombie/dead containers
	$(call HEADER,Killing Zombie Containers)
	@echo "Removing containers with status=exited..."
	@docker ps -a --filter "status=exited" -q | xargs -r docker rm -v
	@echo "Removing containers with status=dead..."
	@docker ps -a --filter "status=dead" -q | xargs -r docker rm -v
	@echo "Force removing any 'cniap-v2-*' containers..."
	@docker ps -a --filter "name=cniap-v2-*" -q | xargs -r docker rm -f
	$(call SUCCESS,Zombies purged!)
	@find . -type f -name "*.pyo" -delete
	@find . -type f -name ".coverage" -delete
	@find . -type d -name ".pytest_cache" -exec rm -rf {} +
	@find . -type d -name ".mypy_cache" -exec rm -rf {} +
	@find . -type d -name ".ruff_cache" -exec rm -rf {} +
	@echo "$(SYM_OK) Clean complete."

clean-rebuild: ## Deep clean & rebuild (KEEPS DATA)
	$(call HEADER,Clean Rebuild Strategy)
	$(call WARN,Stopping containers...)
	@$(DC) down --remove-orphans
	$(call STEP,Removing app containers to force recreate...)
	@docker ps -a --filter "label=com.docker.compose.project=$(PROJECT_NAME)" -q | xargs -r docker rm -f
	$(call STEP,Building fresh images (no cache)...)
	@$(DC) build --no-cache
	$(call SUCCESS,Ready! Run 'make dev' to start.)

fix-permissions: ## Fix ownership of volume data
	$(call HEADER,Fixing Volume Permissions)
	$(call STEP,Setting ownership to current user...)
	@sudo chown -R $$(id -u):$$(id -g) backend/frontend/ go_engine/ rust_engine/ deployment/
	$(call SUCCESS,Permissions detailed!)

nuke: ## NUCLEAR: Remove everything (containers, images, volumes, networks)
	$(call HEADER,NUCLEAR OPTION)
	$(call ERROR,This will remove EVERYTHING related to this project!)
	@read -p "Type 'NUKE' to confirm: " confirm && [ "$$confirm" = "NUKE" ] && \
		$(DC) down -v --rmi all --remove-orphans && \
		docker system prune -af && \
		printf "$(GREEN)✓$(RESET) Nuclear cleanup complete!\n" || \
		printf "$(YELLOW)⚡$(RESET) Cancelled.\n"

# ╔══════════════════════════════════════════════════════════════════════════════╗
# ║  MONITORING (Optional Profile)                                                ║
# ╚══════════════════════════════════════════════════════════════════════════════╝

##@ 📊 Monitoring (Optional)

monitoring-up: ## Start Zabbix monitoring stack
	$(call HEADER,Starting Monitoring Stack)
	@$(DC) --profile monitoring up -d
	$(call SUCCESS,Zabbix available at http://localhost:8081)

monitoring-down: ## Stop Zabbix monitoring stack
	$(call HEADER,Stopping Monitoring Stack)
	@$(DC) --profile monitoring down
	$(call SUCCESS,Monitoring stopped!)

tools-up: ## Start dev tools (pgAdmin)
	$(call HEADER,Starting Dev Tools)
	@$(DC) --profile tools up -d
	$(call SUCCESS,pgAdmin available at http://localhost:5050)

tools-down: ## Stop dev tools
	$(call HEADER,Stopping Dev Tools)
	@$(DC) --profile tools down
	$(call SUCCESS,Tools stopped!)

# ┌──────────────────────────────────────────────────────────────────────────────┐
# │ HELP                                                                         │
# └──────────────────────────────────────────────────────────────────────────────┘

.PHONY: help
help: ## Show this help message
	@python3 scripts/make_help.py $(MAKEFILE_LIST)
