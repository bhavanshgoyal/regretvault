# RegretVault // Escrow Engine

**A high-concurrency flash-sale escrow engine with a 60-second buyer's remorse window, Redis idempotency deduplication, PostgreSQL pessimistic row locking, and a Neo-Brutalist UI.**

**Live Demo:** https://regretvault.vercel.app/

---

## Why RegretVault Exists

Limited-stock drops fail in production for three predictable reasons:

1. **Overselling under contention:** Two buyers read `stock_count = 1` at the same millisecond and both succeed.
2. **Double charges on flaky networks:** A client times out, retries checkout, and purchases two units instead of one.
3. **Cancel-vs-finalizer race conditions:** A user hits "Cancel" at `59.99s` at the exact moment a background job finalizes expired holds at `60.00s`, causing both a refund and a finalized charge.

RegretVault solves all three end-to-end and surfaces live database lock latency, outcome counts, and Redis cache savings in real time.

---

## Core Engineering Guarantees

- **Pessimistic Row Mutex (`SELECT ... FOR UPDATE`):** `EscrowService.lockItem` opens a transaction only on cache misses and locks the item row via `@Lock(LockModeType.PESSIMISTIC_WRITE)` before decrementing stock and creating an `ESCROW_LOCKED` order (`expiresAt = now + 60s`).
- **Two-Layer Idempotency (`Redis` + `PostgreSQL UNIQUE`):** Every hold action mints a browser-native `crypto.randomUUID()` `Idempotency-Key`. The backend checks Redis (`idempotency:escrow:<key>`) *before* acquiring a JDBC connection—returning `200 OK` (`X-Idempotency-Cache: HIT`) and incrementing `telemetry:idempotency_hits`—backed by PostgreSQL's `UNIQUE` index on `escrow_orders.idempotency_key` if two identical requests race concurrently.
- **Deadlock-Free `59.99s` Race Resolution (`FOR UPDATE SKIP LOCKED`):** `cancelEscrow` locks the `escrow_orders` row `FOR UPDATE`, validates `status == ESCROW_LOCKED && now < expiresAt`, and atomically restores `stockCount + 1` (`ROLLED_BACK`), returning `409 Conflict` if already finalized. Every 1,000 ms, `FinalizerWorker` sweeps expired holds with native `FOR UPDATE SKIP LOCKED`, skipping actively locked rows cleanly.
- **Server-Synced Regret Flow & Dual Endings:**
  - **Path A (Rollback):** Canceling within 60s triggers a Canvas + GSAP square-pixel disintegration on server confirmation and restores carousel stock (`+1`).
  - **Path B (Finalized):** At `00:00.00`, the UI polls `GET /api/orders/{id}` until PostgreSQL confirms `FINALIZED`, then runs a ledger transfer animation into a sliding thermal receipt.
- **Live Telemetry & Observability:** Structured `event=...` SLF4J transition logs, Micrometer `/actuator/metrics` (`regretvault.escrow.*`, `regretvault.idempotency.hits`), and a 2-second polled Telemetry Drawer powered by Apache ECharts.

---

## Architecture

```mermaid
flowchart TD
    UI["React 19 + Vite SPA (Vercel / localhost:5173)"] -->|"1. Hold 1.5s: POST /api/orders/escrow + Idempotency-Key UUID"| API["Spring Boot 3.5 API (Render / localhost:8080)"]
    UI -->|"4a. Abort: POST /api/orders/id/cancel"| API
    UI -->|"4b. Expiry Poll: GET /api/orders/id"| API
    UI -->|"5. Drawer 2s Poll: GET /api/telemetry"| API

    API -->|"2. Check/Cache idempotency:escrow:key + INCR hits"| REDIS["Redis 7"]
    API -->|"3. SELECT ... FOR UPDATE (Item & Order)"| PG["PostgreSQL 16"]
    WORKER["FinalizerWorker (1s @Scheduled)"] -->|"4c. FOR UPDATE SKIP LOCKED -> FINALIZED"| PG
    API -->|"Count statuses & lock latency"| PG
```

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Backend** | Java 21, Spring Boot 3.5.16, Spring Web, Spring Data JPA, Spring Data Redis, Spring Boot Actuator, Micrometer, SLF4J |
| **Data** | PostgreSQL 16 (`INTEGER` minor-unit `price_cents`, `PESSIMISTIC_WRITE`, `FOR UPDATE SKIP LOCKED`), Redis 7 |
| **Testing** | JUnit 5, Mockito (pure unit tests), `@WebMvcTest` + `MockMvc` (MVC slice tests) |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS v4 (Neo-Brutalist theme), GSAP, Lenis, Motion, Apache ECharts |
| **Infra & CI** | Docker Compose, multi-stage `Dockerfile`, GitHub Actions (`mvn -B test` + `npm ci && npm run build`), Render, Vercel |

---

## API Endpoints

| Method | Endpoint | Purpose | Key Responses |
| --- | --- | --- | --- |
| `GET` | `/api/items` | List seeded limited-stock drops ordered by `id` | `200 OK` |
| `POST` | `/api/orders/escrow` | Lock item for 60s (`Idempotency-Key` header required) | `201 Created` (`MISS`), `200 OK` (`HIT`), `409 Conflict` (out of stock), `400 Bad Request` |
| `POST` | `/api/orders/{id}/cancel` | Roll back an active hold and restore `stockCount + 1` | `200 OK` (`ROLLED_BACK`), `409 Conflict` (already finalized/rolled back/expired) |
| `GET` | `/api/orders/{id}` | Fetch authoritative order state from PostgreSQL | `200 OK`, `404 Not Found` |
| `GET` | `/api/telemetry` | Live `locked`, `finalized`, `rolledBack`, `idempotencyHits`, and lock latency samples (ms) | `200 OK` |
| `GET` | `/actuator/health` | Spring Boot health probe (PostgreSQL + Redis) | `200 OK` |
| `GET` | `/actuator/metrics` | Micrometer meters including `regretvault.escrow.*` | `200 OK` |

---

## Local Development

### Prerequisites
- Java 21 (Temurin / OpenJDK)
- Maven 3.9+
- Docker & Docker Compose
- Node.js 24+ (or 22+) & npm

### 1. Start PostgreSQL 16 and Redis 7
```bash
docker compose up -d
```

### 2. Run the Spring Boot Backend (`http://localhost:8080`)
```bash
cd backend
mvn spring-boot:run
```
On first boot with an empty `items` table, `DataSeeder` seeds 8 limited-stock items (`stockCount` 1–5).

### 3. Run the Vite Frontend (`http://localhost:5173`)
```bash
cd frontend
npm install
npm run dev
```
Optionally set `VITE_API_BASE_URL` (defaults to `http://localhost:8080`).

### 4. Run Tests & Production Build
```bash
# Backend unit & @WebMvcTest suite (20 tests, no DB required)
cd backend
mvn clean test

# Frontend TypeScript check & Vite bundle
cd ../frontend
npm run build
```

---

## Deployment

- **Backend (Render via [`render.yaml`](render.yaml) & [`backend/Dockerfile`](backend/Dockerfile)):**
  - Multi-stage Maven + `eclipse-temurin:21-jre-alpine` Docker build listening on `${PORT:8080}` with healthcheck at `/actuator/health`.
  - Required env vars: `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`, `SPRING_DATA_REDIS_URL`, and `CORS_ALLOWED_ORIGINS` (e.g. `https://regretvault.vercel.app`).
- **Frontend (Vercel):**
  - Root directory `frontend`, build command `npm run build`, output directory `dist`, and `VITE_API_BASE_URL` pointing to the deployed Render API URL.

---

## Engineering Notes

See [`docs/CORE_INSIGHTS.md`](docs/CORE_INSIGHTS.md) for a module-by-module engineering breakdown covering integer-cent currency storage, `SELECT ... FOR UPDATE` and `FOR UPDATE SKIP LOCKED`, unit vs. `@WebMvcTest` slice testing, CORS preflight mechanics, Lenis + GSAP ticker synchronization, server-synced countdowns, and 2-second telemetry polling vs. WebSockets.
