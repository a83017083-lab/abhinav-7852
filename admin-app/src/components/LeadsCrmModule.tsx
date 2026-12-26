import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Download,
  GitMerge,
  LayoutGrid,
  List,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { adminApiFetch, getApiBaseUrl } from '../api';
import {
  LEAD_STAGES,
  formatShortDate,
  getLeadTemperature,
  leadTemperatureMeta,
  statusColorClass,
  type LeadNoteRecord,
  type LeadRecord,
  type LeadTemperature,
  type TeamDirectoryItem,
} from '../crmTypes';
import { ColumnVisibilityMenu, SavedFilterBar, TablePagination } from './DataTableKit';

const EMPTY_LEAD = {
  fullName: '',
  email: '',
  phone: '',
  companyName: '',
  website: '',
  industry: '',
  requiredService: '',
  budgetRange: '',
  projectDescription: '',
  source: 'manual',
  priority: 'medium' as LeadRecord['priority'],
  status: 'new',
  tags: '',
  notes: '',
  nextFollowUpAt: '',
  assignedToId: '',
  assignedToName: '',
};

export const LeadsCrmModule: React.FC<{ onDataChanged?: () => void }> = ({ onDataChanged }) => {
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [team, setTeam] = useState<TeamDirectoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [temperatureFilter, setTemperatureFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'name' | 'priority' | 'score'>('newest');
  const [density, setDensity] = useState<'comfortable' | 'compact'>('comfortable');
  const [page, setPage] = useState(1);
  const pageSize = 15;
  const [visibleCols, setVisibleCols] = useState<Record<string, boolean>>({
    phone: true,
    company: true,
    service: true,
    source: true,
    aiScore: true,
    temperature: true,
    stage: true,
    action: true,
    notes: false,
    created: true,
  });
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState('contacted');

  // Drag state
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);

  // Modals / Drawer
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [form, setForm] = useState(EMPTY_LEAD);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [activeLead, setActiveLead] = useState<LeadRecord | null>(null);
  const [leadHistory, setLeadHistory] = useState<LeadNoteRecord[]>([]);
  const [newNote, setNewNote] = useState('');
  const [qualifying, setQualifying] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [showImportModal, setShowImportModal] = useState(false);
  const [csvInput, setCsvInput] = useState('');

  const [mergeSourceId, setMergeSourceId] = useState<string | null>(null);
  const [mergeDuplicateId, setMergeDuplicateId] = useState('');

  const loadLeads = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApiFetch<{ leads: LeadRecord[] }>('/api/v1/leads');
      setLeads(data.leads);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load leads.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLeads();
    void adminApiFetch<{ members: TeamDirectoryItem[] }>('/api/v1/team-members/directory')
      .then((d) => setTeam(d.members || []))
      .catch(() => setTeam([]));
  }, []);

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 4000);
  };

  const openDetail = async (lead: LeadRecord) => {
    setActiveLead(lead);
    setLeadHistory([]);
    try {
      const detail = await adminApiFetch<{ lead: LeadRecord; history: LeadNoteRecord[] }>(
        `/api/v1/leads/${lead.id}`
      );
      setActiveLead(detail.lead);
      setLeadHistory(detail.history);
    } catch {
      // keep summary view
    }
  };

  const availableSources = useMemo(
    () => Array.from(new Set(leads.map((l) => l.source).filter(Boolean))).sort(),
    [leads]
  );

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = leads.filter((l) => {
      const temp = getLeadTemperature(l);
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && l.priority !== priorityFilter) return false;
      if (temperatureFilter !== 'all' && temp !== temperatureFilter) return false;
      if (sourceFilter !== 'all' && l.source !== sourceFilter) return false;
      if (dateFrom && l.createdAt.slice(0, 10) < dateFrom) return false;
      if (dateTo && l.createdAt.slice(0, 10) > dateTo) return false;
      if (q) {
        const hay = `${l.fullName} ${l.email} ${l.phone} ${l.companyName} ${l.leadCode} ${l.requiredService} ${temp} ${l.notes} ${l.aiQualification?.suggestedNextAction || ''} ${(l.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const prioRank: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.fullName.localeCompare(b.fullName);
      if (sortBy === 'priority') return (prioRank[a.priority] ?? 2) - (prioRank[b.priority] ?? 2);
      if (sortBy === 'score') return (b.aiQualification?.impactScore ?? -1) - (a.aiQualification?.impactScore ?? -1);
      if (sortBy === 'oldest') return Date.parse(a.createdAt) - Date.parse(b.createdAt);
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
  }, [leads, search, statusFilter, priorityFilter, temperatureFilter, sourceFilter, dateFrom, dateTo, sortBy]);

  const paginatedLeads = useMemo(
    () => filteredLeads.slice((page - 1) * pageSize, page * pageSize),
    [filteredLeads, page]
  );

  const handleMoveStage = async (leadId: string, nextStatus: string) => {
    const prev = leads.find((l) => l.id === leadId);
    if (!prev || prev.status === nextStatus) return;
    setLeads((curr) => curr.map((l) => (l.id === leadId ? { ...l, status: nextStatus } : l)));
    try {
      const res = await adminApiFetch<{ lead: LeadRecord }>(`/api/v1/leads/${leadId}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      setLeads((curr) => curr.map((l) => (l.id === leadId ? res.lead : l)));
      if (activeLead?.id === leadId) {
        setActiveLead(res.lead);
        void openDetail(res.lead);
      }
      flash(`Moved ${prev.fullName} to ${nextStatus.replace('_', ' ')}.`);
      onDataChanged?.();
    } catch (err) {
      setLeads((curr) => curr.map((l) => (l.id === leadId ? prev : l)));
      setError(err instanceof Error ? err.message : 'Failed to move lead stage.');
    }
  };

  const handleUpdateTemperature = async (lead: LeadRecord, nextTemp: LeadTemperature) => {
    const nextQual = {
      ...(lead.aiQualification || {}),
      temperature: nextTemp,
      reviewedByOwner: true,
    };
    setLeads((curr) => curr.map((l) => (l.id === lead.id ? { ...l, aiQualification: nextQual } : l)));
    if (activeLead?.id === lead.id) setActiveLead({ ...lead, aiQualification: nextQual });
    try {
      const res = await adminApiFetch<{ lead: LeadRecord }>(`/api/v1/leads/${lead.id}`, {
        method: 'PATCH',
        body: { aiQualification: nextQual },
      });
      setLeads((curr) => curr.map((l) => (l.id === lead.id ? res.lead : l)));
      if (activeLead?.id === lead.id) setActiveLead(res.lead);
      flash(`Updated ${lead.fullName} to ${leadTemperatureMeta(nextTemp).label}.`);
    } catch (err) {
      setLeads((curr) => curr.map((l) => (l.id === lead.id ? lead : l)));
      if (activeLead?.id === lead.id) setActiveLead(lead);
      setError(err instanceof Error ? err.message : 'Failed to update lead temperature.');
    }
  };

  const handleSaveLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const payload = {
      ...form,
      tags: form.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      nextFollowUpAt: form.nextFollowUpAt || null,
    };
    try {
      if (editingId) {
        const res = await adminApiFetch<{ lead: LeadRecord }>(`/api/v1/leads/${editingId}`, {
          method: 'PATCH',
          body: payload,
        });
        setLeads((curr) => curr.map((l) => (l.id === editingId ? res.lead : l)));
        if (activeLead?.id === editingId) setActiveLead(res.lead);
        flash('Lead updated.');
      } else {
        const res = await adminApiFetch<{ lead: LeadRecord }>('/api/v1/leads', {
          method: 'POST',
          body: payload,
        });
        setLeads((curr) => [res.lead, ...curr]);
        flash(`Created lead ${res.lead.leadCode}.`);
      }
      setShowCreateModal(false);
      setEditingId(null);
      setForm(EMPTY_LEAD);
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save lead.');
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLead || !newNote.trim()) return;
    try {
      const res = await adminApiFetch<{ note: LeadNoteRecord }>(`/api/v1/leads/${activeLead.id}/notes`, {
        method: 'POST',
        body: { body: newNote.trim(), kind: 'note' },
      });
      setLeadHistory((curr) => [res.note, ...curr]);
      setNewNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add note.');
    }
  };

  const handleQualifyLead = async () => {
    if (!activeLead) return;
    setQualifying(true);
    setError(null);
    try {
      const res = await adminApiFetch<{ lead: LeadRecord }>(`/api/v1/leads/${activeLead.id}/qualify`, {
        method: 'POST',
      });
      setActiveLead(res.lead);
      setLeads((curr) => curr.map((l) => (l.id === res.lead.id ? res.lead : l)));
      void openDetail(res.lead);
      flash('AI qualification draft generated for review.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI qualification unavailable.');
    } finally {
      setQualifying(false);
    }
  };

  const handleConvertToClient = async (lead: LeadRecord) => {
    setError(null);
    try {
      const res = await adminApiFetch<{ client: { clientCode: string; id: string }; alreadyConverted: boolean }>(
        `/api/v1/leads/${lead.id}/convert-to-client`,
        { method: 'POST' }
      );
      flash(
        res.alreadyConverted
          ? `Already linked to client ${res.client.clientCode}.`
          : `Converted to client ${res.client.clientCode} without duplication.`
      );
      await loadLeads();
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Conversion failed.');
    }
  };

  const handleDeleteLead = async (id: string) => {
    try {
      await adminApiFetch(`/api/v1/leads/${id}`, { method: 'DELETE' });
      setLeads((curr) => curr.filter((l) => l.id !== id));
      if (activeLead?.id === id) setActiveLead(null);
      setConfirmDeleteId(null);
      flash('Lead deleted.');
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleBulkUpdate = async () => {
    if (selectedIds.length === 0) return;
    try {
      const res = await adminApiFetch<{ updatedCount: number }>('/api/v1/leads/bulk-update', {
        method: 'POST',
        body: { ids: selectedIds, status: bulkStatus },
      });
      setSelectedIds([]);
      await loadLeads();
      flash(`Updated ${res.updatedCount} lead(s) to ${bulkStatus.replace('_', ' ')}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk update failed.');
    }
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await adminApiFetch<{ importedCount: number; errors: string[] }>('/api/v1/leads/import', {
        method: 'POST',
        body: { csvText: csvInput },
      });
      setShowImportModal(false);
      setCsvInput('');
      await loadLeads();
      flash(`Imported ${res.importedCount} lead(s).${res.errors.length ? ` (${res.errors.length} skipped)` : ''}`);
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV import failed.');
    }
  };

  const handleMerge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mergeSourceId || !mergeDuplicateId) return;
    try {
      await adminApiFetch(`/api/v1/leads/${mergeSourceId}/merge`, {
        method: 'POST',
        body: { duplicateId: mergeDuplicateId },
      });
      setMergeSourceId(null);
      setMergeDuplicateId('');
      await loadLeads();
      flash('Duplicate lead merged cleanly.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Merge failed.');
    }
  };

  const openEditLead = (lead: LeadRecord) => {
    setEditingId(lead.id);
    setForm({
      fullName: lead.fullName,
      email: lead.email,
      phone: lead.phone || '',
      companyName: lead.companyName || '',
      website: lead.website || '',
      industry: lead.industry || '',
      requiredService: lead.requiredService || '',
      budgetRange: lead.budgetRange || '',
      projectDescription: lead.projectDescription || '',
      source: lead.source || 'manual',
      priority: lead.priority || 'medium',
      status: lead.status || 'new',
      tags: (lead.tags || []).join(', '),
      notes: lead.notes || '',
      nextFollowUpAt: lead.nextFollowUpAt ? lead.nextFollowUpAt.slice(0, 10) : '',
      assignedToId: lead.assignedToId || '',
      assignedToName: lead.assignedToName || '',
    });
    setShowCreateModal(true);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent)] font-semibold">
            Priority #1 CRM Module
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] mt-0.5">
            Lead Management
          </h2>
          <p className="text-sm text-[var(--ink-muted)] mt-0.5">
            Drag leads across 9 pipeline stages, import/export CSV, merge duplicates, qualify with AI, and convert to clients.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`${getApiBaseUrl()}/api/v1/leads/export`}
            className="crm-btn-secondary"
            download
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </a>
          <button type="button" onClick={() => setShowImportModal(true)} className="crm-btn-secondary">
            <Upload className="w-3.5 h-3.5" /> Import CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setForm(EMPTY_LEAD);
              setShowCreateModal(true);
            }}
            className="crm-btn-primary"
          >
            <Plus className="w-3.5 h-3.5" /> Add Lead
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 dark:border-emerald-800 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800 px-4 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-300 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Filter & View Bar */}
      <div className="crm-card p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search name, email, company, service, tag, ID..."
              className="crm-input crm-input-sm pl-9"
            />
          </div>
          <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="crm-input crm-input-sm w-auto min-w-[128px]">
            <option value="all">All Stages</option>
            {LEAD_STAGES.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
          <select value={temperatureFilter} onChange={(e) => { setTemperatureFilter(e.target.value); setPage(1); }} className="crm-input crm-input-sm w-auto min-w-[132px]">
            <option value="all">All Temps</option>
            <option value="hot">Hot Lead</option>
            <option value="warm">Warm Lead</option>
            <option value="cold">Cold Lead</option>
          </select>
          <select value={priorityFilter} onChange={(e) => { setPriorityFilter(e.target.value); setPage(1); }} className="crm-input crm-input-sm w-auto min-w-[124px]">
            <option value="all">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <select value={sourceFilter} onChange={(e) => { setSourceFilter(e.target.value); setPage(1); }} className="crm-input crm-input-sm w-auto min-w-[124px]">
            <option value="all">All Sources</option>
            {availableSources.map((src) => (
              <option key={src} value={src}>{src.replace(/_/g, ' ')}</option>
            ))}
          </select>
          <input type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} className="crm-input crm-input-sm w-auto min-w-[134px]" title="From date" />
          <input type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} className="crm-input crm-input-sm w-auto min-w-[134px]" title="To date" />
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'name' | 'priority' | 'score')} className="crm-input crm-input-sm w-auto min-w-[132px]">
            <option value="newest">Sort: Newest</option>
            <option value="oldest">Sort: Oldest</option>
            <option value="score">Sort: AI Score</option>
            <option value="priority">Sort: Priority</option>
            <option value="name">Sort: Name</option>
          </select>
          {viewMode === 'list' && (
            <>
              <ColumnVisibilityMenu
                columns={[
                  { key: 'phone', label: 'Phone' },
                  { key: 'company', label: 'Company' },
                  { key: 'service', label: 'Service Interest' },
                  { key: 'source', label: 'Lead Source' },
                  { key: 'aiScore', label: 'AI Score' },
                  { key: 'temperature', label: 'Temperature' },
                  { key: 'stage', label: 'Status' },
                  { key: 'action', label: 'Recommended Action' },
                  { key: 'notes', label: 'Notes' },
                  { key: 'created', label: 'Created Date' },
                ]}
                visible={visibleCols}
                onToggle={(k) => setVisibleCols((prev) => ({ ...prev, [k]: prev[k] === false }))}
              />
              <button
                type="button"
                onClick={() => setDensity((d) => (d === 'compact' ? 'comfortable' : 'compact'))}
                className="crm-btn-secondary crm-btn-sm"
              >
                {density === 'compact' ? 'Compact' : 'Normal'}
              </button>
            </>
          )}
          <div className="h-[2.125rem] inline-flex items-center rounded-lg border border-[var(--border-subtle)] p-0.5 bg-[var(--bg-page)]">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`h-full px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                viewMode === 'kanban' ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-sm' : 'text-[var(--ink-muted)]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Pipeline
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`h-full px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                viewMode === 'list' ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-sm' : 'text-[var(--ink-muted)]'
              }`}
            >
              <List className="w-3.5 h-3.5" /> List
            </button>
          </div>
        </div>
        <SavedFilterBar
          moduleKey="leads"
          currentValues={{ search, statusFilter, priorityFilter, temperatureFilter, sourceFilter, dateFrom, dateTo, sortBy }}
          onApplyPreset={(vals) => {
            setSearch(vals.search || '');
            setStatusFilter(vals.statusFilter || 'all');
            setPriorityFilter(vals.priorityFilter || 'all');
            setTemperatureFilter(vals.temperatureFilter || 'all');
            setSourceFilter(vals.sourceFilter || 'all');
            setDateFrom(vals.dateFrom || '');
            setDateTo(vals.dateTo || '');
            setSortBy((vals.sortBy as typeof sortBy) || 'newest');
            setPage(1);
          }}
          onReset={() => {
            setSearch('');
            setStatusFilter('all');
            setPriorityFilter('all');
            setTemperatureFilter('all');
            setSourceFilter('all');
            setDateFrom('');
            setDateTo('');
            setSortBy('newest');
            setPage(1);
          }}
        />
      </div>

      {/* Bulk Update Bar */}
      {selectedIds.length > 0 && (
        <div className="crm-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-[var(--accent)] bg-[var(--accent-soft)]">
          <span className="text-xs font-semibold text-[var(--ink-primary)]">
            {selectedIds.length} lead(s) selected
          </span>
          <div className="flex items-center gap-2">
            <select value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)} className="crm-input crm-input-sm w-auto min-w-[140px]">
              {LEAD_STAGES.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
            <button type="button" onClick={() => void handleBulkUpdate()} className="crm-btn-primary crm-btn-sm">
              Update Stage
            </button>
            <button type="button" onClick={() => setSelectedIds([])} className="crm-btn-secondary crm-btn-sm">
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Main View */}
      {loading ? (
        <div className="crm-card p-10 text-center text-sm text-[var(--ink-muted)]">Loading leads pipeline...</div>
      ) : viewMode === 'kanban' ? (
        <div className="overflow-x-auto pb-4">
          <div className="flex gap-3.5 min-w-max">
            {LEAD_STAGES.map((stage) => {
              const items = filteredLeads.filter((l) => l.status === stage.id);
              const isOver = dragOverStage === stage.id;
              return (
                <div
                  key={stage.id}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverStage(stage.id);
                  }}
                  onDragLeave={() => setDragOverStage(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverStage(null);
                    const id = e.dataTransfer.getData('text/plain') || draggingId;
                    if (id) void handleMoveStage(id, stage.id);
                    setDraggingId(null);
                  }}
                  className={`w-[260px] rounded-xl border p-3 flex flex-col max-h-[68vh] transition-colors ${
                    isOver
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/60'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3 px-0.5">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: stage.color }} />
                      <h3 className="text-xs font-bold text-[var(--ink-primary)]">{stage.label}</h3>
                    </div>
                    <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--ink-muted)]">
                      {items.length}
                    </span>
                  </div>

                  <div className="space-y-2.5 overflow-y-auto pr-0.5 flex-1">
                    {items.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-[var(--border-subtle)] py-6 text-center text-[11px] text-[var(--ink-muted)]">
                        Drop lead here
                      </div>
                    ) : (
                      items.map((lead) => {
                        const temp = getLeadTemperature(lead);
                        const meta = leadTemperatureMeta(temp);
                        const score = lead.aiQualification?.impactScore;
                        return (
                          <div
                            key={lead.id}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData('text/plain', lead.id);
                              setDraggingId(lead.id);
                            }}
                            onClick={() => void openDetail(lead)}
                            className="crm-card p-3 cursor-pointer hover:border-[var(--accent)] transition-colors space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-bold text-[var(--ink-primary)] leading-snug">
                                {lead.fullName}
                              </p>
                              <span className={`font-mono text-[10px] uppercase font-bold inline-flex items-center gap-1 shrink-0 ${meta.textClass}`}>
                                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: meta.dotColor }} />
                                {meta.shortLabel}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[11px] gap-2">
                              <span className="text-[var(--ink-secondary)] truncate">{lead.companyName || lead.email}</span>
                              {typeof score === 'number' && (
                                <span className="font-mono text-[10px] font-bold tabular-nums text-[var(--ink-primary)] shrink-0">
                                  {score}/100
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[var(--ink-muted)] truncate">
                              {lead.requiredService || lead.email}
                            </p>
                            {lead.aiQualification?.suggestedNextAction && (
                              <p className="text-[10px] text-[var(--accent)] font-medium line-clamp-1">
                                Next: {lead.aiQualification.suggestedNextAction}
                              </p>
                            )}
                            <div className="flex items-center justify-between pt-1.5 border-t border-[var(--border-subtle)] text-[10px] font-mono text-[var(--ink-muted)]">
                              <span>{lead.leadCode}</span>
                              <span>{formatShortDate(lead.createdAt)}</span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="crm-card overflow-hidden">
          {filteredLeads.length === 0 ? (
            <div className="p-12 text-center text-sm text-[var(--ink-muted)]">
              No leads match your current filter. Click &ldquo;Add Lead&rdquo; or submit via your portfolio contact form.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--bg-page)] border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
                  <tr>
                    <th className={`${density === 'compact' ? 'p-2' : 'p-3'} w-8`}>
                      <input
                        type="checkbox"
                        checked={selectedIds.length === paginatedLeads.length && paginatedLeads.length > 0}
                        onChange={(e) =>
                          setSelectedIds(e.target.checked ? paginatedLeads.map((l) => l.id) : [])
                        }
                      />
                    </th>
                    <th className={`${density === 'compact' ? 'p-2' : 'p-3'} font-bold`}>Name / Email</th>
                    {visibleCols.phone !== false && <th className={`${density === 'compact' ? 'p-2' : 'p-3'} font-bold`}>Phone</th>}
                    {visibleCols.company !== false && <th className={`${density === 'compact' ? 'p-2' : 'p-3'} font-bold`}>Company</th>}
                    {visibleCols.service !== false && <th className={`${density === 'compact' ? 'p-2' : 'p-3'} font-bold`}>Service Interest</th>}
                    {visibleCols.source !== false && <th className={`${density === 'compact' ? 'p-2' : 'p-3'} font-bold`}>Source</th>}
                    {visibleCols.aiScore !== false && <th className={`${density === 'compact' ? 'p-2' : 'p-3'} font-bold`}>AI Score</th>}
                    {visibleCols.temperature !== false && <th className={`${density === 'compact' ? 'p-2' : 'p-3'} font-bold`}>Temp</th>}
                    {visibleCols.stage !== false && <th className={`${density === 'compact' ? 'p-2' : 'p-3'} font-bold`}>Status</th>}
                    {visibleCols.action !== false && <th className={`${density === 'compact' ? 'p-2' : 'p-3'} font-bold`}>Recommended Action</th>}
                    {visibleCols.notes === true && <th className={`${density === 'compact' ? 'p-2' : 'p-3'} font-bold`}>Notes</th>}
                    {visibleCols.created !== false && <th className={`${density === 'compact' ? 'p-2' : 'p-3'} font-bold`}>Created</th>}
                    <th className={`${density === 'compact' ? 'p-2' : 'p-3'} font-bold text-right`}>Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {paginatedLeads.map((lead) => {
                    const temp = getLeadTemperature(lead);
                    const meta = leadTemperatureMeta(temp);
                    const score = lead.aiQualification?.impactScore;
                    return (
                    <tr key={lead.id} className="hover:bg-[var(--bg-page)]">
                      <td className={density === 'compact' ? 'p-2' : 'p-3'}>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(lead.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, lead.id] : prev.filter((id) => id !== lead.id)
                            )
                          }
                        />
                      </td>
                      <td className={`${density === 'compact' ? 'p-2' : 'p-3'} cursor-pointer whitespace-nowrap`} onClick={() => void openDetail(lead)}>
                        <p className="font-bold text-[var(--ink-primary)]">{lead.fullName}</p>
                        <p className="text-[11px] text-[var(--ink-muted)]">{lead.email}</p>
                      </td>
                      {visibleCols.phone !== false && (
                        <td className={`${density === 'compact' ? 'p-2' : 'p-3'} font-mono text-[11px] whitespace-nowrap text-[var(--ink-secondary)]`}>
                          {lead.phone || '—'}
                        </td>
                      )}
                      {visibleCols.company !== false && (
                        <td className={`${density === 'compact' ? 'p-2' : 'p-3'} text-[var(--ink-secondary)]`}>
                          {lead.companyName || '—'}
                        </td>
                      )}
                      {visibleCols.service !== false && (
                        <td className={`${density === 'compact' ? 'p-2' : 'p-3'} text-[var(--ink-secondary)] max-w-[180px] truncate`}>
                          {lead.requiredService || '—'}
                        </td>
                      )}
                      {visibleCols.source !== false && (
                        <td className={`${density === 'compact' ? 'p-2' : 'p-3'} text-[var(--ink-muted)] whitespace-nowrap`}>{lead.source.replace(/_/g, ' ')}</td>
                      )}
                      {visibleCols.aiScore !== false && (
                        <td className={`${density === 'compact' ? 'p-2' : 'p-3'} font-mono font-bold tabular-nums text-[var(--ink-primary)] whitespace-nowrap`}>
                          {typeof score === 'number' ? `${score}/100` : '—'}
                        </td>
                      )}
                      {visibleCols.temperature !== false && (
                        <td className={`${density === 'compact' ? 'p-2' : 'p-3'} whitespace-nowrap`}>
                          <span className={`inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase ${meta.textClass}`}>
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: meta.dotColor }} />
                            {meta.label}
                          </span>
                        </td>
                      )}
                      {visibleCols.stage !== false && (
                        <td className={density === 'compact' ? 'p-2' : 'p-3'}>
                          <select
                            value={lead.status}
                            onChange={(e) => void handleMoveStage(lead.id, e.target.value)}
                            className="crm-input crm-input-sm w-auto min-w-[122px]"
                          >
                            {LEAD_STAGES.map((s) => (
                              <option key={s.id} value={s.id}>{s.label}</option>
                            ))}
                          </select>
                        </td>
                      )}
                      {visibleCols.action !== false && (
                        <td className={`${density === 'compact' ? 'p-2' : 'p-3'} text-[11px] text-[var(--ink-secondary)] max-w-[200px] truncate`} title={lead.aiQualification?.suggestedNextAction || ''}>
                          {lead.aiQualification?.suggestedNextAction || '—'}
                        </td>
                      )}
                      {visibleCols.notes === true && (
                        <td className={`${density === 'compact' ? 'p-2' : 'p-3'} text-[11px] text-[var(--ink-muted)] max-w-[180px] truncate`} title={lead.notes || ''}>
                          {lead.notes || '—'}
                        </td>
                      )}
                      {visibleCols.created !== false && (
                        <td className={`${density === 'compact' ? 'p-2' : 'p-3'} font-mono text-[11px] tabular-nums whitespace-nowrap text-[var(--ink-muted)]`}>
                          {formatShortDate(lead.createdAt)}
                        </td>
                      )}
                      <td className={`${density === 'compact' ? 'p-2' : 'p-3'} text-right whitespace-nowrap`}>
                        <button
                          type="button"
                          onClick={() => openEditLead(lead)}
                          className="text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--accent)] mr-2.5 cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void openDetail(lead)}
                          className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
              <TablePagination
                page={page}
                pageSize={pageSize}
                total={filteredLeads.length}
                onPageChange={setPage}
              />
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Lead Modal */}
      {showCreateModal && (
        <div className="crm-backdrop-fade fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <form onSubmit={handleSaveLead} className="crm-card crm-modal-enter max-w-2xl w-full max-h-[88dvh] overflow-y-auto my-4 sm:my-auto p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h3 className="text-lg font-bold text-[var(--ink-primary)]">
                {editingId ? 'Edit Lead' : 'Create New Lead'}
              </h3>
              <button type="button" onClick={() => setShowCreateModal(false)}>
                <X className="w-5 h-5 text-[var(--ink-muted)]" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
              <div className="min-w-0">
                <label className="crm-label">Full Name *</label>
                <input required className="crm-input" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
              </div>
              <div className="min-w-0">
                <label className="crm-label">Email *</label>
                <input required type="email" className="crm-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div className="min-w-0">
                <label className="crm-label">Phone</label>
                <input className="crm-input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div className="min-w-0">
                <label className="crm-label">Company</label>
                <input className="crm-input" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
              </div>
              <div className="min-w-0">
                <label className="crm-label">Website</label>
                <input className="crm-input" placeholder="https://" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
              </div>
              <div className="min-w-0">
                <label className="crm-label">Industry</label>
                <input className="crm-input" value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} />
              </div>
              <div className="min-w-0">
                <label className="crm-label">Required Service</label>
                <input className="crm-input" placeholder="e.g. AI Agent, Custom Web App" value={form.requiredService} onChange={(e) => setForm({ ...form, requiredService: e.target.value })} />
              </div>
              <div className="min-w-0">
                <label className="crm-label">Budget Range</label>
                <input className="crm-input" placeholder="e.g. ₹50k – ₹1L" value={form.budgetRange} onChange={(e) => setForm({ ...form, budgetRange: e.target.value })} />
              </div>
              <div className="min-w-0">
                <label className="crm-label">Stage</label>
                <select className="crm-input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  {LEAD_STAGES.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
              </div>
              <div className="min-w-0">
                <label className="crm-label">Priority</label>
                <select className="crm-input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as LeadRecord['priority'] })}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <div className="min-w-0">
                <label className="crm-label">Source</label>
                <input className="crm-input" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} />
              </div>
              <div className="min-w-0">
                <label className="crm-label">Next Follow-Up</label>
                <input type="date" className="crm-input" value={form.nextFollowUpAt} onChange={(e) => setForm({ ...form, nextFollowUpAt: e.target.value })} />
              </div>
              <div className="min-w-0">
                <label className="crm-label">Assigned To</label>
                <select
                  className="crm-input"
                  value={form.assignedToId}
                  onChange={(e) => {
                    const member = team.find((m) => m.id === e.target.value);
                    setForm({ ...form, assignedToId: e.target.value, assignedToName: member?.fullName || '' });
                  }}
                >
                  <option value="">Unassigned</option>
                  {team.map((m) => (
                    <option key={m.id} value={m.id}>{m.fullName}</option>
                  ))}
                </select>
              </div>
              <div className="min-w-0">
                <label className="crm-label">Tags (comma separated)</label>
                <input className="crm-input" placeholder="whatsapp, inbound, hot" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} />
              </div>
              <div className="sm:col-span-2 min-w-0">
                <label className="crm-label">Project Description</label>
                <textarea rows={3} className="crm-input" value={form.projectDescription} onChange={(e) => setForm({ ...form, projectDescription: e.target.value })} />
              </div>
              <div className="sm:col-span-2 min-w-0">
                <label className="crm-label">Private Notes</label>
                <textarea rows={2} className="crm-input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
              <button type="button" onClick={() => setShowCreateModal(false)} className="crm-btn-secondary">
                Cancel
              </button>
              <button type="submit" className="crm-btn-primary">
                {editingId ? 'Save Changes' : 'Create Lead'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CSV Import Modal */}
      {showImportModal && (
        <div className="crm-backdrop-fade fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <form onSubmit={handleImportCsv} className="crm-card crm-modal-enter max-w-xl w-full max-h-[88dvh] overflow-y-auto my-4 sm:my-auto p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[var(--ink-primary)]">Import Leads from CSV</h3>
              <button type="button" onClick={() => setShowImportModal(false)}><X className="w-5 h-5 text-[var(--ink-muted)]" /></button>
            </div>
            <p className="text-xs text-[var(--ink-muted)]">
              Required headers: <code className="font-mono">fullName,email</code>. Optional: <code className="font-mono">phone,companyName,requiredService,budgetRange,priority,status,tags,notes</code>.
            </p>
            <textarea
              required
              rows={8}
              value={csvInput}
              onChange={(e) => setCsvInput(e.target.value)}
              placeholder={'fullName,email,companyName,requiredService,priority\nRiya Sharma,riya@example.com,Acme Corp,AI Agent,high'}
              className="crm-input font-mono text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowImportModal(false)} className="crm-btn-secondary">Cancel</button>
              <button type="submit" className="crm-btn-primary">Import Leads</button>
            </div>
          </form>
        </div>
      )}

      {/* Merge Duplicate Modal */}
      {mergeSourceId && (
        <div className="crm-backdrop-fade fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <form onSubmit={handleMerge} className="crm-card crm-modal-enter max-w-md w-full max-h-[88dvh] overflow-y-auto my-4 sm:my-auto p-5 sm:p-6 space-y-4">
            <h3 className="text-lg font-bold text-[var(--ink-primary)]">Merge Duplicate Lead</h3>
            <p className="text-xs text-[var(--ink-muted)]">
              Select the duplicate lead to merge into the current lead. Tags, missing contact fields, and notes are combined, and the duplicate is archived.
            </p>
            <select required className="crm-input" value={mergeDuplicateId} onChange={(e) => setMergeDuplicateId(e.target.value)}>
              <option value="">Choose duplicate lead...</option>
              {leads
                .filter((l) => l.id !== mergeSourceId)
                .map((l) => (
                  <option key={l.id} value={l.id}>{l.fullName} — {l.email} ({l.leadCode})</option>
                ))}
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setMergeSourceId(null)} className="crm-btn-secondary">Cancel</button>
              <button type="submit" className="crm-btn-primary">Merge Records</button>
            </div>
          </form>
        </div>
      )}

      {/* Lead Detail Drawer */}
      {activeLead && (
        <div className="fixed inset-0 z-40 bg-slate-900/35 flex justify-end">
          <div className="w-full max-w-xl bg-[var(--bg-surface)] h-full shadow-2xl border-l border-[var(--border-subtle)] flex flex-col">
            <div className="p-5 border-b border-[var(--border-subtle)] flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[11px] text-[var(--accent)] font-semibold">{activeLead.leadCode}</p>
                <h3 className="text-xl font-bold text-[var(--ink-primary)]">{activeLead.fullName}</h3>
                <p className="text-xs text-[var(--ink-muted)]">
                  {activeLead.email} {activeLead.companyName ? `· ${activeLead.companyName}` : ''}
                </p>
              </div>
              <button type="button" onClick={() => setActiveLead(null)}>
                <X className="w-5 h-5 text-[var(--ink-muted)]" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => openEditLead(activeLead)} className="crm-btn-secondary text-xs">
                  Edit Details
                </button>
                <button type="button" onClick={() => void handleConvertToClient(activeLead)} className="crm-btn-primary text-xs">
                  <UserCheck className="w-3.5 h-3.5" />
                  {activeLead.convertedClientId ? 'Linked Client' : 'Convert to Client'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMergeSourceId(activeLead.id);
                    setMergeDuplicateId('');
                  }}
                  className="crm-btn-secondary text-xs"
                >
                  <GitMerge className="w-3.5 h-3.5" /> Merge
                </button>
                {confirmDeleteId === activeLead.id ? (
                  <button
                    type="button"
                    onClick={() => void handleDeleteLead(activeLead.id)}
                    className="rounded-lg bg-rose-600 text-white px-3 py-1.5 text-xs font-semibold"
                  >
                    Confirm Delete
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(activeLead.id)}
                    className="crm-btn-secondary text-xs text-rose-600 border-rose-200 hover:bg-rose-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                )}
              </div>

              {/* All 12 CRM Lead Fields */}
              <div className="grid grid-cols-2 gap-3.5 text-xs border-y border-[var(--border-subtle)] py-4 items-end">
                <div className="min-w-0">
                  <span className="crm-label">1. Name</span>
                  <p className="text-[var(--ink-primary)] font-bold">{activeLead.fullName}</p>
                </div>
                <div className="min-w-0">
                  <span className="crm-label">2. Email</span>
                  <p className="text-[var(--ink-primary)] truncate">{activeLead.email}</p>
                </div>
                <div className="min-w-0">
                  <span className="crm-label">3. Phone</span>
                  <p className="text-[var(--ink-primary)] font-mono">{activeLead.phone || '—'}</p>
                </div>
                <div className="min-w-0">
                  <span className="crm-label">4. Company</span>
                  <p className="text-[var(--ink-primary)] font-medium">{activeLead.companyName || '—'}</p>
                </div>
                <div className="min-w-0">
                  <span className="crm-label">5. Service Interest</span>
                  <p className="text-[var(--ink-primary)] font-medium">{activeLead.requiredService || '—'}</p>
                </div>
                <div className="min-w-0">
                  <span className="crm-label">6. Lead Source</span>
                  <p className="text-[var(--ink-primary)]">{activeLead.source.replace(/_/g, ' ')}</p>
                </div>
                <div className="min-w-0">
                  <span className="crm-label">7. AI Score</span>
                  <p className="text-[var(--ink-primary)] font-mono font-bold tabular-nums">
                    {typeof activeLead.aiQualification?.impactScore === 'number'
                      ? `${activeLead.aiQualification.impactScore}/100`
                      : '—'}
                    {activeLead.aiQualification?.scoringSource && (
                      <span className="text-[10px] font-normal text-[var(--ink-muted)] ml-1.5">
                        ({activeLead.aiQualification.scoringSource === 'gemini_ai' ? 'Gemini AI' : 'Intake Rule'})
                      </span>
                    )}
                  </p>
                </div>
                <div className="min-w-0">
                  <span className="crm-label">8. Lead Temperature</span>
                  <select
                    value={getLeadTemperature(activeLead)}
                    onChange={(e) => void handleUpdateTemperature(activeLead, e.target.value as LeadTemperature)}
                    className={`crm-input crm-input-sm font-bold ${leadTemperatureMeta(getLeadTemperature(activeLead)).textClass}`}
                  >
                    <option value="hot">Hot Lead</option>
                    <option value="warm">Warm Lead</option>
                    <option value="cold">Cold Lead</option>
                  </select>
                </div>
                <div className="min-w-0">
                  <span className="crm-label">9. Status</span>
                  <select
                    value={activeLead.status}
                    onChange={(e) => void handleMoveStage(activeLead.id, e.target.value)}
                    className="crm-input crm-input-sm"
                  >
                    {LEAD_STAGES.map((s) => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                </div>
                <div className="min-w-0">
                  <span className="crm-label">Priority / Budget</span>
                  <p className="text-[var(--ink-primary)]">
                    <span className={`font-mono font-bold uppercase ${statusColorClass(activeLead.priority)}`}>{activeLead.priority}</span>
                    {activeLead.budgetRange ? ` · ${activeLead.budgetRange}` : ''}
                  </p>
                </div>
                <div className="col-span-2 min-w-0">
                  <span className="crm-label">10. Recommended Action</span>
                  <p className="text-[var(--ink-primary)] font-medium rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2">
                    {activeLead.aiQualification?.suggestedNextAction || 'Run AI qualification or set next action.'}
                  </p>
                </div>
                <div className="col-span-2 min-w-0">
                  <span className="crm-label">11. Notes</span>
                  <p className="text-[var(--ink-secondary)] whitespace-pre-wrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2">
                    {activeLead.notes || 'No notes saved yet.'}
                  </p>
                </div>
                <div className="min-w-0">
                  <span className="crm-label">12. Created Date</span>
                  <p className="text-[var(--ink-primary)] font-mono">{formatShortDate(activeLead.createdAt)}</p>
                </div>
                <div className="min-w-0">
                  <span className="crm-label">Assigned To</span>
                  <select
                    className="crm-input crm-input-sm"
                    value={activeLead.assignedToId || ''}
                    onChange={async (e) => {
                      const nextId = e.target.value || null;
                      const member = team.find((m) => m.id === e.target.value);
                      const nextName = member?.fullName || '';
                      const res = await adminApiFetch<{ lead: LeadRecord }>(`/api/v1/leads/${activeLead.id}`, {
                        method: 'PATCH',
                        body: { assignedToId: nextId, assignedToName: nextName },
                      });
                      setLeads((curr) => curr.map((l) => (l.id === activeLead.id ? res.lead : l)));
                      setActiveLead(res.lead);
                      flash(nextName ? `Assigned to ${nextName}.` : 'Lead unassigned.');
                    }}
                  >
                    <option value="">Unassigned</option>
                    {team.map((m) => (
                      <option key={m.id} value={m.id}>{m.fullName}</option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2 min-w-0">
                  <span className="crm-label">Next Follow-Up</span>
                  <p className="text-[var(--ink-primary)] font-mono">{formatShortDate(activeLead.nextFollowUpAt)}</p>
                </div>
              </div>

              {/* Project Brief */}
              <div>
                <h4 className="crm-label mb-1.5">Project Description</h4>
                <p className="text-sm text-[var(--ink-secondary)] whitespace-pre-wrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
                  {activeLead.projectDescription || 'No description provided.'}
                </p>
              </div>

              {/* AI Lead Qualification (Reviewable) */}
              <div className="rounded-xl border border-violet-200 dark:border-violet-800/60 bg-[var(--accent-purple-soft)] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-[var(--accent-purple)] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> AI Lead Qualification (Draft — Review Required)
                  </h4>
                  <button
                    type="button"
                    disabled={qualifying}
                    onClick={() => void handleQualifyLead()}
                    className="rounded-md bg-[var(--accent-purple)] text-white px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50"
                  >
                    {qualifying ? 'Analyzing...' : 'Run Qualification'}
                  </button>
                </div>
                {activeLead.aiQualification ? (
                  <div className="text-xs space-y-1.5 text-[var(--ink-primary)]">
                    {activeLead.aiQualification.summary && <p>{activeLead.aiQualification.summary}</p>}
                    <p className="text-[11px] text-[var(--ink-secondary)]">
                      Category: <strong>{activeLead.aiQualification.category || '—'}</strong> · Impact:{' '}
                      <strong className="font-mono">{activeLead.aiQualification.impactScore ?? '—'}/100</strong>
                    </p>
                    {activeLead.aiQualification.suggestedNextAction && (
                      <p className="text-[11px] flex items-center gap-1 text-[var(--accent-purple)] font-medium">
                        <ArrowRight className="w-3 h-3" /> {activeLead.aiQualification.suggestedNextAction}
                      </p>
                    )}
                    <p className="text-[10px] text-[var(--ink-muted)]">
                      AI never sends proposals or makes financial commitments automatically.
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-[var(--ink-muted)]">
                    Click &ldquo;Run Qualification&rdquo; to generate an editable summary and suggested next action using your server-side AI provider.
                  </p>
                )}
              </div>

              {/* Add Note & Complete History */}
              <div className="space-y-3">
                <h4 className="crm-label">Activity History & Notes</h4>
                <form onSubmit={handleAddNote} className="flex items-center gap-2">
                  <input
                    className="crm-input crm-input-sm flex-1"
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="Log a call summary, note, or next step..."
                  />
                  <button type="submit" className="crm-btn-primary crm-btn-sm shrink-0">
                    Add Note
                  </button>
                </form>
                <div className="space-y-2">
                  {leadHistory.length === 0 ? (
                    <p className="text-xs text-[var(--ink-muted)]">No history entries yet.</p>
                  ) : (
                    leadHistory.map((h) => (
                      <div key={h.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs">
                        <p className="text-[var(--ink-primary)]">{h.body}</p>
                        <p className="font-mono text-[10px] text-[var(--ink-muted)] mt-1">
                          {h.author} · {h.kind.replace('_', ' ')} · {formatShortDate(h.createdAt)}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
