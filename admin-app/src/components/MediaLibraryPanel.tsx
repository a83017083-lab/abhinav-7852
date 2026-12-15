import React, { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Image as ImageIcon,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { adminApiFetch, resolveBackendAssetUrl } from '../api';
import type { AuditLogEntry, MediaAsset } from '../types';

interface MediaLibraryPanelProps {
  token: string;
  media: MediaAsset[];
  onMediaChange: (nextMedia: MediaAsset[], audit?: AuditLogEntry) => void;
  onSelectAsset?: (asset: MediaAsset) => void;
  compact?: boolean;
}

const RESIZE_PRESETS: Array<{ label: string; value: number | null }> = [
  { label: 'Original size', value: null },
  { label: '1600px (Hero / Wide)', value: 1600 },
  { label: '1200px (Project Card)', value: 1200 },
  { label: '800px (Portrait / Content)', value: 800 },
  { label: '400px (Avatar / Thumb)', value: 400 },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const MediaLibraryPanel: React.FC<MediaLibraryPanelProps> = ({
  token,
  media,
  onMediaChange,
  onSelectAsset,
  compact = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [altInput, setAltInput] = useState('');
  const [maxWidth, setMaxWidth] = useState<number | null>(1200);
  const [convertToWebp, setConvertToWebp] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editingAltId, setEditingAltId] = useState<string | null>(null);
  const [editingAltText, setEditingAltText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const uploadFile = async (file: File) => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      setErrorMsg('Please select a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Image must be 5 MB or smaller.');
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file.'));
        reader.readAsDataURL(file);
      });

      const res = await adminApiFetch<{
        asset: MediaAsset;
        media: MediaAsset[];
        auditEntry: AuditLogEntry;
      }>('/api/admin/media', {
        method: 'POST',
        token,
        body: {
          dataUrl,
          filename: file.name,
          alt: altInput.trim() || file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
          maxWidth,
          convertToWebp,
        },
      });

      onMediaChange(res.media, res.auditEntry);
      setAltInput('');
      setStatusMsg(
        `Uploaded "${res.asset.filename}" (${res.asset.width}×${res.asset.height}, ${formatBytes(res.asset.sizeBytes)}).`
      );
      if (onSelectAsset) {
        onSelectAsset(res.asset);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveAlt = async (id: string) => {
    setErrorMsg(null);
    try {
      const res = await adminApiFetch<{
        asset: MediaAsset;
        media: MediaAsset[];
        auditEntry: AuditLogEntry;
      }>(`/api/admin/media/${id}`, {
        method: 'PATCH',
        token,
        body: { alt: editingAltText },
      });
      onMediaChange(res.media, res.auditEntry);
      setEditingAltId(null);
      setStatusMsg('Updated image alt text.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update alt text.');
    }
  };

  const handleDelete = async (id: string) => {
    setErrorMsg(null);
    try {
      const res = await adminApiFetch<{ media: MediaAsset[]; auditEntry: AuditLogEntry }>(
        `/api/admin/media/${id}`,
        { method: 'DELETE', token }
      );
      onMediaChange(res.media, res.auditEntry);
      setStatusMsg('Removed media asset.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete media asset.');
    }
  };

  const copyUrl = async (asset: MediaAsset) => {
    try {
      await navigator.clipboard.writeText(asset.url);
      setCopiedId(asset.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      {/* Upload Dropzone & Resize Controls */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void uploadFile(file);
        }}
        className={`rounded-2xl border border-dashed p-5 transition-colors ${
          dragOver
            ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-bg)]'
            : 'border-[var(--border-strong)] bg-[var(--bg-surface)]'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-end gap-3">
          <div className="flex-1 min-w-0">
            <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--ink-muted)] mb-1">
              Alt Text (for accessibility & SEO)
            </label>
            <input
              type="text"
              value={altInput}
              onChange={(e) => setAltInput(e.target.value)}
              placeholder="e.g. ZapLink analytics dashboard screenshot"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-gold)]"
            />
          </div>

          <div className="w-full md:w-52">
            <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--ink-muted)] mb-1">
              Server Resize Preset
            </label>
            <select
              value={maxWidth === null ? 'orig' : String(maxWidth)}
              onChange={(e) => setMaxWidth(e.target.value === 'orig' ? null : Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-gold)]"
            >
              {RESIZE_PRESETS.map((preset) => (
                <option key={preset.label} value={preset.value === null ? 'orig' : String(preset.value)}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadFile(file);
              }}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="w-full md:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[var(--accent-gold)] text-[#141418] px-5 py-2.5 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              {uploading ? 'Resizing & Uploading...' : 'Upload Image'}
            </button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 text-xs text-[var(--ink-primary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={convertToWebp}
              onChange={(e) => setConvertToWebp(e.target.checked)}
              className="accent-[var(--accent-gold)] rounded"
            />
            <span>Auto-convert to WebP (modern format, smaller file size)</span>
          </label>
          <p className="font-mono text-[10px] text-[var(--ink-muted)]">
            PNG, JPEG, or WebP (max 5 MB) · EXIF stripped · reusable across projects
          </p>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-400">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-400">
          {errorMsg}
        </div>
      )}

      {/* Asset Grid */}
      {media.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center">
          <ImageIcon className="w-8 h-8 text-[var(--ink-muted)] mx-auto mb-2.5" />
          <p className="text-sm text-[var(--ink-primary)] font-medium">Media library is empty</p>
          <p className="text-xs text-[var(--ink-muted)] mt-1">
            Upload an image once above to reuse it on your portrait and across any project card.
          </p>
        </div>
      ) : (
        <div
          className={`grid gap-4 ${
            compact ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3'
          }`}
        >
          {media.map((asset) => {
            const isEditing = editingAltId === asset.id;
            return (
              <div
                key={asset.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden flex flex-col"
              >
                <div className="relative aspect-[16/10] bg-[var(--bg-page)] overflow-hidden border-b border-[var(--border-subtle)]">
                  <img
                    src={resolveBackendAssetUrl(asset.thumbUrl || asset.url)}
                    alt={asset.alt}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-2 py-0.5 font-mono text-[10px] text-[#FFE38A]">
                    {asset.width > 0 ? `${asset.width}×${asset.height}` : asset.mimeType.replace('image/', '').toUpperCase()} · {formatBytes(asset.sizeBytes)}
                  </span>
                </div>

                <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <p className="font-mono text-[11px] text-[var(--ink-primary)] truncate" title={asset.filename}>
                      {asset.filename}
                    </p>
                    {isEditing ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editingAltText}
                          onChange={(e) => setEditingAltText(e.target.value)}
                          className="flex-1 min-w-0 rounded-lg border border-[var(--accent-gold)] bg-[var(--bg-page)] px-2.5 py-1 text-xs text-[var(--ink-primary)] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveAlt(asset.id)}
                          className="p-1.5 rounded-lg bg-[var(--accent-gold)] text-[#141418]"
                          title="Save alt text"
                        >
                          <Save className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingAltId(null)}
                          className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--ink-muted)]"
                          title="Cancel"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAltId(asset.id);
                          setEditingAltText(asset.alt);
                        }}
                        className="text-left text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)] line-clamp-2"
                        title="Click to edit alt text"
                      >
                        Alt: {asset.alt || 'Click to add alt text'}
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                    {onSelectAsset ? (
                      <button
                        type="button"
                        onClick={() => onSelectAsset(asset)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-gold)] text-[#141418] px-3.5 py-1.5 text-xs font-semibold hover:opacity-90"
                      >
                        <Check className="w-3.5 h-3.5" /> Use Image
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void copyUrl(asset)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-3 py-1 text-[11px] font-mono text-[var(--ink-primary)] hover:border-[var(--accent-gold)]"
                      >
                        {copiedId === asset.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" /> Copied URL
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" /> Copy Path
                          </>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleDelete(asset.id)}
                      className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 px-2.5 py-1 text-[11px] text-rose-400 hover:bg-rose-500/10"
                      title="Delete asset"
                    >
                      <Trash2 className="w-3 h-3" /> Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface MediaPickerModalProps {
  open: boolean;
  token: string;
  media: MediaAsset[];
  onClose: () => void;
  onMediaChange: (nextMedia: MediaAsset[], audit?: AuditLogEntry) => void;
  onSelect: (asset: MediaAsset) => void;
}

export const MediaPickerModal: React.FC<MediaPickerModalProps> = ({
  open,
  token,
  media,
  onClose,
  onMediaChange,
  onSelect,
}) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[88vh] rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-page)] overflow-hidden flex flex-col shadow-2xl">
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--accent-gold)]">
              Media Library
            </p>
            <h3 className="font-serif-editorial text-2xl text-[var(--ink-primary)]">
              Upload or Reuse an <span className="italic text-[var(--accent-gold)]">Image.</span>
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full border border-[var(--border-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">
          <MediaLibraryPanel
            token={token}
            media={media}
            onMediaChange={onMediaChange}
            onSelectAsset={(asset) => {
              onSelect(asset);
              onClose();
            }}
            compact
          />
        </div>
      </div>
    </div>
  );
};
