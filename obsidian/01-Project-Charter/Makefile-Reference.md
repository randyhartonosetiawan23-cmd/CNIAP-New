# Makefile Reference

## Deskripsi

Task runner untuk development CNIAP Enterprise menggunakan Docker Compose.

## Struktur Makefile

### Konfigurasi Utama

```makefile
COMPOSE_FILE := infrastructure/docker-compose.dev.yml
ENV_FILE     := infrastructure/environments/backend.dev.env
PROJECT_NAME := campus-nms

# Clean output mode (plain = linear, no repeated lines)
export DOCKER_BUILDKIT := 1
export COMPOSE_DOCKER_CLI_BUILD := 1

DC := BUILDKIT_PROGRESS=plain docker compose --progress=plain ...
```

> **Note**: `--progress=plain` membuat output linear (tidak berulang-ulang seperti default)

### Perintah Utama

| Command           | Fungsi                                      |
| ----------------- | ------------------------------------------- |
| `make dev`        | Start services + follow logs                |
| `make up`         | Start services (background)                 |
| `make down`       | Stop all services (with `--remove-orphans`) |
| `make down-force` | Force stop + remove zombie containers       |
| `make restart`    | Restart all services                        |

### Build & Setup

| Command               | Fungsi                                     |
| --------------------- | ------------------------------------------ |
| `make setup`          | First-time setup (certs → build → migrate) |
| `make build`          | Build all images                           |
| `make build-backend`  | Build backend only                         |
| `make build-frontend` | Build frontend only                        |
| `make build-rust`     | Build rust engine only                     |
| `make rebuild`        | Rebuild all (no cache)                     |

### Database

| Command                        | Fungsi                 |
| ------------------------------ | ---------------------- |
| `make migrate`                 | Run migrations         |
| `make migrate-new m="message"` | Create new migration   |
| `make migrate-down`            | Rollback one migration |

### Cleanup

| Command             | Fungsi                                          |
| ------------------- | ----------------------------------------------- |
| `make cleanup`      | Standard cleanup (containers, images, networks) |
| `make cleanup-deep` | Deep cleanup (includes build cache)             |
| `make clean`        | ⚠️ DANGER: Remove all data (volumes)            |

## Catatan Penting

- `--progress=plain` digunakan untuk output linear (tidak berulang-ulang)
- `--remove-orphans` digunakan pada `make down` untuk menghapus container orphan
- Gunakan `make down-force` jika container stuck
- `make clean` memerlukan konfirmasi "DELETE" untuk berjalan
