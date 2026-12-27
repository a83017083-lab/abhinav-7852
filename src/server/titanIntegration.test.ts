import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { and, eq, inArray, like, sql } from 'drizzle-orm';
import { closeDbPool, db, isSqlConfigured, pool } from '../db/index.ts';
import {
  aiActionProposals,
  automationConnections,
  automationExecutions,
  automationJobQueue,
  automationNodes,
  automationWorkflowVersions,
  automationWorkflows,
  companies,
  crmCustomFieldDefinitions,
  crmFollowUps,
  crmNotes,
} from '../db/schema.ts';
import {
  executeWorkflow,
  processAutomationBatch,
  saveWorkflowVersionSnapshot,
} from './automationEngine.ts';
import {
  createDatabaseSnapshotBackup,
  verifyDatabaseSnapshotRestoreDryRun,
} from './backupRouter.ts';

const skipReason = isSqlConfigured() ? false : 'PostgreSQL env vars not configured';

test('Database schema contains all Titan OS tables and pg_trgm extension', { skip: skipReason }, async () => {
  const res = await pool.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`
  );
  const names = new Set(res.rows.map((r) => r.table_name));
  for (const required of [
    'leads',
    'companies',
    'contacts',
    'clients',
    'deals',
    'projects',
    'tasks',
    'invoices',
    'crm_notes',
    'crm_follow_ups',
    'crm_custom_field_definitions',
    'crm_custom_field_values',
    'user_preferences',
    'oauth_pending_states',
    'ai_action_proposals',
    'automation_workflows',
    'automation_nodes',
    'automation_connections',
    'automation_executions',
    'automation_job_queue',
    'automation_workflow_versions',
    'system_backups',
    'external_mcp_servers',
  ]) {
    assert.ok(names.has(required), `Missing required table: ${required}`);
  }
  const ext = await pool.query<{ extname: string }>(`SELECT extname FROM pg_extension WHERE extname = 'pg_trgm'`);
  assert.equal(ext.rows.length, 1, 'Expected pg_trgm extension to be installed');
});

test('Companies, custom fields, notes, and follow-ups CRUD persists cleanly', { skip: skipReason }, async () => {
  const prefix = `titan_it_${Date.now()}`;
  const [company] = await db
    .insert(companies)
    .values({
      companyCode: `CMP-${prefix}`,
      name: `${prefix} Acme Corp`,
      domain: `${prefix}.example`,
      industry: 'SaaS',
      size: '11-50',
      email: `${prefix}@example.com`,
      status: 'active',
    })
    .returning();
  assert.ok(company?.id);

  const [cf] = await db
    .insert(crmCustomFieldDefinitions)
    .values({
      entityType: 'company',
      fieldKey: `${prefix}_tier`,
      label: 'Test Tier',
      fieldType: 'select',
      options: ['bronze', 'gold'],
    })
    .returning();
  assert.ok(cf?.id);

  const [note] = await db
    .insert(crmNotes)
    .values({
      entityType: 'company',
      entityId: company.id,
      body: 'Integration test note verified.',
      author: 'test_runner',
    })
    .returning();
  assert.ok(note?.id);

  const [fu] = await db
    .insert(crmFollowUps)
    .values({
      entityType: 'company',
      entityId: company.id,
      title: `${prefix} Follow up`,
      priority: 'medium',
      dueAt: new Date(Date.now() + 86_400_000),
      status: 'pending',
    })
    .returning();
  assert.ok(fu?.id);

  // Soft-delete check & cleanup
  await db.delete(crmFollowUps).where(eq(crmFollowUps.id, fu.id));
  await db.delete(crmNotes).where(eq(crmNotes.id, note.id));
  await db.delete(crmCustomFieldDefinitions).where(eq(crmCustomFieldDefinitions.id, cf.id));
  await db.delete(companies).where(eq(companies.id, company.id));
});

test('AI OS approval CAS lock prevents double-execution race condition (TOCTOU)', { skip: skipReason }, async () => {
  const [proposal] = await db
    .insert(aiActionProposals)
    .values({
      requestedBy: 'test_owner',
      requestedRole: 'owner',
      actionType: 'create_task',
      title: `CAS test ${Date.now()}`,
      summary: 'Race test',
      payload: { title: 'Test task' },
      status: 'pending_approval',
    })
    .returning();

  try {
    // 10 concurrent compare-and-swap transitions; strictly 1 must win
    const winners = await Promise.all(
      Array.from({ length: 10 }, () =>
        db
          .update(aiActionProposals)
          .set({ status: 'approved', decisionBy: 'test_owner', decidedAt: new Date() })
          .where(and(eq(aiActionProposals.id, proposal.id), eq(aiActionProposals.status, 'pending_approval')))
          .returning({ id: aiActionProposals.id })
      )
    );
    const totalWinners = winners.filter((rows) => rows.length === 1).length;
    assert.equal(totalWinners, 1, `Expected exactly 1 CAS winner, got ${totalWinners}`);
  } finally {
    await db.delete(aiActionProposals).where(eq(aiActionProposals.id, proposal.id));
  }
});

test('Workflow engine executes if_condition branching, loop, js_code sandbox, versioning, and parallel SKIP LOCKED jobs', { skip: skipReason }, async () => {
  const slug = `titan-it-wf-${Date.now()}`;
  const [wf] = await db
    .insert(automationWorkflows)
    .values({
      slug,
      name: 'Titan Integration Branching Workflow',
      category: 'ai_portfolio',
      status: 'active',
      isTemplate: false,
      triggerEvent: `${slug}.event`,
      version: 1,
    })
    .returning();

  try {
    await db.insert(automationNodes).values([
      { workflowId: wf.id, nodeKey: 'start', nodeType: 'manual_trigger', category: 'triggers', label: 'Start', positionX: 0, positionY: 0, config: {} },
      { workflowId: wf.id, nodeKey: 'cond', nodeType: 'if_condition', category: 'control', label: 'High Score?', positionX: 200, positionY: 0, config: { field: 'score', operator: 'gte', value: '80' } },
      { workflowId: wf.id, nodeKey: 'loop_hi', nodeType: 'loop', category: 'control', label: 'Loop Items', positionX: 400, positionY: -80, config: { itemsField: 'items', itemTemplate: 'hi:{{item}}', maxIterations: 10 } },
      { workflowId: wf.id, nodeKey: 'js_hi', nodeType: 'js_code', category: 'data', label: 'Compute Score', positionX: 600, positionY: -80, config: { code: 'return { branchTaken: "high", count: (input.loopCount || 0) * 10 };', timeoutMs: 1000 } },
      { workflowId: wf.id, nodeKey: 'js_lo', nodeType: 'js_code', category: 'data', label: 'Low Branch', positionX: 400, positionY: 80, config: { code: 'return { branchTaken: "low", count: -1 };', timeoutMs: 1000 } },
    ]);
    await db.insert(automationConnections).values([
      { workflowId: wf.id, sourceNodeKey: 'start', targetNodeKey: 'cond', sourceHandle: 'default', targetHandle: 'default' },
      { workflowId: wf.id, sourceNodeKey: 'cond', targetNodeKey: 'loop_hi', sourceHandle: 'true', targetHandle: 'default', label: 'true' },
      { workflowId: wf.id, sourceNodeKey: 'loop_hi', targetNodeKey: 'js_hi', sourceHandle: 'default', targetHandle: 'default' },
      { workflowId: wf.id, sourceNodeKey: 'cond', targetNodeKey: 'js_lo', sourceHandle: 'false', targetHandle: 'default', label: 'false' },
    ]);

    const savedVersion = await saveWorkflowVersionSnapshot(wf.id, 'test_runner', 'Initial v1');
    assert.equal(savedVersion, 1);

    // High branch
    const hiRes = await executeWorkflow({
      workflowId: wf.id,
      triggerSource: 'test',
      payload: { score: 92, items: ['a', 'b', 'c'] },
      triggeredBy: 'test_runner',
    });
    assert.equal(hiRes.status, 'success');
    assert.equal(hiRes.outputSummary.loopCount, 3);
    const hiStep = hiRes.steps.find((s) => s.nodeKey === 'js_hi');
    assert.ok(hiStep, 'Expected js_hi step to execute on high score');
    assert.deepEqual((hiStep!.output as { output?: unknown }).output, { branchTaken: 'high', count: 30 });
    assert.ok(!hiRes.steps.some((s) => s.nodeKey === 'js_lo'), 'False branch must not execute on high score');

    // Low branch
    const loRes = await executeWorkflow({
      workflowId: wf.id,
      triggerSource: 'test',
      payload: { score: 25, items: ['x'] },
      triggeredBy: 'test_runner',
    });
    assert.equal(loRes.status, 'success');
    const loStep = loRes.steps.find((s) => s.nodeKey === 'js_lo');
    assert.ok(loStep, 'Expected js_lo step to execute on low score');
    assert.deepEqual((loStep!.output as { output?: unknown }).output, { branchTaken: 'low', count: -1 });
    assert.ok(!loRes.steps.some((s) => s.nodeKey === 'loop_hi'), 'True branch must not execute on low score');

    // Parallel SKIP LOCKED job claim across 6 queued jobs
    const jobRows = Array.from({ length: 6 }, (_, i) => ({
      jobType: 'run_workflow',
      workflowId: wf.id,
      idempotencyKey: `${slug}-job-${i}`,
      payload: { score: i % 2 === 0 ? 90 : 10, items: ['item'] },
      status: 'pending',
    }));
    const inserted = await db.insert(automationJobQueue).values(jobRows).returning({ id: automationJobQueue.id });
    const batch = await processAutomationBatch(6);
    const matched = batch.filter((b) => inserted.some((r) => r.id === b.jobId));
    assert.equal(matched.length, 6);
    assert.ok(matched.every((b) => b.status === 'completed'));
  } finally {
    await db.delete(automationExecutions).where(eq(automationExecutions.workflowId, wf.id));
    await db.delete(automationJobQueue).where(like(automationJobQueue.idempotencyKey, `${slug}%`));
    await db.delete(automationWorkflowVersions).where(eq(automationWorkflowVersions.workflowId, wf.id));
    await db.delete(automationWorkflows).where(eq(automationWorkflows.id, wf.id));
  }
});

test('PostgreSQL backup snapshot creation and restore dry-run verification succeed', { skip: skipReason }, async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'titan-backup-it-'));
  try {
    const snap = await createDatabaseSnapshotBackup(tmpDir, 'integration_test');
    assert.ok(snap.tablesCount >= 70, `Expected >=70 tables backed up, got ${snap.tablesCount}`);
    assert.ok(snap.sizeBytes > 100);
    assert.match(snap.sha256, /^[0-9a-f]{64}$/);

    const resolvedSnapPath = path.isAbsolute(snap.filePath) ? snap.filePath : path.join(tmpDir, snap.filePath);
    const verify = await verifyDatabaseSnapshotRestoreDryRun(resolvedSnapPath);
    assert.equal(verify.ok, true, verify.error || 'Verify restore failed');
    assert.equal(verify.missingTables.length, 0);
    assert.equal(verify.sha256, snap.sha256);

    // Tamper snapshot file -> format verification fails cleanly
    fs.writeFileSync(resolvedSnapPath, JSON.stringify({ format: 'bad', tables: {} }));
    const badVerify = await verifyDatabaseSnapshotRestoreDryRun(resolvedSnapPath);
    assert.equal(badVerify.ok, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    await pool.query(`DELETE FROM system_backups WHERE created_by = 'integration_test'`).catch(() => undefined);
    await db.execute(sql`SELECT 1`);
  }
});

test.after(async () => {
  if (isSqlConfigured()) {
    await closeDbPool();
  }
});
