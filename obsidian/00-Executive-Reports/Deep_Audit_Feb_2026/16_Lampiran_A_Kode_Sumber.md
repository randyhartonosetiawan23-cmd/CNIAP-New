---
title: "LAMPIRAN A: KODE SUMBER UTAMA (SOURCE CODE)"
tags: [skripsi, appendix, verified]
status: Done
created: 2026-08-01
updated: 2026-01-28
---

# LAMPIRAN A: KODE SUMBER UTAMA (SOURCE CODE)

## A.1 Backend Entry Point (Python FastAPI)
File: `backend/app/main.py`
Fungsi: Orkestrator utama logika bisnis dan API.

```python
"""
CNIAP Backend - The Symbolic Brain
----------------------------------
ARCHITECTURE ROLE: "THE SYMBOLIC BRAIN" & "ORCHESTRATOR"
"""

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi_limiter import FastAPILimiter
import structlog

# [PERFORMANCE] UVLoop Installation
try:
    import uvloop
    uvloop.install()
except ImportError:
    pass

# ... (Imports omitted for brevity)

from app.core._sentry import setup_sentry
from app.core.config import settings
from app.api.v1.router import api_router

# [LIFESPAN] Resource Management
@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Mengelola siklus hidup aplikasi (Startup & Shutdown).
    - Init Redis (rate limiting)
    - Init TaskIQ broker (RabbitMQ)
    """
    logger.info("startup.init", project=settings.PROJECT_NAME)
    
    # Init Redis Cache
    try:
        from app.core.cache import cache
        await cache.init_cache()
        if cache.redis:
            await FastAPILimiter.init(cache.redis)
    except Exception as e:
        logger.critical("startup.redis.failed", error=str(e))
        
    yield
    
    # Graceful Shutdown logic
    logger.info("shutdown.complete")

# [APP] Initialize FastAPI
app = FastAPI(
    title=settings.PROJECT_NAME,
    version="2.2.0",
    lifespan=lifespan,
    docs_url="/docs" if settings.ENVIRONMENT != "production" else None
)

# [ROUTER] Register V1 API
app.include_router(api_router, prefix=settings.API_V1_STR)
```

## A.2 Data Plane Engine (Rust)
File: `rust_engine/src/main.rs`
Fungsi: Pemrosesan data NetFlow berkecepatan tinggi.

```rust
//! # CNIAP Enterprise Rust Engine - High-Performance Data Plane
//! --------------------------------------------------------------------------
//! ARCHITECTURE ROLE: "THE SENSES" & "SUB-SYMBOLIC BRAIN"
//! It ingests massive streams of raw network telemetry (NetFlow, sFlow, IPFIX).

use actix_web::{App, HttpResponse, HttpServer, get, web};
use tokio::sync::mpsc;
use tracing::info;

const VERSION: &str = "0.2.0";

/// Health check endpoint for Docker/Kubernetes probes
#[get("/health")]
async fn health_check() -> impl Responder {
    HttpResponse::Ok().json(json!({
        "status": "healthy",
        "service": "rust_engine",
        "role": "data_plane_stream_processor"
    }))
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    // Initialize secure configuration
    let config = config::Config::init();
    env_logger::init();

    info!("╔════════════════════════════════════════════════════════════╗");
    info!("║  CNIAP Enterprise Rust Engine v{}                          ║", VERSION);
    info!("╚════════════════════════════════════════════════════════════╝");

    // [STARTUP GATE] Block until RabbitMQ is reachable
    utils::startup::wait_for_service("rabbitmq", 5672, "RabbitMQ");

    // [ZERO TRUST] Constant-time API Key Validation
    HttpServer::new(move || {
        App::new()
            .wrap_fn(move |req, srv| {
                // ... Security Logic Omitted ...
                let has_valid_key = security::constant_time_compare(key, header);
                if !has_valid_key {
                    return HttpResponse::Forbidden().body("Access Denied");
                }
                srv.call(req)
            })
            .service(health_check)
            .service(flow_query)
    })
    .bind(("0.0.0.0", 8090))?
    .run()
    .await
}
```


---

[⬅️ Sebelumnya](Daftar_Pustaka.md) &nbsp;&nbsp;&nbsp; [[00_Daftar_Isi_Laporan|🏠 Daftar Isi]] &nbsp;&nbsp;&nbsp; [Selanjutnya ➡️](Lampiran_B_Konfigurasi_Perangkat.md)
