import React, { useState } from 'react';
import { Bookmark, ChevronLeft, ChevronRight, Columns3, RotateCcw, SlidersHorizontal, Trash2 } from 'lucide-react';

export interface SavedFilterPreset {
  id: string;
  name: string;
  values: Record<string, string>;
}

const FILTERS_STORAGE_PREFIX = 'abhinav_crm_saved_filters_';

export function loadSavedPresets(moduleKey: string): SavedFilterPreset[] {
  try {
    const raw = window.localStorage.getItem(`${FILTERS_STORAGE_PREFIX}${moduleKey}`);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function savePresets(moduleKey: string, presets: SavedFilterPreset[]): void {
  try {
    window.localStorage.setItem(`${FILTERS_STORAGE_PREFIX}${moduleKey}`, JSON.stringify(presets));
  } catch {
    // ignore
  }
}

export const SavedFilterBar: React.FC<{
  moduleKey: string;
  currentValues: Record<string, string>;
  onApplyPreset: (values: Record<string, string>) => void;
  onReset: () => void;
}> = ({ moduleKey, currentValues, onApplyPreset, onReset }) => {
  const [presets, setPresets] = useState<SavedFilterPreset[]>(() => loadSavedPresets(moduleKey));
  const [naming, setNaming] = useState(false);
  const [presetName, setPresetName] = useState('');

  const addPreset = () => {
    const clean = presetName.trim();
    if (!clean) return;
    const next: SavedFilterPreset[] = [
      ...presets,
      { id: `${Date.now()}`, name: clean, values: { ...currentValues } },
    ].slice(-8);
    setPresets(next);
    savePresets(moduleKey, next);
    setPresetName('');
    setNaming(false);
  };

  const removePreset = (id: string) => {
    const next = presets.filter((p) => p.id !== id);
    setPresets(next);
    savePresets(moduleKey, next);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px] pt-2 border-t border-[var(--border-subtle)]">
      <span className="inline-flex items-center gap-1 text-[var(--ink-muted)] font-mono uppercase">
        <SlidersHorizontal className="w-3 h-3" /> Presets:
      </span>
      {presets.map((p) => (
        <span key={p.id} className="inline-flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] overflow-hidden">
          <button
            type="button"
            onClick={() => onApplyPreset(p.values)}
            className="px-2 py-0.5 text-[var(--ink-primary)] hover:bg-[var(--accent-soft)] cursor-pointer"
          >
            {p.name}
          </button>
          <button
            type="button"
            onClick={() => removePreset(p.id)}
            title="Remove preset"
            className="px-1.5 py-0.5 text-[var(--ink-muted)] hover:text-rose-500 border-l border-[var(--border-subtle)] cursor-pointer"
          >
            <Trash2 className="w-2.5 h-2.5" />
          </button>
        </span>
      ))}
      {naming ? (
        <div className="inline-flex items-center gap-1">
          <input
            type="text"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addPreset()}
            placeholder="Preset name..."
            className="crm-input py-0.5 px-2 text-[11px] w-32"
          />
          <button type="button" onClick={addPreset} className="crm-btn-primary py-0.5 px-2 text-[11px]">
            Save
          </button>
          <button type="button" onClick={() => setNaming(false)} className="text-[var(--ink-muted)] px-1 cursor-pointer">
            Cancel
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setNaming(true)}
          className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline cursor-pointer"
        >
          <Bookmark className="w-3 h-3" /> Save Filter
        </button>
      )}
      <button
        type="button"
        onClick={onReset}
        className="ml-auto inline-flex items-center gap-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
      >
        <RotateCcw className="w-3 h-3" /> Clear Filters
      </button>
    </div>
  );
};

export const ColumnVisibilityMenu: React.FC<{
  columns: Array<{ key: string; label: string }>;
  visible: Record<string, boolean>;
  onToggle: (key: string) => void;
}> = ({ columns, visible, onToggle }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="crm-btn-secondary py-1.5 px-2.5 text-xs"
      >
        <Columns3 className="w-3.5 h-3.5" /> Columns
      </button>
      {open && (
        <div className="absolute right-0 mt-1.5 w-44 crm-card shadow-xl p-2 z-30 space-y-1">
          {columns.map((c) => (
            <label
              key={c.key}
              className="flex items-center gap-2 px-2 py-1 rounded hover:bg-[var(--bg-surface-2)] text-xs cursor-pointer"
            >
              <input
                type="checkbox"
                checked={visible[c.key] !== false}
                onChange={() => onToggle(c.key)}
              />
              <span className="text-[var(--ink-primary)]">{c.label}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
};

export const TablePagination: React.FC<{
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (p: number) => void;
}> = ({ page, pageSize, total, onPageChange }) => {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t border-[var(--border-subtle)] text-xs text-[var(--ink-muted)]">
      <span className="font-mono tabular-nums">
        Showing {start}–{end} of {total}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="crm-btn-secondary py-1 px-2 text-xs"
        >
          <ChevronLeft className="w-3.5 h-3.5" /> Prev
        </button>
        <span className="font-mono px-2 tabular-nums text-[var(--ink-primary)]">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="crm-btn-secondary py-1 px-2 text-xs"
        >
          Next <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
