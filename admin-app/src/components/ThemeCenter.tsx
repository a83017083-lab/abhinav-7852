import React, { useState } from 'react';
import { Check, Palette, RotateCcw, Save } from 'lucide-react';
import {
  DEFAULT_THEME_CONFIG,
  THEME_PRESETS,
  createConfigFromPreset,
  type DensityOption,
  type FontOption,
  type FontSizeOption,
  type RadiusOption,
  type ShadowOption,
  type ThemeColors,
  type ThemeConfig,
} from '../theme';

const COLOR_FIELDS: Array<{ key: keyof ThemeColors; label: string }> = [
  { key: 'primary', label: 'Primary' },
  { key: 'secondary', label: 'Secondary' },
  { key: 'accent', label: 'Accent' },
  { key: 'background', label: 'Background' },
  { key: 'sidebar', label: 'Sidebar' },
  { key: 'card', label: 'Card' },
  { key: 'text', label: 'Text' },
  { key: 'border', label: 'Border' },
];

export const ThemeCenter: React.FC<{
  value: ThemeConfig;
  onChange: (next: ThemeConfig) => void;
  onSave: (next: ThemeConfig) => Promise<void> | void;
}> = ({ value, onChange, onSave }) => {
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const updateColor = (key: keyof ThemeColors, hex: string) => {
    onChange({
      ...value,
      colors: { ...value.colors, [key]: hex },
    });
  };

  const updatePalette = (idx: number, hex: string) => {
    const nextPalette = [...value.chartPalette] as ThemeConfig['chartPalette'];
    nextPalette[idx] = hex;
    onChange({ ...value, chartPalette: nextPalette });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(value);
      setSavedMsg('Theme saved to browser and owner account.');
      window.setTimeout(() => setSavedMsg(null), 3200);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    onChange(DEFAULT_THEME_CONFIG);
    setSavedMsg('Reset to default theme. Click Save to persist on server.');
    window.setTimeout(() => setSavedMsg(null), 3200);
  };

  return (
    <div className="crm-card p-5 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
        <div>
          <h3 className="text-base font-bold text-[var(--ink-primary)] flex items-center gap-2">
            <Palette className="w-4 h-4 text-[var(--accent)]" /> Theme Customization Center
          </h3>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Choose from 9 curated themes — including Editorial Cinematic with video — or customize colors, typography, radius, shadows, density, and chart palettes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={handleReset} className="crm-btn-secondary text-xs">
            <RotateCcw className="w-3.5 h-3.5" /> Reset Default
          </button>
          <button type="button" disabled={saving} onClick={() => void handleSave()} className="crm-btn-primary text-xs">
            <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Theme'}
          </button>
        </div>
      </div>

      {savedMsg && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 py-2 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 shrink-0" /> {savedMsg}
        </div>
      )}

      {/* 9 Theme Presets */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="crm-label mb-0">Preset Themes (9)</p>
          <label className="inline-flex items-center gap-2 text-xs text-[var(--ink-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={Boolean(value.videoBackdrop)}
              onChange={(e) => onChange({ ...value, videoBackdrop: e.target.checked })}
              className="rounded border-[var(--border-strong)] accent-[#000000]"
            />
            <span>Cinematic video backdrop (Editorial theme)</span>
          </label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {THEME_PRESETS.map((preset) => {
            const active = value.preset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChange(createConfigFromPreset(preset.id, value))}
                className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] ring-2 ring-[var(--accent-soft)] bg-[var(--bg-surface)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div
                  className="h-12 rounded-lg overflow-hidden flex border mb-2.5 relative"
                  style={{
                    borderColor: preset.colors.border,
                    backgroundColor: preset.id === 'editorial' ? 'hsl(201, 100%, 13%)' : preset.colors.background,
                  }}
                >
                  {preset.id === 'editorial' ? (
                    <div
                      className="w-full h-full flex items-center justify-between px-3"
                      style={{
                        background:
                          'linear-gradient(120deg, rgba(255,255,255,0.92) 0%, rgba(244,247,250,0.82) 55%, rgba(0,43,66,0.35) 100%)',
                      }}
                    >
                      <span className="editorial-brand text-lg text-[#0f172a] leading-none">
                        Abhinav<sup className="text-[8px]">®</sup>
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-[#000000] text-white text-[9px] font-medium">
                        Action
                      </span>
                    </div>
                  ) : (
                    <>
                      <div className="w-1/4 h-full" style={{ backgroundColor: preset.colors.sidebar }} />
                      <div className="flex-1 p-1.5 flex flex-col justify-between">
                        <div className="flex gap-1">
                          <span className="h-2 w-7 rounded-xs" style={{ backgroundColor: preset.colors.primary }} />
                          <span className="h-2 w-4 rounded-xs" style={{ backgroundColor: preset.colors.accent }} />
                        </div>
                        <div className="flex gap-1">
                          <div className="flex-1 h-4 rounded-xs border" style={{ backgroundColor: preset.colors.card, borderColor: preset.colors.border }} />
                          <div className="flex-1 h-4 rounded-xs border" style={{ backgroundColor: preset.colors.card, borderColor: preset.colors.border }} />
                        </div>
                      </div>
                    </>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--ink-primary)]">{preset.name}</span>
                  {active && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                </div>
                <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">{preset.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Granular Colors + Live Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 space-y-5">
          <div>
            <p className="crm-label">Custom Colors</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {COLOR_FIELDS.map((field) => (
                <label
                  key={field.key}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2 flex items-center gap-2 cursor-pointer"
                >
                  <input
                    type="color"
                    value={value.colors[field.key]}
                    onChange={(e) => updateColor(field.key, e.target.value)}
                    className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0 shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="block text-[11px] font-semibold text-[var(--ink-primary)] truncate">
                      {field.label}
                    </span>
                    <span className="block font-mono text-[10px] text-[var(--ink-muted)] uppercase">
                      {value.colors[field.key]}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <p className="crm-label">Chart Color Palette</p>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
              {value.chartPalette.map((hex, i) => (
                <label
                  key={i}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2 flex flex-col items-center gap-1 cursor-pointer"
                >
                  <input
                    type="color"
                    value={hex}
                    onChange={(e) => updatePalette(i, e.target.value)}
                    className="w-full h-6 rounded cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span className="font-mono text-[10px] text-[var(--ink-muted)]">C{i + 1}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div className="min-w-0">
              <label className="crm-label" title="Font">Font</label>
              <select
                className="crm-input crm-input-sm"
                value={value.font}
                onChange={(e) => onChange({ ...value, font: e.target.value as FontOption })}
              >
                <option value="jakarta">Plus Jakarta Sans</option>
                <option value="inter">Inter</option>
                <option value="dm">DM Sans</option>
                <option value="system">System UI</option>
              </select>
            </div>
            <div className="min-w-0">
              <label className="crm-label" title="Font Size">Font Size</label>
              <select
                className="crm-input crm-input-sm"
                value={value.fontSize}
                onChange={(e) => onChange({ ...value, fontSize: e.target.value as FontSizeOption })}
              >
                <option value="sm">Compact</option>
                <option value="md">Default</option>
                <option value="lg">Large</option>
              </select>
            </div>
            <div className="min-w-0">
              <label className="crm-label" title="Corner Radius">Corner Radius</label>
              <select
                className="crm-input crm-input-sm"
                value={value.radius}
                onChange={(e) => onChange({ ...value, radius: e.target.value as RadiusOption })}
              >
                <option value="sharp">Sharp (6px)</option>
                <option value="rounded">Rounded (12px)</option>
                <option value="soft">Soft (18px)</option>
              </select>
            </div>
            <div className="min-w-0">
              <label className="crm-label" title="Card Shadow">Card Shadow</label>
              <select
                className="crm-input crm-input-sm"
                value={value.shadow}
                onChange={(e) => onChange({ ...value, shadow: e.target.value as ShadowOption })}
              >
                <option value="none">Flat</option>
                <option value="subtle">Subtle</option>
                <option value="medium">Medium</option>
                <option value="elevated">Elevated</option>
              </select>
            </div>
            <div className="min-w-0">
              <label className="crm-label" title="Density">Density</label>
              <select
                className="crm-input crm-input-sm"
                value={value.density}
                onChange={(e) => onChange({ ...value, density: e.target.value as DensityOption })}
              >
                <option value="comfortable">Comfortable</option>
                <option value="compact">Compact</option>
              </select>
            </div>
          </div>
        </div>

        {/* Live Miniature Preview */}
        <div className="xl:col-span-5">
          <p className="crm-label">Live Preview</p>
          <div
            className="rounded-xl border overflow-hidden h-[220px] flex"
            style={{
              backgroundColor: value.colors.background,
              borderColor: value.colors.border,
              borderRadius: value.radius === 'sharp' ? '6px' : value.radius === 'soft' ? '18px' : '12px',
            }}
          >
            <div
              className="w-24 p-2.5 flex flex-col gap-2 border-r"
              style={{ backgroundColor: value.colors.sidebar, borderColor: value.colors.border }}
            >
              <div className="flex items-center gap-1.5 mb-1">
                <div className="w-5 h-5 rounded-md" style={{ backgroundColor: value.colors.primary }} />
                <div className="h-2 w-10 rounded-xs opacity-70" style={{ backgroundColor: value.colors.accent }} />
              </div>
              <div className="h-2.5 rounded-xs" style={{ backgroundColor: value.colors.primary, opacity: 0.85 }} />
              <div className="h-2 rounded-xs opacity-35" style={{ backgroundColor: '#94A3B8' }} />
              <div className="h-2 rounded-xs opacity-35" style={{ backgroundColor: '#94A3B8' }} />
              <div className="h-2 rounded-xs opacity-35" style={{ backgroundColor: '#94A3B8' }} />
            </div>
            <div className="flex-1 p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold" style={{ color: value.colors.text }}>
                    Revenue Snapshot
                  </div>
                  <div className="text-[10px] opacity-65" style={{ color: value.colors.text }}>
                    Live theme preview
                  </div>
                </div>
                <span
                  className="px-2 py-1 rounded text-[10px] font-semibold text-white"
                  style={{ backgroundColor: value.colors.primary }}
                >
                  Action
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {['Leads', 'Conversion'].map((lbl, idx) => (
                  <div
                    key={lbl}
                    className="p-2 border"
                    style={{
                      backgroundColor: value.colors.card,
                      borderColor: value.colors.border,
                      borderRadius: value.radius === 'sharp' ? '4px' : value.radius === 'soft' ? '12px' : '8px',
                    }}
                  >
                    <div className="text-[9px] opacity-65" style={{ color: value.colors.text }}>
                      {lbl}
                    </div>
                    <div className="text-sm font-bold tabular-nums" style={{ color: value.colors.text }}>
                      {idx === 0 ? '48' : '24.5%'}
                    </div>
                  </div>
                ))}
              </div>
              <div
                className="flex-1 border p-2 flex items-end gap-1.5"
                style={{
                  backgroundColor: value.colors.card,
                  borderColor: value.colors.border,
                  borderRadius: value.radius === 'sharp' ? '4px' : value.radius === 'soft' ? '12px' : '8px',
                }}
              >
                {value.chartPalette.map((c, idx) => (
                  <div
                    key={idx}
                    className="flex-1 rounded-t-xs transition-all"
                    style={{ backgroundColor: c, height: `${30 + ((idx * 19) % 62)}%` }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
