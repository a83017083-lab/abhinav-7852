import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  GitBranch,
  Play,
  RefreshCw,
  SkipForward,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { adminApiFetch, getApiBaseUrl } from '../api';
import { formatShortDate, type WebhookEventRecord } from '../crmTypes';

interface StepTrace {
  step: string;
  id: string;
  name: string;
  nodeType: string;
  status: 'passed' | 'skipped' | 'branch_yes' | 'branch_no' | 'failed';
  durationMs: number;
  summary: string;
}

interface PipelineRunResponse {
  ok: boolean;
  httpStatus: number;
  error?: string;
  duplicate: boolean;
  action: string;
  temperature?: 'hot' | 'warm' | 'cold';
  executionId: string;
  lead?: { id: string; leadCode: string; fullName: string; email: string };
  followUpTask?: { id: string; title: string } | null;
  trace: StepTrace[];
}

const FLOW_NODES: Array<{
  step: string;
  id: string;
  title: string;
  detail: string;
  branch?: string;
}> = [
  { step: '01', id: 'webhook_trigger', title: 'Webhook (Lead Trigger)', detail: 'POST /api/v1/webhooks/lead-pipeline' },
  { step: '02', id: 'normalize_data', title: 'Edit Fields (Normalize Data)', detail: 'Trim, lowercase email, clean phone, map aliases' },
  { step: '03', id: 'validate_fields', title: 'IF (Validate Required Fields)', detail: 'True -> Dedupe | False -> Respond Error (400)', branch: 'IF' },
  { step: '04', id: 'remove_duplicates', title: 'Remove Duplicates', detail: 'Batch fingerprint dedupe (email / phone)' },
  { step: '05', id: 'pg_check_lead', title: 'PostgreSQL (Check Lead)', detail: 'SELECT id FROM leads WHERE lower(email) = $1' },
  { step: '06', id: 'if_duplicate', title: 'IF (Duplicate?)', detail: 'Yes -> Update/Log | No -> Gemini AI Qualification', branch: 'IF' },
  { step: '07', id: 'google_gemini', title: 'Google Gemini (AI Qualification)', detail: 'Server-side Interactions API (gemini-helium)' },
  { step: '08', id: 'structured_parser', title: 'Structured Output Parser', detail: 'Strict Zod schema for score, temp, action' },
  { step: '09', id: 'edit_ai_results', title: 'Edit Fields (AI Results)', detail: 'Combine score, temperature & recommended action' },
  { step: '10', id: 'switch_temperature', title: 'Switch (Hot / Warm / Cold)', detail: 'Hot (>=75, 4h) · Warm (>=45, 24h) · Cold (72h)', branch: 'SWITCH' },
  { step: '11', id: 'pg_save_lead', title: 'PostgreSQL (Save Lead)', detail: 'Persist all 12 CRM lead fields' },
  { step: '12', id: 'http_crm_api', title: 'HTTP Request (CRM API)', detail: 'SSRF-safe outbound n8n webhook delivery' },
  { step: '13', id: 'if_success', title: 'IF (Success?)', detail: 'Yes -> Create Follow-up | No -> Error Log', branch: 'IF' },
  { step: '14', id: 'create_followup', title: 'Create Follow-up', detail: 'Auto-creates linked CRM task for Hot/Warm leads' },
  { step: '15', id: 'error_log', title: 'Error Log', detail: 'Records failure notification & audit log' },
  { step: '16', id: 'respond_webhook', title: 'Respond to Webhook', detail: 'JSON response with lead, temp & full trace' },
];

function stepBadge(status?: StepTrace['status']) {
  switch (status) {
    case 'passed':
    case 'branch_yes':
      return {
        label: status === 'branch_yes' ? 'TRUE / YES' : 'PASSED',
        icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />,
        border: 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/25',
      };
    case 'branch_no':
      return {
        label: 'NO / FALSE',
        icon: <GitBranch className="w-3.5 h-3.5 text-amber-600 shrink-0" />,
        border: 'border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/25',
      };
    case 'failed':
      return {
        label: 'FAILED',
        icon: <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />,
        border: 'border-rose-300 dark:border-rose-700 bg-rose-50/70 dark:bg-rose-950/25',
      };
    case 'skipped':
      return {
        label: 'SKIPPED',
        icon: <SkipForward className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />,
        border: 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/60',
      };
    default:
      return {
        label: 'READY',
        icon: <Sparkles className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />,
        border: 'border-[var(--border-subtle)] bg-[var(--bg-surface)]',
      };
  }
}

export const LeadPipelineFlowPanel: React.FC = () => {
  const [runs, setRuns] = useState<WebhookEventRecord[]>([]);
  const [activeTrace, setActiveTrace] = useState<StepTrace[]>([]);
  const [lastSummary, setLastSummary] = useState<string | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastTestEmail, setLastTestEmail] = useState('pipeline-demo@example.com');

  const origin =
    getApiBaseUrl() || (typeof window !== 'undefined' ? window.location.origin : 'https://your-domain.com');
  const webhookEndpoint = `${origin}/api/v1/webhooks/lead-pipeline`;

  const loadRuns = async () => {
    try {
      const data = await adminApiFetch<{ runs: WebhookEventRecord[] }>('/api/v1/automation/lead-pipeline/runs');
      setRuns(data.runs);
    } catch {
      // non-fatal
    }
  };

  useEffect(() => {
    void loadRuns();
  }, []);

  const runPresetTest = async (mode: 'fresh' | 'duplicate' | 'invalid') => {
    setRunning(mode);
    setError(null);
    setLastSummary(null);

    const uniqueEmail = `demo-${Date.now().toString(36)}@acme-ops.example`;
    let payload: Record<string, unknown>;
    if (mode === 'fresh') {
      setLastTestEmail(uniqueEmail);
      payload = {
        name: 'Aarav Verma',
        email: uniqueEmail,
        phone: '+91 98765 43210',
        company: 'Acme Ops India',
        service: 'n8n AI Automation Pipeline',
        budget: '₹1L - ₹2L',
        message: 'Urgent launch this week: connect our contact form webhook to PostgreSQL CRM with Gemini qualification.',
        source: 'n8n_pipeline_test',
      };
    } else if (mode === 'duplicate') {
      payload = {
        name: 'Aarav Verma',
        email: lastTestEmail,
        phone: '+91 98765 43210',
        company: 'Acme Ops India',
        service: 'Follow-up inquiry',
        message: 'Second inquiry checking timeline and availability for our CRM automation.',
        source: 'n8n_pipeline_test',
      };
    } else {
      payload = {
        name: 'X',
        email: 'bad-email',
        message: 'short',
      };
    }

    try {
      const res = await adminApiFetch<PipelineRunResponse>('/api/v1/automation/lead-pipeline/test', {
        method: 'POST',
        body: { payload, skipOutboundWebhooks: true, useGeminiIfConfigured: true },
      });
      setActiveTrace(res.trace || []);
      setLastSummary(
        res.duplicate
          ? `Duplicate handled safely (${res.lead?.leadCode || 'existing lead'} updated & logged).`
          : `Lead ${res.lead?.leadCode || ''} created as ${(res.temperature || 'warm').toUpperCase()}${res.followUpTask ? ' with follow-up task.' : '.'}`
      );
      await loadRuns();
    } catch (err) {
      // Even HTTP 400 validation errors return JSON with trace
      setError(err instanceof Error ? err.message : 'Pipeline test run failed.');
      await loadRuns();
      const latest = await adminApiFetch<{ runs: WebhookEventRecord[] }>('/api/v1/automation/lead-pipeline/runs').catch(() => null);
      if (latest?.runs[0]?.responseBody) {
        try {
          const parsed = JSON.parse(latest.runs[0].responseBody) as { trace?: StepTrace[] };
          if (Array.isArray(parsed.trace)) setActiveTrace(parsed.trace);
        } catch {
          // ignore
        }
      }
    } finally {
      setRunning(null);
    }
  };

  const inspectRun = (run: WebhookEventRecord) => {
    try {
      const parsed = JSON.parse(run.responseBody || '{}') as { trace?: StepTrace[] };
      if (Array.isArray(parsed.trace)) {
        setActiveTrace(parsed.trace);
        setLastSummary(`Inspecting ${run.eventType} (${run.status.toUpperCase()} · HTTP ${run.statusCode ?? '—'})`);
        setError(null);
      }
    } catch {
      setError('No step trace stored for this execution.');
    }
  };

  const traceById = new Map<string, StepTrace>();
  for (const s of activeTrace) traceById.set(s.id, s);

  const curlSnippet = `curl -X POST "${webhookEndpoint}" \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ak_live_YOUR_KEY" \\
  -H "X-Idempotency-Key: n8n-exec-001" \\
  -d '{"name":"Riya Sharma","email":"riya@acme.com","phone":"+91 98765 43210","company":"Acme","service":"n8n Automation","budget":"₹1L","message":"Need automated lead CRM pipeline this week."}'`;

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="crm-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent)] font-bold">
              16-Step Lead Automation Pipeline
            </p>
            <h3 className="text-xl font-bold text-[var(--ink-primary)] mt-0.5">
              Portfolio Form &rarr; Webhook &rarr; Dedupe &rarr; Gemini AI &rarr; Hot/Warm/Cold &rarr; CRM
            </h3>
            <p className="text-xs text-[var(--ink-muted)] mt-1">
              Every public &ldquo;Let&apos;s Talk&rdquo; submission and inbound n8n webhook automatically runs through this exact 16-node workflow.
            </p>
          </div>
          <a
            href={`${origin}/api/v1/automation/lead-pipeline/blueprint?download=1`}
            download="n8n-16-step-lead-pipeline.json"
            className="crm-btn-primary text-xs shrink-0"
          >
            <Download className="w-3.5 h-3.5" /> Export n8n JSON
          </a>
        </div>

        {/* Live Webhook Endpoint */}
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2">
          <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
            POST
          </span>
          <code className="font-mono text-xs text-[var(--ink-primary)] flex-1 min-w-[200px] truncate">
            {webhookEndpoint}
          </code>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(webhookEndpoint);
              setCopiedUrl(true);
              setTimeout(() => setCopiedUrl(false), 1600);
            }}
            className="crm-btn-secondary crm-btn-sm"
          >
            {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedUrl ? 'Copied' : 'Copy URL'}
          </button>
        </div>

        {/* Test Runner Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={running !== null}
            onClick={() => void runPresetTest('fresh')}
            className="crm-btn-primary crm-btn-sm"
          >
            <Play className="w-3 h-3" /> {running === 'fresh' ? 'Running...' : 'Test Fresh Hot Lead'}
          </button>
          <button
            type="button"
            disabled={running !== null}
            onClick={() => void runPresetTest('duplicate')}
            className="crm-btn-secondary crm-btn-sm"
          >
            <GitBranch className="w-3 h-3" /> {running === 'duplicate' ? 'Checking...' : 'Test Duplicate Branch'}
          </button>
          <button
            type="button"
            disabled={running !== null}
            onClick={() => void runPresetTest('invalid')}
            className="crm-btn-secondary crm-btn-sm"
          >
            <AlertCircle className="w-3 h-3" /> {running === 'invalid' ? 'Validating...' : 'Test Invalid Payload (400)'}
          </button>
          {activeTrace.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setActiveTrace([]);
                setLastSummary(null);
                setError(null);
              }}
              className="text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-primary)] ml-auto cursor-pointer"
            >
              Reset Trace
            </button>
          )}
        </div>

        {lastSummary && (
          <div className="rounded-lg border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            {lastSummary}
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
            {error}
          </div>
        )}
      </div>

      {/* Interactive 16-Node Flow Grid */}
      <div className="crm-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-bold text-[var(--ink-primary)]">
            Visual Flow Map (01 &ndash; 16)
          </h4>
          <span className="font-mono text-[10px] font-bold uppercase text-[var(--ink-muted)]">
            {activeTrace.length > 0 ? `${activeTrace.length} trace events active` : 'Click a test button above'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {FLOW_NODES.map((node, idx) => {
            const trace = traceById.get(node.id);
            const badge = stepBadge(trace?.status);
            return (
              <div
                key={node.id}
                className={`rounded-xl border p-3.5 transition-all space-y-1.5 relative ${badge.border}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold text-[var(--accent)]">
                    {node.step}.
                  </span>
                  <div className="flex items-center gap-1">
                    {badge.icon}
                    <span className="font-mono text-[9px] font-bold uppercase text-[var(--ink-muted)]">
                      {badge.label}
                    </span>
                  </div>
                </div>
                <p className="text-xs font-bold text-[var(--ink-primary)] leading-snug">
                  {node.title}
                </p>
                <p className="text-[11px] text-[var(--ink-secondary)] leading-relaxed">
                  {trace ? trace.summary : node.detail}
                </p>
                {trace && (
                  <p className="font-mono text-[10px] text-[var(--ink-muted)] pt-1 border-t border-[var(--border-subtle)]/70">
                    {trace.durationMs}ms
                  </p>
                )}
                {idx < FLOW_NODES.length - 1 && (
                  <span className="hidden lg:flex items-center justify-center absolute -right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] z-10 text-[var(--ink-muted)]">
                    {(idx + 1) % 4 === 0 ? (
                      <ArrowDown className="w-2.5 h-2.5" />
                    ) : (
                      <ArrowRight className="w-2.5 h-2.5" />
                    )}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* n8n HTTP Request Nodes — Copy-Paste Setup Kit */}
      <div className="crm-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--accent)] font-bold">
              Ready-to-Use API Reference
            </p>
            <h4 className="text-base font-bold text-[var(--ink-primary)] mt-0.5">
              n8n HTTP Request Nodes &amp; API URLs
            </h4>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Copy each URL, header, and JSON body directly into your n8n HTTP Request nodes. Create your API key in{' '}
              <strong className="text-[var(--ink-primary)]">API Management</strong> and replace <code className="font-mono">ak_live_YOUR_KEY</code>.
            </p>
          </div>
          <span className="font-mono text-[10px] font-bold px-2.5 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--ink-secondary)]">
            Auth: X-API-Key or HMAC SHA-256
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-start">
          {[
            {
              key: 'step01',
              step: 'Step 01 · All-in-One',
              title: 'Full 16-Step Lead Pipeline Webhook',
              method: 'POST',
              url: `${origin}/api/v1/webhooks/lead-pipeline`,
              status: '201 Created / 200 Dup / 400 Invalid',
              headers: `Content-Type: application/json\nX-API-Key: ak_live_YOUR_KEY\nX-Idempotency-Key: {{ $execution.id }}`,
              body: `{\n  "name": "={{ $json.name }}",\n  "email": "={{ $json.email }}",\n  "phone": "={{ $json.phone }}",\n  "company": "={{ $json.company }}",\n  "service": "={{ $json.service }}",\n  "budget": "={{ $json.budget }}",\n  "message": "={{ $json.message }}",\n  "source": "n8n_webhook"\n}`,
            },
            {
              key: 'step05',
              step: 'Step 05 · Duplicate Check',
              title: 'Check Existing Lead by Email / Phone',
              method: 'GET',
              url: `${origin}/api/v1/webhooks/leads/check?email={{ encodeURIComponent($json.email) }}`,
              status: '200 OK -> { duplicate, lead }',
              headers: `X-API-Key: ak_live_YOUR_KEY`,
              body: '',
            },
            {
              key: 'step06b',
              step: 'Step 06b · Duplicate Log',
              title: 'Append Repeat Inquiry Note',
              method: 'POST',
              url: `${origin}/api/v1/webhooks/leads/{{ $json.lead.id }}/notes`,
              status: '201 Created',
              headers: `Content-Type: application/json\nX-API-Key: ak_live_YOUR_KEY`,
              body: `{\n  "kind": "merge",\n  "body": "Repeat inquiry received via n8n: {{ $json.message }}"\n}`,
            },
            {
              key: 'step11',
              step: 'Step 11 / 12 · Save Lead',
              title: 'Create Qualified Lead (12 CRM Fields)',
              method: 'POST',
              url: `${origin}/api/v1/webhooks/leads`,
              status: '201 Created',
              headers: `Content-Type: application/json\nX-API-Key: ak_live_YOUR_KEY\nX-Idempotency-Key: {{ $execution.id }}`,
              body: `{\n  "fullName": "={{ $json.fullName }}",\n  "email": "={{ $json.email }}",\n  "phone": "={{ $json.phone }}",\n  "companyName": "={{ $json.companyName }}",\n  "requiredService": "={{ $json.requiredService }}",\n  "budgetRange": "={{ $json.budgetRange }}",\n  "projectDescription": "={{ $json.projectDescription }}",\n  "source": "n8n_webhook",\n  "priority": "={{ $json.priority }}",\n  "status": "new",\n  "notes": "={{ $json.notes }}",\n  "aiQualification": {\n    "impactScore": "={{ $json.impactScore }}",\n    "temperature": "={{ $json.temperature }}",\n    "suggestedNextAction": "={{ $json.suggestedNextAction }}",\n    "summary": "={{ $json.summary }}",\n    "scoringSource": "gemini_ai"\n  }\n}`,
            },
            {
              key: 'step10',
              step: 'Step 10 · Switch Update',
              title: 'Update Lead Temperature / Status',
              method: 'PATCH',
              url: `${origin}/api/v1/webhooks/leads/{{ $json.lead.id }}`,
              status: '200 OK',
              headers: `Content-Type: application/json\nX-API-Key: ak_live_YOUR_KEY`,
              body: `{\n  "priority": "urgent",\n  "status": "qualified",\n  "aiQualification": {\n    "temperature": "hot",\n    "impactScore": 86,\n    "suggestedNextAction": "Call within 4 hours"\n  }\n}`,
            },
            {
              key: 'step14',
              step: 'Step 14 · Follow-Up Task',
              title: 'Create Auto Follow-up Task',
              method: 'POST',
              url: `${origin}/api/v1/webhooks/tasks`,
              status: '201 Created',
              headers: `Content-Type: application/json\nX-API-Key: ak_live_YOUR_KEY`,
              body: `{\n  "title": "[HOT] Follow up: {{ $json.fullName }}",\n  "description": "={{ $json.suggestedNextAction }}",\n  "priority": "urgent",\n  "status": "todo",\n  "dueDate": "={{ $now.plus({ hours: 4 }).toISO() }}",\n  "leadId": "={{ $json.lead.id }}"\n}`,
            },
            {
              key: 'step15',
              step: 'Step 15 · Error Log',
              title: 'Log Failed Automation / Error Event',
              method: 'POST',
              url: `${origin}/api/v1/webhooks/automation-events`,
              status: '201 Created',
              headers: `Content-Type: application/json\nX-API-Key: ak_live_YOUR_KEY`,
              body: `{\n  "eventType": "pipeline.lead.error",\n  "status": "failed",\n  "errorMessage": "={{ $json.error.message }}"\n}`,
            },
          ].map((node) => (
            <div
              key={node.key}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-[10px] font-bold uppercase text-[var(--accent)]">
                    {node.step}
                  </p>
                  <p className="text-xs font-bold text-[var(--ink-primary)]">{node.title}</p>
                </div>
                <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] shrink-0">
                  {node.method}
                </span>
              </div>

              <div className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5">
                <code className="font-mono text-[10.5px] text-[var(--ink-primary)] flex-1 min-w-0 break-all">
                  {node.url}
                </code>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(node.url);
                    setCopiedKey(`${node.key}-url`);
                    setTimeout(() => setCopiedKey(null), 1500);
                  }}
                  className="text-[10px] font-bold text-[var(--accent)] hover:underline shrink-0 cursor-pointer"
                >
                  {copiedKey === `${node.key}-url` ? 'Copied' : 'Copy'}
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[9.5px] uppercase font-bold text-[var(--ink-muted)]">Headers</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(node.headers);
                      setCopiedKey(`${node.key}-hdr`);
                      setTimeout(() => setCopiedKey(null), 1500);
                    }}
                    className="text-[10px] font-bold text-[var(--ink-secondary)] hover:text-[var(--accent)] cursor-pointer"
                  >
                    {copiedKey === `${node.key}-hdr` ? 'Copied' : 'Copy Headers'}
                  </button>
                </div>
                <pre className="rounded-lg bg-slate-900 text-slate-100 px-2.5 py-2 text-[10px] font-mono overflow-x-auto leading-relaxed">
                  {node.headers}
                </pre>
              </div>

              {node.body && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[9.5px] uppercase font-bold text-[var(--ink-muted)]">JSON Body</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(node.body);
                        setCopiedKey(`${node.key}-body`);
                        setTimeout(() => setCopiedKey(null), 1500);
                      }}
                      className="text-[10px] font-bold text-[var(--ink-secondary)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      {copiedKey === `${node.key}-body` ? 'Copied' : 'Copy JSON'}
                    </button>
                  </div>
                  <pre className="rounded-lg bg-slate-900 text-slate-100 px-2.5 py-2 text-[10px] font-mono overflow-x-auto leading-relaxed max-h-[170px]">
                    {node.body}
                  </pre>
                </div>
              )}

              <p className="font-mono text-[10px] text-[var(--ink-muted)]">
                Response: {node.status}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* n8n cURL + Recent Execution History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 crm-card p-5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-[var(--ink-primary)]">Webhook cURL Example</h4>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(curlSnippet);
                setCopiedCurl(true);
                setTimeout(() => setCopiedCurl(false), 1600);
              }}
              className="crm-btn-secondary crm-btn-sm"
            >
              {copiedCurl ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
              {copiedCurl ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="rounded-lg bg-slate-900 text-slate-100 p-3.5 text-[11px] font-mono overflow-x-auto leading-relaxed">
            {curlSnippet}
          </pre>
        </div>

        <div className="lg:col-span-6 crm-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-[var(--ink-primary)]">Recent Pipeline Runs</h4>
            <button type="button" onClick={() => void loadRuns()} className="crm-btn-secondary crm-btn-sm">
              <RefreshCw className="w-3 h-3" /> Refresh
            </button>
          </div>
          {runs.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)] py-8 text-center">
              No pipeline runs yet. Click &ldquo;Test Fresh Hot Lead&rdquo; or submit the portfolio contact form.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] max-h-[260px] overflow-y-auto">
              {runs.map((run) => (
                <button
                  key={run.id}
                  type="button"
                  onClick={() => inspectRun(run)}
                  className="w-full py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-page)] px-2 rounded-lg transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] font-bold text-[var(--ink-primary)] truncate">
                      {run.eventType.replace('pipeline.lead.', '')}
                    </p>
                    <p className="text-[11px] text-[var(--ink-muted)] truncate">
                      {formatShortDate(run.createdAt)} · HTTP {run.statusCode ?? '—'}
                    </p>
                  </div>
                  <span
                    className={`font-mono text-[10px] font-bold uppercase shrink-0 ${
                      run.status === 'success' ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {run.status}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
