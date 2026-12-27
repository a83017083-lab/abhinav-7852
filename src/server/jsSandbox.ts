import { Worker } from 'node:worker_threads';

export interface SandboxResult {
  ok: boolean;
  output?: unknown;
  logs: string[];
  durationMs: number;
  error?: string;
}

const DEFAULT_TIMEOUT_MS = 1500;
const MAX_TIMEOUT_MS = 5000;
const MAX_CODE_BYTES = 16_000;
const MAX_MEMORY_MB = 64;

const FORBIDDEN_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  { re: /\bprocess\b/, reason: 'Access to "process" is forbidden in the sandbox.' },
  { re: /\brequire\b/, reason: 'Access to "require" is forbidden in the sandbox.' },
  { re: /\bimport\s*\(/, reason: 'Dynamic import is forbidden in the sandbox.' },
  { re: /\bchild_process\b/, reason: 'Access to "child_process" is forbidden in the sandbox.' },
  { re: /\bworker_threads\b/, reason: 'Access to "worker_threads" is forbidden in the sandbox.' },
  { re: /\bglobalThis\b/, reason: 'Access to "globalThis" is forbidden in the sandbox.' },
  { re: /\b__proto__\b/, reason: 'Prototype mutation ("__proto__") is forbidden.' },
  { re: /\bconstructor\b/, reason: 'Access to "constructor" is forbidden in the sandbox.' },
  { re: /\bprototype\b/, reason: 'Access to "prototype" is forbidden in the sandbox.' },
  { re: /\beval\s*\(/, reason: 'Use of eval() is forbidden in the sandbox.' },
  { re: /\bFunction\s*\(/, reason: 'Use of Function() is forbidden in the sandbox.' },
  { re: /\bProxy\b/, reason: 'Use of Proxy is forbidden in the sandbox.' },
  { re: /\bReflect\b/, reason: 'Use of Reflect is forbidden in the sandbox.' },
  { re: /\bfetch\s*\(/, reason: 'Network access (fetch) is forbidden in the sandbox.' },
  { re: /\bWebAssembly\b/, reason: 'WebAssembly is forbidden in the sandbox.' },
];

const WORKER_SCRIPT = `
'use strict';
const { parentPort, workerData } = require('node:worker_threads');
const vm = require('node:vm');

const logs = [];
function safeSerialize(val, depth = 0) {
  if (depth > 8) return '[MaxDepth]';
  if (val === null || val === undefined) return val;
  const t = typeof val;
  if (t === 'string') return val.slice(0, 10000);
  if (t === 'number') return Number.isFinite(val) ? val : null;
  if (t === 'boolean') return val;
  if (t === 'bigint') return val.toString();
  if (t === 'function' || t === 'symbol') return undefined;
  if (Array.isArray(val)) return val.slice(0, 500).map((x) => safeSerialize(x, depth + 1));
  if (typeof val === 'object') {
    const out = {};
    const keys = Object.keys(val).slice(0, 200);
    for (const k of keys) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      out[k] = safeSerialize(val[k], depth + 1);
    }
    return out;
  }
  return String(val);
}

function deepFreeze(obj, depth = 0) {
  if (depth > 8 || obj === null || typeof obj !== 'object') return obj;
  Object.freeze(obj);
  for (const key of Object.keys(obj)) {
    deepFreeze(obj[key], depth + 1);
  }
  return obj;
}

try {
  const safeInput = deepFreeze(JSON.parse(JSON.stringify(workerData.input ?? {})));
  const sandbox = Object.create(null);
  sandbox.input = safeInput;
  sandbox.context = safeInput;
  sandbox.console = Object.freeze({
    log: (...args) => {
      if (logs.length < 50) {
        logs.push(args.map((a) => (typeof a === 'object' ? JSON.stringify(safeSerialize(a)) : String(a))).join(' ').slice(0, 500));
      }
    },
    warn: (...args) => {
      if (logs.length < 50) {
        logs.push('[warn] ' + args.map((a) => (typeof a === 'object' ? JSON.stringify(safeSerialize(a)) : String(a))).join(' ').slice(0, 500));
      }
    },
    error: (...args) => {
      if (logs.length < 50) {
        logs.push('[error] ' + args.map((a) => (typeof a === 'object' ? JSON.stringify(safeSerialize(a)) : String(a))).join(' ').slice(0, 500));
      }
    },
  });
  sandbox.Math = Math;
  sandbox.JSON = Object.freeze({ parse: JSON.parse, stringify: JSON.stringify });
  sandbox.Date = Date;
  sandbox.Array = Array;
  sandbox.Object = Object;
  sandbox.String = String;
  sandbox.Number = Number;
  sandbox.Boolean = Boolean;
  sandbox.RegExp = RegExp;
  sandbox.Map = Map;
  sandbox.Set = Set;
  sandbox.parseInt = parseInt;
  sandbox.parseFloat = parseFloat;
  sandbox.isNaN = isNaN;
  sandbox.isFinite = isFinite;

  const ctx = vm.createContext(sandbox, {
    name: 'titan-workflow-sandbox',
    codeGeneration: { strings: false, wasm: false },
  });

  const wrappedCode = '"use strict"; (function(input, context, console) {\\n' + workerData.code + '\\n})(input, context, console);';
  const script = new vm.Script(wrappedCode, { filename: 'workflow-node.js' });
  const result = script.runInContext(ctx, { timeout: workerData.timeoutMs });
  parentPort.postMessage({ ok: true, output: safeSerialize(result), logs });
} catch (err) {
  parentPort.postMessage({ ok: false, error: err && err.message ? String(err.message).slice(0, 400) : 'Sandbox execution failed', logs });
}
`;

export function validateSandboxCode(code: string): { ok: true } | { ok: false; error: string } {
  if (typeof code !== 'string' || !code.trim()) {
    return { ok: false, error: 'JavaScript code cannot be empty.' };
  }
  if (Buffer.byteLength(code, 'utf8') > MAX_CODE_BYTES) {
    return { ok: false, error: `JavaScript code exceeds maximum size of ${MAX_CODE_BYTES} bytes.` };
  }
  for (const rule of FORBIDDEN_PATTERNS) {
    if (rule.re.test(code)) {
      return { ok: false, error: rule.reason };
    }
  }
  return { ok: true };
}

export async function runSandboxedJs(
  code: string,
  input: Record<string, unknown>,
  options?: { timeoutMs?: number }
): Promise<SandboxResult> {
  const started = Date.now();
  const check = validateSandboxCode(code);
  if (!check.ok) {
    return { ok: false, logs: [], durationMs: Date.now() - started, error: check.error };
  }

  const timeoutMs = Math.min(Math.max(options?.timeoutMs ?? DEFAULT_TIMEOUT_MS, 100), MAX_TIMEOUT_MS);

  let safeInput: Record<string, unknown> = {};
  try {
    safeInput = JSON.parse(JSON.stringify(input ?? {})) as Record<string, unknown>;
  } catch {
    return { ok: false, logs: [], durationMs: Date.now() - started, error: 'Sandbox input must be JSON-serializable.' };
  }

  return new Promise<SandboxResult>((resolve) => {
    let settled = false;
    let worker: Worker | null = null;

    const finish = (res: SandboxResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (worker) {
        void worker.terminate().catch(() => undefined);
        worker = null;
      }
      resolve(res);
    };

    const timer = setTimeout(() => {
      finish({
        ok: false,
        logs: [],
        durationMs: Date.now() - started,
        error: `Sandbox execution timed out after ${timeoutMs}ms.`,
      });
    }, timeoutMs + 250);
    timer.unref?.();

    try {
      worker = new Worker(WORKER_SCRIPT, {
        eval: true,
        workerData: { code, input: safeInput, timeoutMs },
        resourceLimits: {
          maxOldGenerationSizeMb: MAX_MEMORY_MB,
          maxYoungGenerationSizeMb: 16,
          stackSizeMb: 4,
        },
        env: {},
      });

      worker.once('message', (msg: { ok: boolean; output?: unknown; logs?: string[]; error?: string }) => {
        finish({
          ok: Boolean(msg.ok),
          output: msg.output,
          logs: Array.isArray(msg.logs) ? msg.logs : [],
          durationMs: Date.now() - started,
          error: msg.error,
        });
      });

      worker.once('error', (err) => {
        finish({
          ok: false,
          logs: [],
          durationMs: Date.now() - started,
          error: err.message || 'Sandbox worker crashed.',
        });
      });

      worker.once('exit', (exitCode) => {
        if (!settled) {
          finish({
            ok: false,
            logs: [],
            durationMs: Date.now() - started,
            error: exitCode === 0 ? 'Sandbox exited without returning a result.' : `Sandbox terminated (code ${exitCode}).`,
          });
        }
      });
    } catch (err) {
      finish({
        ok: false,
        logs: [],
        durationMs: Date.now() - started,
        error: err instanceof Error ? err.message : 'Failed to start sandbox worker.',
      });
    }
  });
}
