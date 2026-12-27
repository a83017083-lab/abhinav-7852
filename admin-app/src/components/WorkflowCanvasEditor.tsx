import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  History,
  LayoutGrid,
  Play,
  Plus,
  Redo2,
  Save,
  Search,
  Trash2,
  Undo2,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { moduleApiFetch as adminApiFetch } from './moduleApiFetch';

export interface CanvasNode {
  nodeKey: string;
  nodeType: string;
  category: string;
  label: string;
  positionX: number;
  positionY: number;
  config: Record<string, unknown>;
  connectedAccountId?: string | null;
  isDisabled?: boolean;
}

export interface CanvasEdge {
  sourceNodeKey: string;
  targetNodeKey: string;
  sourceHandle?: string;
  targetHandle?: string;
  label?: string;
}

interface PaletteItem {
  nodeType: string;
  category: string;
  label: string;
  description: string;
}

interface ConnectedAccountOpt {
  id: string;
  integrationId: string;
  accountName: string;
  status: string;
}

const NODE_WIDTH = 210;
const NODE_HEIGHT = 76;

const CATEGORY_COLORS: Record<string, string> = {
  trigger: 'border-emerald-500 bg-emerald-500/10 text-emerald-700',
  data: 'border-sky-500 bg-sky-500/10 text-sky-700',
  ai: 'border-violet-500 bg-violet-500/10 text-violet-700',
  database: 'border-amber-500 bg-amber-500/10 text-amber-700',
  communication: 'border-blue-500 bg-blue-500/10 text-blue-700',
  integration: 'border-indigo-500 bg-indigo-500/10 text-indigo-700',
  control: 'border-slate-500 bg-slate-500/10 text-slate-700',
};

export function WorkflowCanvasEditor({
  workflowId,
  sessionToken,
  isDark,
  palette,
  onBack,
  onToast,
}: {
  workflowId: string;
  sessionToken: string;
  isDark: boolean;
  palette: PaletteItem[];
  onBack: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('lead_generation');
  const [status, setStatus] = useState<'active' | 'draft' | 'paused'>('draft');
  const [triggerEvent, setTriggerEvent] = useState('lead.created');
  const [nodes, setNodes] = useState<CanvasNode[]>([]);
  const [edges, setEdges] = useState<CanvasEdge[]>([]);
  const [accounts, setAccounts] = useState<ConnectedAccountOpt[]>([]);

  const [history, setHistory] = useState<Array<{ nodes: CanvasNode[]; edges: CanvasEdge[] }>>([]);
  const [future, setFuture] = useState<Array<{ nodes: CanvasNode[]; edges: CanvasEdge[] }>>([]);

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0.9);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [stepResults, setStepResults] = useState<Record<string, { status: string; durationMs: number; output: Record<string, unknown> }>>({});
  const [configText, setConfigText] = useState('{}');
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [versions, setVersions] = useState<Array<{ id: string; version: number; changeSummary: string; createdBy: string; createdAt: string }>>([]);

  const dragRef = useRef<{ key: string; startX: number; startY: number; origX: number; origY: number } | null>(null);

  const loadWorkflow = async () => {
    try {
      const [wfRes, acctRes] = await Promise.all([
        adminApiFetch<{
          workflow: { name: string; description: string; category: string; status: 'active' | 'draft' | 'paused'; triggerEvent: string };
          nodes: CanvasNode[];
          connections: CanvasEdge[];
        }>(`/api/v1/automations/workflows/${workflowId}`, {}, sessionToken),
        adminApiFetch<{ accounts: ConnectedAccountOpt[] }>('/api/v1/integrations/accounts', {}, sessionToken),
      ]);
      setName(wfRes.workflow.name);
      setDescription(wfRes.workflow.description || '');
      setCategory(wfRes.workflow.category);
      setStatus(wfRes.workflow.status);
      setTriggerEvent(wfRes.workflow.triggerEvent);
      setNodes(wfRes.nodes || []);
      setEdges(wfRes.connections || []);
      setAccounts(acctRes.accounts || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load workflow graph.', 'error');
    }
  };

  useEffect(() => {
    void loadWorkflow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workflowId, sessionToken]);

  const selectedNode = useMemo(() => nodes.find((n) => n.nodeKey === selectedKey) || null, [nodes, selectedKey]);

  // Reset JSON editor ONLY when switching selected node key (prevents wiping edits on label/drag!)
  useEffect(() => {
    const node = nodes.find((n) => n.nodeKey === selectedKey);
    if (node) {
      setConfigText(JSON.stringify(node.config || {}, null, 2));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedKey]);

  const pushHistory = (nextNodes: CanvasNode[], nextEdges: CanvasEdge[]) => {
    setHistory((h) => [...h.slice(-20), { nodes, edges }]);
    setFuture([]);
    setNodes(nextNodes);
    setEdges(nextEdges);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setFuture((f) => [{ nodes, edges }, ...f.slice(0, 20)]);
    setHistory((h) => h.slice(0, -1));
    setNodes(prev.nodes);
    setEdges(prev.edges);
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setHistory((h) => [...h, { nodes, edges }]);
    setFuture((f) => f.slice(1));
    setNodes(next.nodes);
    setEdges(next.edges);
  };

  const addNode = (item: PaletteItem) => {
    const key = `${item.nodeType}_${Math.random().toString(36).slice(2, 6)}`;
    const x = 140 + (nodes.length % 5) * 240;
    const y = 120 + Math.floor(nodes.length / 5) * 140;
    const next = [...nodes, { nodeKey: key, nodeType: item.nodeType, category: item.category, label: item.label, positionX: x, positionY: y, config: {} }];
    pushHistory(next, edges);
    setSelectedKey(key);
  };

  const deleteNode = (key: string) => {
    pushHistory(
      nodes.filter((n) => n.nodeKey !== key),
      edges.filter((e) => e.sourceNodeKey !== key && e.targetNodeKey !== key)
    );
    if (selectedKey === key) setSelectedKey(null);
  };

  const duplicateNode = (node: CanvasNode) => {
    const key = `${node.nodeType}_${Math.random().toString(36).slice(2, 6)}`;
    pushHistory(
      [...nodes, { ...node, nodeKey: key, label: `${node.label} (Copy)`, positionX: node.positionX + 40, positionY: node.positionY + 90 }],
      edges
    );
    setSelectedKey(key);
  };

  const autoLayout = () => {
    const next = nodes.map((n, idx) => ({
      ...n,
      positionX: 80 + (idx % 4) * 260,
      positionY: 120 + Math.floor(idx / 4) * 140,
    }));
    pushHistory(next, edges);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const dx = (e.clientX - dragRef.current.startX) / zoom;
    const dy = (e.clientY - dragRef.current.startY) / zoom;
    const targetKey = dragRef.current.key;
    const nx = Math.max(20, Math.round(dragRef.current.origX + dx));
    const ny = Math.max(20, Math.round(dragRef.current.origY + dy));
    setNodes((prev) => prev.map((n) => (n.nodeKey === targetKey ? { ...n, positionX: nx, positionY: ny } : n)));
  };

  const loadVersions = async () => {
    try {
      const res = await adminApiFetch<{ versions: typeof versions }>(`/api/v1/automations/workflows/${workflowId}/versions`, {}, sessionToken);
      setVersions(res.versions || []);
      setVersionsOpen(true);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load version history.', 'error');
    }
  };

  const handleSave = async (nextStatus?: 'active' | 'draft' | 'paused') => {
    let nodesToSave = nodes;
    if (selectedKey) {
      try {
        const parsedCfg = JSON.parse(configText || '{}');
        nodesToSave = nodes.map((n) => (n.nodeKey === selectedKey ? { ...n, config: parsedCfg } : n));
        setNodes(nodesToSave);
      } catch {
        onToast('Fix invalid JSON in the selected node config before saving.', 'error');
        return;
      }
    }
    setSaving(true);
    try {
      await adminApiFetch(
        `/api/v1/automations/workflows/${workflowId}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            name,
            description,
            category,
            status: nextStatus || status,
            triggerEvent,
            nodes: nodesToSave,
            connections: edges,
          }),
        },
        sessionToken
      );
      if (nextStatus) setStatus(nextStatus);
      onToast('Workflow saved and snapshot recorded.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save workflow.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRunTest = async () => {
    setRunning(true);
    try {
      const res = await adminApiFetch<{
        status: string;
        steps: Array<{ nodeKey: string; status: string; durationMs: number; output: Record<string, unknown> }>;
        errorMessage?: string;
      }>(
        `/api/v1/automations/workflows/${workflowId}/run`,
        {
          method: 'POST',
          body: JSON.stringify({
            payload: {
              fullName: 'Canvas Test Lead',
              email: 'canvas-test@example.com',
              companyName: 'Test Labs',
              requiredService: 'AI Automation',
              budgetRange: '$5k - $10k',
              projectDescription: 'Interested in building a CRM lead qualification workflow.',
            },
          }),
        },
        sessionToken
      );
      const map: typeof stepResults = {};
      for (const s of res.steps || []) {
        map[s.nodeKey] = { status: s.status, durationMs: s.durationMs, output: s.output };
      }
      setStepResults(map);
      onToast(res.status === 'success' ? 'Test run succeeded!' : res.errorMessage || 'Test run failed.', res.status === 'success' ? 'success' : 'error');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Test run failed.', 'error');
    } finally {
      setRunning(false);
    }
  };

  const handleExport = async () => {
    try {
      const data = await adminApiFetch<Record<string, unknown>>(
        `/api/v1/automations/workflows/${workflowId}/export`,
        {},
        sessionToken
      );
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'workflow'}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onToast('Exported secret-free workflow JSON.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Export failed.', 'error');
    }
  };

  const filteredPalette = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    return palette.filter((p) => !q || `${p.label} ${p.category} ${p.description}`.toLowerCase().includes(q));
  }, [palette, paletteQuery]);

  const cardBg = isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900';
  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.nodeKey, n])), [nodes]);

  return (
    <div className="space-y-3">
      {/* Top Toolbar */}
      <div className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 ${cardBg}`}>
        <div className="flex items-center gap-2 min-w-0">
          <button type="button" onClick={onBack} className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:opacity-80">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="text-sm font-semibold bg-transparent border-b border-transparent focus:border-blue-500 outline-none min-w-[200px]"
          />
          <span className={`text-[11px] px-2 py-0.5 rounded border ${status === 'active' ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700' : 'border-slate-400/30 text-slate-500'}`}>
            {status}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={handleUndo} disabled={history.length === 0} className="p-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40" title="Undo"><Undo2 className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={handleRedo} disabled={future.length === 0} className="p-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40" title="Redo"><Redo2 className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={autoLayout} className="p-1.5 rounded border border-slate-300 dark:border-slate-700" title="Auto-layout"><LayoutGrid className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => void loadVersions()} className="inline-flex items-center gap-1 px-2 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700" title="Version History">
            <History className="w-3.5 h-3.5" /> Versions
          </button>
          <button type="button" onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))} className="p-1.5 rounded border border-slate-300 dark:border-slate-700" title="Zoom out"><ZoomOut className="w-3.5 h-3.5" /></button>
          <span className="text-[11px] w-10 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))} className="p-1.5 rounded border border-slate-300 dark:border-slate-700" title="Zoom in"><ZoomIn className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={handleExport} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700"><Download className="w-3.5 h-3.5" />Export</button>
          <button type="button" onClick={handleRunTest} disabled={running} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-500">
            <Play className="w-3.5 h-3.5" /> {running ? 'Running...' : 'Run Test'}
          </button>
          <button
            type="button"
            onClick={() => handleSave(status === 'active' ? 'paused' : 'active')}
            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-emerald-500/40 text-emerald-700 hover:bg-emerald-500/10"
          >
            {status === 'active' ? 'Pause' : 'Activate'}
          </button>
          <button type="button" onClick={() => handleSave()} disabled={saving} className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-blue-600">
            <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>

      {/* Main Split: Palette | Canvas | Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-[240px_1fr_300px] gap-3">
        {/* Node Palette */}
        <div className={`rounded-xl border p-3 max-h-[620px] overflow-y-auto space-y-2 ${cardBg}`}>
          <div className="text-xs font-semibold">Node Library</div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={paletteQuery}
              onChange={(e) => setPaletteQuery(e.target.value)}
              placeholder="Search nodes..."
              className={`w-full pl-8 pr-2 py-1.5 text-[11px] rounded border ${cardBg}`}
            />
          </div>
          <div className="space-y-1.5">
            {filteredPalette.map((item) => (
              <button
                key={item.nodeType}
                type="button"
                onClick={() => addNode(item)}
                className={`w-full text-left p-2 rounded-lg border text-[11px] transition hover:border-blue-500 ${isDark ? 'border-slate-800 bg-slate-800/40' : 'border-slate-200 bg-slate-50'}`}
              >
                <div className="flex items-center justify-between font-medium">
                  <span>{item.label}</span>
                  <Plus className="w-3 h-3 opacity-60" />
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5 line-clamp-2">{item.description}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Interactive Canvas (supports Mouse + Touch Pointer Events) */}
        <div
          className={`rounded-xl border relative overflow-auto min-h-[560px] max-h-[620px] touch-none ${
            isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}
          onPointerMove={handlePointerMove}
          onPointerUp={() => { dragRef.current = null; }}
          onPointerLeave={() => { dragRef.current = null; }}
        >
          {connectFrom && (
            <div className="sticky top-2 left-2 z-20 inline-flex items-center gap-2 ml-2 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs shadow">
              Connecting from <strong>{connectFrom}</strong> — click another node to link
              <button type="button" onClick={() => setConnectFrom(null)}><X className="w-3.5 h-3.5" /></button>
            </div>
          )}
          <div
            className="relative"
            style={{
              width: 2400 * zoom,
              height: 900 * zoom,
              backgroundImage: isDark
                ? 'radial-gradient(rgba(148,163,184,0.16) 1px, transparent 1px)'
                : 'radial-gradient(rgba(100,116,139,0.22) 1px, transparent 1px)',
              backgroundSize: `${22 * zoom}px ${22 * zoom}px`,
            }}
          >
            <div style={{ transform: `scale(${zoom})`, transformOrigin: '0 0', width: 2400, height: 900 }} className="relative">
              {/* SVG Bezier Connections */}
              <svg className="absolute inset-0 w-full h-full pointer-events-none">
                {edges.map((edge, idx) => {
                  const src = nodeMap.get(edge.sourceNodeKey);
                  const tgt = nodeMap.get(edge.targetNodeKey);
                  if (!src || !tgt) return null;
                  const x1 = src.positionX + NODE_WIDTH;
                  const y1 = src.positionY + NODE_HEIGHT / 2;
                  const x2 = tgt.positionX;
                  const y2 = tgt.positionY + NODE_HEIGHT / 2;
                  const cpx = Math.max(40, Math.abs(x2 - x1) * 0.45);
                  return (
                    <g key={`${edge.sourceNodeKey}-${edge.targetNodeKey}-${idx}`}>
                      <path
                        d={`M ${x1} ${y1} C ${x1 + cpx} ${y1}, ${x2 - cpx} ${y2}, ${x2} ${y2}`}
                        fill="none"
                        stroke={edge.sourceHandle === 'false' ? '#f59e0b' : edge.sourceHandle === 'error' ? '#ef4444' : isDark ? '#60a5fa' : '#475569'}
                        strokeWidth={2}
                      />
                      <circle cx={x2} cy={y2} r={3.5} fill={isDark ? '#60a5fa' : '#475569'} />
                      {(edge.label || edge.sourceHandle) && (
                        <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 6} fontSize="10" textAnchor="middle" fill={isDark ? '#cbd5e1' : '#334155'}>
                          {edge.label || edge.sourceHandle}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>

              {/* Draggable Nodes */}
              {nodes.map((node) => {
                const selected = node.nodeKey === selectedKey;
                const step = stepResults[node.nodeKey];
                const catStyle = CATEGORY_COLORS[node.category] || CATEGORY_COLORS.control;
                return (
                  <div
                    key={node.nodeKey}
                    style={{ left: node.positionX, top: node.positionY, width: NODE_WIDTH, minHeight: NODE_HEIGHT }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      if (connectFrom && connectFrom !== node.nodeKey) {
                        const exists = edges.some((ed) => ed.sourceNodeKey === connectFrom && ed.targetNodeKey === node.nodeKey);
                        if (!exists) {
                          pushHistory(nodes, [...edges, { sourceNodeKey: connectFrom, targetNodeKey: node.nodeKey }]);
                        }
                        setConnectFrom(null);
                        return;
                      }
                      setSelectedKey(node.nodeKey);
                      dragRef.current = { key: node.nodeKey, startX: e.clientX, startY: e.clientY, origX: node.positionX, origY: node.positionY };
                    }}
                    className={`absolute rounded-xl border-2 p-2.5 shadow-sm cursor-move select-none transition ${
                      node.isDisabled ? 'opacity-50' : ''
                    } ${
                      isDark ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'
                    } ${selected ? 'border-blue-600 ring-2 ring-blue-500/30' : isDark ? 'border-slate-700' : 'border-slate-300'}`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className={`text-[9px] uppercase font-semibold px-1.5 py-0.5 rounded border ${catStyle}`}>
                        {node.category}
                      </span>
                      {step && (
                        <span className={`text-[9px] font-medium flex items-center gap-0.5 ${step.status === 'success' ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {step.status === 'success' ? <CheckCircle2 className="w-2.5 h-2.5" /> : <XCircle className="w-2.5 h-2.5" />} {step.durationMs}ms
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-semibold truncate">{node.label}</div>
                    <div className="text-[10px] text-slate-500 truncate">{node.nodeType}{node.isDisabled ? ' (disabled)' : ''}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Node Config Drawer */}
        <div className={`rounded-xl border p-3 max-h-[620px] overflow-y-auto space-y-3 ${cardBg}`}>
          {!selectedNode ? (
            <div className="text-xs text-slate-500 space-y-2 py-4">
              <div className="font-semibold text-sm text-inherit">Workflow Inspector</div>
              <div>Select a node on the canvas to edit its label, connected account, JSON config, or view last test output.</div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <label className="block text-[11px] font-medium">Trigger Event</label>
                <input
                  type="text"
                  value={triggerEvent}
                  onChange={(e) => setTriggerEvent(e.target.value)}
                  className={`w-full px-2 py-1.5 text-xs rounded border ${cardBg}`}
                />
                <label className="block text-[11px] font-medium">Connections ({edges.length})</label>
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {edges.map((ed, i) => (
                    <div key={i} className="flex items-center justify-between text-[10px] px-2 py-1 rounded border border-slate-200 dark:border-slate-800">
                      <span className="truncate">{ed.sourceNodeKey} {ed.sourceHandle ? `[${ed.sourceHandle}]` : ''} → {ed.targetNodeKey}</span>
                      <button type="button" onClick={() => pushHistory(nodes, edges.filter((_, idx) => idx !== i))} className="text-rose-500 ml-1"><X className="w-3 h-3" /></button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Configure Node</span>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => duplicateNode(selectedNode)} className="p-1 rounded border border-slate-300 dark:border-slate-700" title="Duplicate"><Copy className="w-3 h-3" /></button>
                  <button type="button" onClick={() => deleteNode(selectedNode.nodeKey)} className="p-1 rounded border border-rose-500/30 text-rose-600" title="Delete"><Trash2 className="w-3 h-3" /></button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium mb-1">Label</label>
                <input
                  type="text"
                  value={selectedNode.label}
                  onChange={(e) =>
                    setNodes((prev) => prev.map((n) => (n.nodeKey === selectedNode.nodeKey ? { ...n, label: e.target.value } : n)))
                  }
                  className={`w-full px-2.5 py-1.5 rounded border ${cardBg}`}
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                <input
                  type="checkbox"
                  checked={Boolean(selectedNode.isDisabled)}
                  onChange={(e) =>
                    setNodes((prev) => prev.map((n) => (n.nodeKey === selectedNode.nodeKey ? { ...n, isDisabled: e.target.checked } : n)))
                  }
                />
                Disable node during execution
              </label>

              <button
                type="button"
                onClick={() => setConnectFrom(selectedNode.nodeKey)}
                className="w-full py-1.5 rounded-lg border border-blue-500/40 text-blue-600 font-medium hover:bg-blue-500/10"
              >
                + Connect Outgoing Arrow
              </button>

              {(selectedNode.category === 'integration' || selectedNode.category === 'communication') && (
                <div>
                  <label className="block text-[11px] font-medium mb-1">Connected Account</label>
                  <select
                    value={selectedNode.connectedAccountId || ''}
                    onChange={(e) =>
                      setNodes((prev) =>
                        prev.map((n) => (n.nodeKey === selectedNode.nodeKey ? { ...n, connectedAccountId: e.target.value || null } : n))
                      )
                    }
                    className={`w-full px-2.5 py-1.5 rounded border ${cardBg}`}
                  >
                    <option value="">None (use CRM default)</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.accountName} ({a.integrationId} • {a.status})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-medium mb-1">Node Config (JSON)</label>
                <textarea
                  rows={6}
                  value={configText}
                  onChange={(e) => setConfigText(e.target.value)}
                  onBlur={() => {
                    try {
                      const parsed = JSON.parse(configText);
                      setNodes((prev) => prev.map((n) => (n.nodeKey === selectedNode.nodeKey ? { ...n, config: parsed } : n)));
                    } catch {
                      onToast('Invalid JSON in node config.', 'error');
                    }
                  }}
                  className={`w-full px-2.5 py-1.5 rounded border font-mono text-[11px] ${cardBg}`}
                />
              </div>

              {stepResults[selectedNode.nodeKey] && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="text-[11px] font-semibold">Last Test Output</div>
                  <pre className={`p-2 rounded text-[10px] overflow-x-auto max-h-40 ${isDark ? 'bg-slate-950' : 'bg-slate-100'}`}>
                    {JSON.stringify(stepResults[selectedNode.nodeKey].output, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Version History & Rollback Modal */}
      {versionsOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className={`w-full max-w-lg rounded-2xl border shadow-xl max-h-[80vh] overflow-y-auto ${cardBg}`}>
            <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold flex items-center gap-1.5"><History className="w-4 h-4" /> Version History & Rollback</h3>
              <button type="button" onClick={() => setVersionsOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {versions.length === 0 ? (
                <p className="py-6 text-center text-slate-500">No snapshots recorded yet. Save the workflow to capture v1.</p>
              ) : (
                versions.map((v) => (
                  <div key={v.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold">v{v.version} — {v.changeSummary || 'Saved snapshot'}</div>
                      <div className="text-[11px] text-slate-500">{v.createdBy} · {new Date(v.createdAt).toLocaleString()}</div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await adminApiFetch(`/api/v1/automations/workflows/${workflowId}/versions/${v.version}/rollback`, { method: 'POST' }, sessionToken);
                          setVersionsOpen(false);
                          onToast(`Rolled back to v${v.version}.`, 'success');
                          await loadWorkflow();
                        } catch (err) {
                          onToast(err instanceof Error ? err.message : 'Rollback failed', 'error');
                        }
                      }}
                      className="px-2.5 py-1 rounded border border-blue-500/40 text-blue-600 hover:bg-blue-500/10"
                    >
                      Rollback
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
