import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ExternalLink, X } from 'lucide-react';
import type { ProjectItem } from '../data/portfolio';
import { ZapLinkLogo } from './BrandMarks';
import { CaseStudyDiagrams } from './ProjectVisuals';
import { EASE_SMOOTH } from './MotionPrimitives';

interface ProjectDrawerProps {
  project: ProjectItem | null;
  onClose: () => void;
}

export const ProjectDrawer: React.FC<ProjectDrawerProps> = ({ project, onClose }) => {
  useEffect(() => {
    if (!project) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [project, onClose]);

  return (
    <AnimatePresence>
      {project && (
        <motion.div
          key="project-drawer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24, ease: EASE_SMOOTH }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drawer-project-title"
          onClick={onClose}
        >
          <motion.div
            key={project.id}
            initial={{ opacity: 0, y: 28, scale: 0.965 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.975 }}
            transition={{ duration: 0.34, ease: EASE_SMOOTH }}
            className="relative max-h-[88dvh] w-full max-w-[900px] overflow-y-auto rounded-[24px] border border-[var(--border-strong)] bg-[var(--surface)] p-6 text-[var(--ink)] shadow-2xl sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-5">
              <div>
                <p className="font-mono text-xs text-[var(--accent)]">
                  {project.number} · {project.categoryDisplay} · {project.status}
                </p>
                <div className="mt-2 flex items-center gap-3">
                  {project.hasDedicatedZapLinkBrand && <ZapLinkLogo size={32} />}
                  <h2
                    id="drawer-project-title"
                    className="font-serif-editorial text-3xl text-[var(--ink)] sm:text-4xl"
                  >
                    {project.title}
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close case study"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] text-[var(--muted)] transition-colors hover:border-[var(--accent)] hover:text-[var(--ink)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-5 text-sm leading-relaxed text-[var(--ink-soft)] sm:text-base">
              {project.fullDescription}
            </p>

            {project.liveUrl && (
              <div className="mt-5">
                <a
                  href={project.liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-pill-solid inline-flex h-10 items-center gap-2 px-5 text-xs font-medium"
                >
                  <span>Visit Live Project</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            )}

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
                <h3 className="font-mono text-[10.5px] tracking-wider text-[var(--accent)] uppercase">
                  Problem
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink)]">
                  {project.problemStatement}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
                <h3 className="font-mono text-[10.5px] tracking-wider text-[var(--accent)] uppercase">
                  Solution
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink)]">
                  {project.solutionOverview}
                </p>
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[#09090B] p-4 text-white">
              <h3 className="mb-3 font-mono text-[11px] tracking-wider text-[#FFE38A] uppercase">
                System Overview
              </h3>
              <CaseStudyDiagrams project={project} />
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 border-t border-[var(--border)] pt-5 text-xs text-[var(--muted)] sm:grid-cols-2">
              <div>
                <p className="font-medium text-[var(--ink)]">Technologies</p>
                <p className="mt-1">{project.technologies.join(' · ')}</p>
              </div>
              <div>
                <p className="font-medium text-[var(--ink)]">Deployment</p>
                <p className="mt-1">{project.deploymentInfo}</p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
