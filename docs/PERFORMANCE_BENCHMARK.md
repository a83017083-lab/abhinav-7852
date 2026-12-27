# Project Titan OS — Performance Benchmark Report

**Measured Date:** 2026-12-27  
**Environment:** Controlled local container environment  
**Database Engine:** `PostgreSQL 16.16 on x86_64-pc-linux-musl, compiled by gcc (Alpine 15.2.0) 15.2.0, 64-bit` (Docker container `titan-pg`)  
**Benchmark Script:** [`scripts/benchmark-titan.ts`](../scripts/benchmark-titan.ts)  
**Cleanup:** All 10,000 benchmark CRM records (`BENCH_1798395391416-*`), 100 workflow executions, and queue rows were deleted immediately after measurement (`ANALYZE leads` re-run).

> Every figure below was **actually measured** in a real run of `npx tsx scripts/benchmark-titan.ts`. No extrapolated or fabricated numbers are included.

## 1. 10,000 Real CRM Records — PostgreSQL 16 Query Performance

- **Records Seeded:** `10,000` real rows into `leads` (batches of 500, realistic fields + `ai_qualification` JSONB + `ANALYZE leads`)
- **Seed Duration:** `1,606 ms` (`6,228 rows/sec`)

| Workload (25 iterations each over 10k rows) | Min (ms) | p50 (ms) | p95 (ms) | Max (ms) | Avg (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Paginated list (`LIMIT 50 OFFSET 0..200`, `ORDER BY created_at DESC`) | 0.91 | **1.30** | **2.58** | 3.94 | 1.44 |
| Global `ILIKE` search + exact `COUNT(*)` (`name`/`email`/`company`) | 13.96 | **17.13** | **23.02** | 30.85 | 17.20 |
| Dashboard SQL aggregations (3 parallel queries: status, priority, avg score) | 3.52 | **5.47** | **9.61** | 24.11 | 6.51 |

## 2. 100 Concurrent Workflow Executions (`FOR UPDATE SKIP LOCKED`)

Workflow graph: `event_trigger` -> `if_condition (score >= 50)` -> true/false `js_code` worker-thread sandbox branch (including full DB audit trail in `automation_executions` and `automation_execution_steps`).  
Execution pattern: 100 jobs enqueued with unique idempotency keys, drained in waves of **25 concurrent `processAutomationBatch(25)` workers**.

| Metric | Measured Result |
| --- | ---: |
| Jobs enqueued | `100` |
| Jobs processed | `100` |
| Unique jobs claimed (`SKIP LOCKED`) | `100` |
| Duplicate claims | **`0`** |
| Executions succeeded | **`100`** |
| Executions failed | **`0`** |
| Drain wall-clock duration | **`2,092 ms`** |
| Enqueue + drain total wall-clock | `2,104 ms` |
| Measured throughput | **`47.80 jobs/sec`** |
| Individual execution duration (min / p50 / p95 / max / avg) | `185` / **`382`** / **`498`** / `522` / `370.55 ms` |

## Observations & Scaling Headroom
- **Zero lock contention / zero duplicate execution:** PostgreSQL `FOR UPDATE SKIP LOCKED` + unique `idempotency_key` guaranteed exactly-once claim semantics across 25 concurrent workers.
- **Search latency:** Sub-25ms p95 at 10,000 rows; for >100k rows, add explicit GIN `pg_trgm` indexes on `full_name`, `email`, and `company_name` (extension `pg_trgm` is already installed).
- **Per-execution sandbox latency:** ~370ms under 25-way concurrency is dominated by isolated sandbox startup + synchronous PostgreSQL step audit writes; throughput scales horizontally across multiple Node.js worker instances backed by the same PostgreSQL queue.
