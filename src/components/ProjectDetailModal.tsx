import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  ExternalLink,
  Github,
  Layers,
  Maximize2,
  PlayCircle,
  X,
} from 'lucide-react';
import type { ProjectItem } from '../data/portfolio';
import {
  normalizeSafeExternalUrl,
  resolveProjectPreviewState,
} from '../utils/projectModalLogic';
import { ZapLinkLogo } from './BrandMarks';
import { EASE_SMOOTH } from './MotionPrimitives';
import { CaseStudyDiagrams, ZapLinkLiveFrame } from './ProjectVisuals';

export interface ProjectDetailModalProps {
  project: ProjectItem | null;
  onClose: () => void;
}

export const ProjectDetailModal: React.FC<ProjectDetailModalProps> = ({
  project,
  onClose,
}) => {
  const [previewFailed, setPreviewFailed] = useState(false);
  const [isFullscreenPreviewOpen, setIsFullscreenPreviewOpen] = useState(false);
  const [fullscreenMode, setFullscreenMode] = useState<'preview' | 'live'>('preview');

  useEffect(() => {
    setPreviewFailed(false);
    setIsFullscreenPreviewOpen(false);
    setFullscreenMode('preview');
  }, [project?.id]);

  useEffect(() => {
    if (!project) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isFullscreenPreviewOpen) {
          e.stopImmediatePropagation();
          setIsFullscreenPreviewOpen(false);
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [project, isFullscreenPreviewOpen, onClose]);

  const preview = project ? resolveProjectPreviewState(project, previewFailed) : null;
  const liveHref = project ? normalizeSafeExternalUrl(project.liveUrl) : null;
  const walkthroughHref = project ? normalizeSafeExternalUrl(project.walkthroughUrl) : null;
  const repoHref = project ? normalizeSafeExternalUrl(project.repoUrl) : null;

  const renderPlaceholderVisual = (compact = false) => {
    if (!project) return null;
    return (
      <div
        data-testid={compact ? 'project-preview-placeholder' : 'project-fullscreen-placeholder'}
        className={`relative flex w-full flex-col justify-between overflow-hidden bg-[#0B0C0E] text-[#F2F4F1] ${
          compact ? 'aspect-[16/8.5] p-6 sm:p-8' : 'min-h-[68vh] rounded-2xl border border-white/15 p-8 sm:p-12'
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            backgroundImage:
              'radial-gradient(circle at 18% 20%, rgba(255,227,138,0.18), transparent 45%), linear-gradient(to right, rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.04) 1px, transparent 1px)',
            backgroundSize: '100% 100%, 36px 36px, 36px 36px',
          }}
        />
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {project.hasDedicatedZapLinkBrand ? (
              <ZapLinkLogo size={compact ? 28 : 38} />
            ) : (
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-[#FFE38A]">
                <Layers className="h-5 w-5" />
              </span>
            )}
            <span className="font-mono text-[11px] tracking-[0.14em] text-[#FFE38A] uppercase">
              {project.number} · {project.categoryDisplay}
            </span>
          </div>
          <span className="font-mono text-[11px] text-[#A1A1AA]">{project.status}</span>
        </div>

        <div className="relative z-10 my-auto py-4">
          <h3
            className={`font-serif-editorial text-[#F2F4F1] ${
              compact ? 'text-2xl sm:text-3xl' : 'text-4xl sm:text-5xl'
            }`}
          >
            {project.title}
          </h3>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#C4C7CC]">
            {project.shortDescription}
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3 font-mono text-[11px] text-[#A1A1AA]">
          <span>{project.integrations.slice(0, 2).join(' · ')}</span>
          <span>Preview Placeholder · System Blueprint Ready</span>
        </div>
      </div>
    );
  };

  return (
    <AnimatePresence>
      {project && preview && (
        <motion.div
          key="project-detail-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24, ease: EASE_SMOOTH }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-detail-title"
          onClick={() => {
            if (!isFullscreenPreviewOpen) onClose();
          }}
        >
          <motion.div
            key={project.id}
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.32, ease: EASE_SMOOTH }}
            className="relative max-h-[90dvh] w-full max-w-[960px] overflow-y-auto rounded-[24px] border border-[var(--border-strong)] bg-[var(--surface)] p-6 text-[var(--ink)] shadow-2xl sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header: Metadata + Title + Close */}
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-5">
              <div className="min-w-0">
                <p className="font-mono text-xs text-[var(--accent)] tabular-nums">
                  {project.number} · {project.categoryDisplay} · {project.status}
                </p>
                <div className="mt-2 flex items-center gap-3">
                  {project.hasDedicatedZapLinkBrand && <ZapLinkLogo size={32} />}
                  <h2
                    id="project-detail-title"
                    className="font-serif-editorial text-3xl text-[var(--ink)] sm:text-4xl"
                  >
                    {project.title}
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close project details"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] text-[var(--muted)] transition-colors hover:border-[var(--accent)] hover:text-[var(--ink)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Interactive Preview Stage with Full-Screen Trigger */}
            <div className="mt-5 overflow-hidden rounded-2xl border border-[var(--border)] bg-[#09090B]">
              <div className="relative group">
                {preview.mode === 'image' ? (
                  <img
                    src={preview.src}
                    alt={preview.alt}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setPreviewFailed(true)}
                    className="aspect-[16/8.5] w-full object-cover"
                  />
                ) : (
                  renderPlaceholderVisual(true)
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#0D0E12] px-4 py-2.5 text-xs text-[#D0D3CF]">
                  <span className="truncate font-mono text-[11px] text-[#A1A1AA]">
                    {preview.caption}
                  </span>
                  <div className="flex items-center gap-2">
                    {project.hasDedicatedZapLinkBrand && (
                      <button
                        type="button"
                        onClick={() => {
                          setFullscreenMode('live');
                          setIsFullscreenPreviewOpen(true);
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-medium text-[#FFE38A] whitespace-nowrap transition-colors hover:bg-[#FFE38A] hover:text-[#1C1D20]"
                      >
                        <PlayCircle className="h-3.5 w-3.5" />
                        <span>Full-Screen Live App</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setFullscreenMode('preview');
                        setIsFullscreenPreviewOpen(true);
                      }}
                      aria-label={`Open full-screen preview for ${project.title}`}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#FFE38A]/45 bg-[#FFE38A]/10 px-3 text-xs font-medium text-[#FFE38A] whitespace-nowrap transition-colors hover:bg-[#FFE38A] hover:text-[#1C1D20]"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                      <span>Full-Screen Preview</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Clean Unboxed Result Metrics Strip */}
            {project.resultMetrics && project.resultMetrics.length > 0 && (
              <div
                className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-y border-[var(--border)] py-2.5 font-mono text-xs text-[var(--accent)] tabular-nums"
                aria-label="Project result metrics"
              >
                {project.resultMetrics.map((metric, idx) => (
                  <React.Fragment key={metric}>
                    {idx > 0 && (
                      <span aria-hidden="true" className="text-[var(--border-strong)]">
                        /
                      </span>
                    )}
                    <span>{metric}</span>
                  </React.Fragment>
                ))}
              </div>
            )}

            {/* Description & Outcome */}
            <p className="mt-5 text-sm leading-relaxed text-[var(--ink-soft)] sm:text-base">
              {project.fullDescription}
            </p>

            {project.outcome && (
              <p className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3 text-xs leading-relaxed text-[var(--ink)]">
                <strong className="font-mono text-[10.5px] tracking-wider text-[var(--accent)] uppercase">
                  Outcome:{' '}
                </strong>
                {project.outcome}
              </p>
            )}

            {/* Primary Action Links: Live Link + Walkthrough + GitHub */}
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              {liveHref && (
                <a
                  href={liveHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-pill-solid inline-flex h-10 items-center gap-2 px-5 text-xs font-medium whitespace-nowrap"
                >
                  <span>Open Live Project</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              {walkthroughHref ? (
                <a
                  href={walkthroughHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-pill-ghost inline-flex h-10 items-center gap-2 px-5 text-xs font-medium whitespace-nowrap"
                >
                  <PlayCircle className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>Watch Walkthrough</span>
                </a>
              ) : (
                <a
                  href="#modal-architecture-workflow"
                  className="btn-pill-ghost inline-flex h-10 items-center gap-2 px-5 text-xs font-medium whitespace-nowrap"
                >
                  <PlayCircle className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>Architecture &amp; Workflow</span>
                </a>
              )}
              {repoHref && (
                <a
                  href={repoHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--border)] px-4 text-xs font-medium text-[var(--muted)] whitespace-nowrap transition-colors hover:border-[var(--accent)] hover:text-[var(--ink)]"
                >
                  <Github className="h-3.5 w-3.5" />
                  <span>Source Code</span>
                </a>
              )}
            </div>

            {/* Problem & Solution Breakdown */}
            <div className="mt-6 grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
                <p className="font-mono text-[10.5px] tracking-wider text-[var(--accent)] uppercase">
                  01 · Problem Breakdown
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[var(--ink)]">
                  {project.problemStatement}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
                <p className="font-mono text-[10.5px] tracking-wider text-[var(--accent)] uppercase">
                  02 · Solution Engineered
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[var(--ink)]">
                  {project.solutionOverview}
                </p>
              </div>
            </div>

            {/* Key Capabilities List */}
            {project.features && project.features.length > 0 && (
              <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
                <p className="font-mono text-[10.5px] tracking-wider text-[var(--accent)] uppercase">
                  Core Capabilities Delivered
                </p>
                <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {project.features.map((feat) => (
                    <li
                      key={feat}
                      className="flex items-start gap-2 text-xs leading-relaxed text-[var(--ink-soft)]"
                    >
                      <ArrowRight
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                        aria-hidden="true"
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* System Architecture & Workflow Diagrams */}
            <div
              id="modal-architecture-workflow"
              className="mt-6 rounded-2xl border border-[var(--border)] bg-[#09090B] p-5 text-white"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-mono text-[11px] tracking-wider text-[#FFE38A] uppercase">
                  System Architecture &amp; Workflow Diagrams
                </h3>
                <span className="font-mono text-[11px] text-[#A1A1AA]">
                  Interactive nodes + step pipeline
                </span>
              </div>
              <CaseStudyDiagrams project={project} showWorkflowAlongsideArchitecture />
            </div>

            {/* Stack, Integrations & Deployment Footer */}
            <div className="mt-6 grid grid-cols-1 gap-4 border-t border-[var(--border)] pt-5 text-xs text-[var(--muted)] sm:grid-cols-3">
              <div>
                <p className="font-medium text-[var(--ink)]">Stack &amp; Technologies</p>
                <p className="mt-1 leading-relaxed">{project.technologies.join(' · ')}</p>
              </div>
              <div>
                <p className="font-medium text-[var(--ink)]">Integrations</p>
                <p className="mt-1 leading-relaxed">{project.integrations.join(' · ')}</p>
              </div>
              <div>
                <p className="font-medium text-[var(--ink)]">Deployment &amp; Reliability</p>
                <p className="mt-1 leading-relaxed">{project.deploymentInfo}</p>
              </div>
            </div>
          </motion.div>

          {/* Dedicated Full-Screen Lightbox Preview Overlay */}
          <AnimatePresence>
            {isFullscreenPreviewOpen && (
              <motion.div
                key="project-fullscreen-preview"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                role="dialog"
                aria-modal="true"
                aria-label={`${project.title} full-screen preview`}
                onClick={(e) => {
                  e.stopPropagation();
                  setIsFullscreenPreviewOpen(false);
                }}
                className="fixed inset-0 z-[120] flex flex-col justify-between bg-[#070709]/96 p-4 text-[#F2F4F1] backdrop-blur-md sm:p-8"
              >
                {/* Top Full-Screen Controls */}
                <div
                  className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="min-w-0">
                    <p className="font-mono text-xs text-[#FFE38A]">
                      {project.number} · {project.categoryDisplay}
                    </p>
                    <h3 className="font-serif-editorial truncate text-2xl text-white sm:text-3xl">
                      {project.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {liveHref && (
                      <a
                        href={liveHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#FFE38A] px-4 text-xs font-semibold text-[#1C1D20] whitespace-nowrap transition-opacity hover:opacity-90"
                      >
                        <span>Visit Live Site</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsFullscreenPreviewOpen(false)}
                      aria-label="Close full-screen preview"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black/60 text-white transition-colors hover:border-[#FFE38A] hover:text-[#FFE38A]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Full-Screen Media / Interactive Live Frame / Placeholder Canvas */}
                <div
                  className="mx-auto my-4 flex w-full max-w-6xl flex-1 items-center justify-center overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  {fullscreenMode === 'live' && project.hasDedicatedZapLinkBrand ? (
                    <ZapLinkLiveFrame heightClass="h-[72vh]" />
                  ) : preview.mode === 'image' ? (
                    <img
                      src={preview.src}
                      alt={preview.alt}
                      referrerPolicy="no-referrer"
                      onError={() => setPreviewFailed(true)}
                      className="max-h-[75vh] w-full rounded-2xl border border-white/15 bg-[#09090B] object-contain shadow-2xl"
                    />
                  ) : (
                    renderPlaceholderVisual(false)
                  )}
                </div>

                {/* Bottom Caption */}
                <div
                  className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 text-xs text-[#A1A1AA]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span>{preview.caption}</span>
                  <span className="font-mono text-[11px]">Press ESC to return to details</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
