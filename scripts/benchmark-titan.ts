import { and, count, desc, eq, ilike, isNull, like, or, sql } from 'drizzle-orm';
import { closeDbPool, db, isSqlConfigured, pool } from '../src/db/index.ts';
import {
  automationConnections,
  automationExecutions,
  automationJobQueue,
  automationNodes,
  automationWorkflows,
  leads,
} from '../src/db/schema.ts';
import { processAutomationBatch } from '../src/server/automationEngine.ts';

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

function stats(samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b);
  const avg = sorted.length ? sorted.reduce((a, b) => a + b, 0) / sorted.length : 0;
  return {
    runs: sorted.length,
    minMs: Number((sorted[0] ?? 0).toFixed(2)),
    p50Ms: percentile(sorted, 50),
    p95Ms: percentile(sorted, 95),
    maxMs: Number((sorted[sorted.length - 1] ?? 0).toFixed(2)),
    avgMs: Number(avg.toFixed(2)),
  };
}

async function run() {
  if (!isSqlConfigured()) {
    console.error('PostgreSQL env vars (SQL_HOST, SQL_USER, SQL_PASSWORD, SQL_DB_NAME) are required.');
    process.exit(1);
  }

  const tag = `BENCH_${Date.now()}`;
  const RECORD_COUNT = 10_000;
  const WORKFLOW_CONCURRENT_JOBS = 100;
  const BATCH_SIZE = 500;
  const statusPool = ['new', 'contacted', 'qualified', 'proposal_sent', 'won', 'lost'];
  const sourcePool = ['portfolio', 'referral', 'linkedin', 'outbound', 'inbound'];
  const tempPool = ['hot', 'warm', 'cold'];

  let wfId: string | null = null;
  const wfSlug = `titan-bench-wf-${Date.now()}`;

  try {
    console.log(`\n=== PROJECT TITAN OS — SCALE BENCHMARK (${tag}) ===`);
    console.log(`Target: ${RECORD_COUNT.toLocaleString()} CRM records + ${WORKFLOW_CONCURRENT_JOBS} concurrent workflow executions`);

    // 1. Seed 10,000 real CRM leads in batches
    const seedStart = performance.now();
    for (let offset = 0; offset < RECORD_COUNT; offset += BATCH_SIZE) {
      const batch = Array.from({ length: Math.min(BATCH_SIZE, RECORD_COUNT - offset) }, (_, j) => {
        const i = offset + j;
        return {
          leadCode: `${tag}-${String(i).padStart(5, '0')}`,
          fullName: `Benchmark Lead ${i} ${i % 17 === 0 ? 'VectoraEnterprise' : 'Acme'}`,
          email: `lead.${i}.${tag.toLowerCase()}@example.test`,
          phone: `+9198000${String(i).padStart(5, '0')}`,
          companyName: `Company ${(i % 250) + 1} Pvt Ltd`,
          requiredService: i % 3 === 0 ? 'AI Automation' : i % 3 === 1 ? 'CRM Platform' : 'Full-Stack Web',
          budgetRange: i % 4 === 0 ? 'INR 5,00,000+' : 'INR 1,50,000',
          status: statusPool[i % statusPool.length],
          source: sourcePool[i % sourcePool.length],
          priority: i % 5 === 0 ? 'high' : 'medium',
          aiQualification: {
            summary: `Auto-seeded benchmark record #${i}`,
            impactScore: (i * 7) % 100,
            temperature: tempPool[i % tempPool.length] as 'hot' | 'warm' | 'cold',
            scoringSource: 'rule_based' as const,
            ready: true,
          },
          notes: `benchmark_tag:${tag}`,
          tags: [tag, 'benchmark'],
        };
      });
      await db.insert(leads).values(batch);
    }
    const seedMs = performance.now() - seedStart;

    const [{ value: seededTotal }] = await db
      .select({ value: count() })
      .from(leads)
      .where(like(leads.leadCode, `${tag}-%`));

    // Update planner statistics so benchmark reflects realistic production query plans
    await pool.query('ANALYZE leads');

    console.log(`Seeded ${seededTotal} leads in ${(seedMs / 1000).toFixed(2)}s (${Math.round(seededTotal / (seedMs / 1000))} rows/s)`);

    // 2. Measure paginated listing (limit 50 across 10k rows)
    const pageSamples: number[] = [];
    for (let r = 0; r < 25; r++) {
      const pageOffset = (r % 5) * 50;
      const t0 = performance.now();
      const rows = await db
        .select({ id: leads.id, leadCode: leads.leadCode, fullName: leads.fullName, status: leads.status, priority: leads.priority })
        .from(leads)
        .where(isNull(leads.deletedAt))
        .orderBy(desc(leads.createdAt))
        .limit(50)
        .offset(pageOffset);
      pageSamples.push(performance.now() - t0);
      if (rows.length !== 50) throw new Error(`Expected 50 rows on page, got ${rows.length}`);
    }

    // 3. Measure pg_trgm / ILIKE global search across 10k leads
    const searchSamples: number[] = [];
    let lastSearchHits = 0;
    for (let r = 0; r < 25; r++) {
      const term = r % 2 === 0 ? '%VectoraEnterprise%' : '%Company 42%';
      const t0 = performance.now();
      const [hits, totalRow] = await Promise.all([
        db
          .select({ id: leads.id, fullName: leads.fullName, email: leads.email, companyName: leads.companyName })
          .from(leads)
          .where(and(isNull(leads.deletedAt), or(ilike(leads.fullName, term), ilike(leads.email, term), ilike(leads.companyName, term))))
          .limit(20),
        db
          .select({ value: count() })
          .from(leads)
          .where(and(isNull(leads.deletedAt), or(ilike(leads.fullName, term), ilike(leads.email, term), ilike(leads.companyName, term)))),
      ]);
      searchSamples.push(performance.now() - t0);
      lastSearchHits = hits.length + Number(totalRow[0]?.value || 0);
    }
    if (lastSearchHits === 0) throw new Error('Expected non-zero search hits');

    // 4. Measure SQL dashboard aggregations across 10k leads
    const aggSamples: number[] = [];
    for (let r = 0; r < 25; r++) {
      const t0 = performance.now();
      const [byStatus, byPriority, totals] = await Promise.all([
        db.select({ status: leads.status, count: sql<number>`count(*)::int` }).from(leads).where(isNull(leads.deletedAt)).groupBy(leads.status),
        db.select({ priority: leads.priority, count: sql<number>`count(*)::int` }).from(leads).where(isNull(leads.deletedAt)).groupBy(leads.priority),
        db.select({ total: count(), avgScore: sql<number>`round(avg(coalesce((${leads.aiQualification}->>'impactScore')::numeric, 0)), 1)::float` }).from(leads).where(isNull(leads.deletedAt)),
      ]);
      aggSamples.push(performance.now() - t0);
      if (byStatus.length === 0 || byPriority.length === 0 || Number(totals[0]?.total) < RECORD_COUNT) {
        throw new Error('Unexpected aggregation result');
      }
    }

    // 5. Enqueue & execute 100 concurrent workflow executions via FOR UPDATE SKIP LOCKED
    const [wf] = await db
      .insert(automationWorkflows)
      .values({
        slug: wfSlug,
        name: 'Titan Scale Benchmark Workflow',
        category: 'lead_generation',
        status: 'active',
        isTemplate: false,
        triggerEvent: `${wfSlug}.run`,
        version: 1,
      })
      .returning();
    wfId = wf.id;

    await db.insert(automationNodes).values([
      { workflowId: wf.id, nodeKey: 'start', nodeType: 'event_trigger', category: 'triggers', label: 'Start', positionX: 0, positionY: 0, config: {} },
      { workflowId: wf.id, nodeKey: 'check', nodeType: 'if_condition', category: 'control', label: 'High?', positionX: 200, positionY: 0, config: { field: 'score', operator: 'gte', value: '50' } },
      { workflowId: wf.id, nodeKey: 'calc_hi', nodeType: 'js_code', category: 'data', label: 'Score Calc', positionX: 400, positionY: -60, config: { code: 'return { tier: "priority", weighted: Number(input.score || 0) * 1.5 };', timeoutMs: 1000 } },
      { workflowId: wf.id, nodeKey: 'calc_lo', nodeType: 'js_code', category: 'data', label: 'Nurture Calc', positionX: 400, positionY: 60, config: { code: 'return { tier: "nurture", weighted: Number(input.score || 0) };', timeoutMs: 1000 } },
    ]);
    await db.insert(automationConnections).values([
      { workflowId: wf.id, sourceNodeKey: 'start', targetNodeKey: 'check', sourceHandle: 'default', targetHandle: 'default' },
      { workflowId: wf.id, sourceNodeKey: 'check', targetNodeKey: 'calc_hi', sourceHandle: 'true', targetHandle: 'default', label: 'true' },
      { workflowId: wf.id, sourceNodeKey: 'check', targetNodeKey: 'calc_lo', sourceHandle: 'false', targetHandle: 'default', label: 'false' },
    ]);

    const jobStart = performance.now();
    await db.insert(automationJobQueue).values(
      Array.from({ length: WORKFLOW_CONCURRENT_JOBS }, (_, i) => ({
        jobType: 'run_workflow',
        workflowId: wf.id,
        idempotencyKey: `${wfSlug}-job-${i}`,
        payload: { score: i % 100, index: i },
        status: 'pending',
      }))
    );

    const drainStart = performance.now();
    const collectedResults: Array<{ processed: boolean; jobId: string; status: string; executionId?: string }> = [];
    // Drain 100 jobs across 4 waves of 25 concurrent SKIP LOCKED workers
    for (let wave = 0; wave < 6; wave++) {
      const batch = await processAutomationBatch(25);
      if (batch.length === 0) break;
      collectedResults.push(...batch);
    }
    const drainMs = performance.now() - drainStart;
    const totalWfMs = performance.now() - jobStart;

    const wfExecs = await db
      .select({ id: automationExecutions.id, status: automationExecutions.status, durationMs: automationExecutions.durationMs })
      .from(automationExecutions)
      .where(eq(automationExecutions.workflowId, wf.id));

    const uniqueJobIds = new Set(collectedResults.map((r) => r.jobId));
    const succeededCount = wfExecs.filter((e) => e.status === 'success').length;
    const execDurations = wfExecs.map((e) => Number(e.durationMs || 0));

    const report = {
      tag,
      postgresVersion: (await pool.query<{ version: string }>('SELECT version()')).rows[0]?.version,
      crmScale: {
        seededRecords: Number(seededTotal),
        seedDurationMs: Math.round(seedMs),
        seedRowsPerSec: Math.round(seededTotal / (seedMs / 1000)),
        paginatedList50: stats(pageSamples),
        globalSearchIlkeCount: stats(searchSamples),
        dashboardSqlAggregations: stats(aggSamples),
      },
      workflowConcurrency: {
        jobsEnqueued: WORKFLOW_CONCURRENT_JOBS,
        jobsProcessed: collectedResults.length,
        uniqueJobsClaimed: uniqueJobIds.size,
        duplicateClaims: collectedResults.length - uniqueJobIds.size,
        executionsSucceeded: succeededCount,
        executionsFailed: wfExecs.length - succeededCount,
        drainWallClockMs: Math.round(drainMs),
        totalEnqueuePlusDrainMs: Math.round(totalWfMs),
        throughputJobsPerSec: Number((succeededCount / (drainMs / 1000)).toFixed(2)),
        executionDurationMs: stats(execDurations),
      },
    };

    console.log('\n=== BENCHMARK RESULTS (REAL MEASURED) ===');
    console.log(JSON.stringify(report, null, 2));

    if (uniqueJobIds.size !== WORKFLOW_CONCURRENT_JOBS || succeededCount !== WORKFLOW_CONCURRENT_JOBS) {
      throw new Error(`Expected ${WORKFLOW_CONCURRENT_JOBS} unique completed executions, got unique=${uniqueJobIds.size}, succeeded=${succeededCount}`);
    }
  } finally {
    console.log('\nCleaning up benchmark records...');
    if (wfId) {
      await db.delete(automationExecutions).where(eq(automationExecutions.workflowId, wfId));
      await db.delete(automationJobQueue).where(like(automationJobQueue.idempotencyKey, `${wfSlug}%`));
      await db.delete(automationWorkflows).where(eq(automationWorkflows.id, wfId));
    }
    await db.delete(leads).where(like(leads.leadCode, `${tag}-%`));
    await pool.query('ANALYZE leads');
    await closeDbPool();
    console.log('Cleanup complete.');
  }
}

run().catch((err) => {
  console.error('Benchmark failed:', err);
  process.exit(1);
});
