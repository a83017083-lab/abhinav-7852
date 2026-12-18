import React, { useState } from 'react';
import { ArrowRight, ArrowUpRight, Layers } from 'lucide-react';
import type { ProjectItem } from '../data/portfolio';
import { resolveProjectPreviewState } from '../utils/projectModalLogic';
import { EyebrowReveal, Reveal, SpotlightCard } from './MotionPrimitives';

interface FeaturedProjectsSectionProps {
  projects: ProjectItem[];
  onSelectProject: (project: ProjectItem) => void;
  onViewAllWork?: () => void;
}

const FeaturedProjectCard: React.FC<{
  project: ProjectItem;
  index: number;
  onSelect: (project: ProjectItem) => void;
}> = ({ project, index, onSelect }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const preview = resolveProjectPreviewState(project, imgFailed);
  const primaryMetric = project.resultMetrics?.[0];

  return (
    <Reveal delay={0.07 * index} y={20} className="h-full">
      <SpotlightCard className="h-full overflow-hidden p-0">
        <button
          type="button"
          onClick={() => onSelect(project)}
          aria-label={`Open project details for ${project.title}`}
          data-testid={`featured-project-card-${project.id}`}
          className="group flex h-full w-full flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          {/* Media Preview Stage or Styled Placeholder */}
          <div className="relative aspect-[16/9.5] w-full overflow-hidden border-b border-[var(--border)] bg-[#09090B]">
            {preview.mode === 'image' ? (
              <img
                src={preview.src}
                alt={preview.alt}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
              />
            ) : (
              <div className="flex h-full w-full flex-col justify-between bg-[#0B0C0E] p-5 text-[#F2F4F1]">
                <Layers className="h-5 w-5 text-[#FFE38A]" aria-hidden="true" />
                <div>
                  <p className="font-mono text-[11px] text-[#A1A1AA]">
                    {project.categoryDisplay}
                  </p>
                  <p className="font-serif-editorial mt-1 text-xl text-white">
                    {project.title}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Unboxed Metadata + Serif Title + Outcome Copy */}
          <div className="flex flex-1 flex-col justify-between p-6">
            <div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-[var(--muted)] tabular-nums">
                <span className="text-[var(--accent)]">{project.number}</span>
                <span aria-hidden="true">·</span>
                <span>{project.categoryDisplay}</span>
                <span aria-hidden="true">·</span>
                <span>{project.status}</span>
              </div>

              <h3 className="font-serif-editorial mt-2.5 text-2xl leading-snug text-[var(--ink)] transition-colors group-hover:text-[var(--accent)]">
                {project.title}
              </h3>

              <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[var(--muted)]">
                {project.shortDescription}
              </p>
            </div>

            <div className="mt-5 flex items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
              <span className="truncate font-mono text-[11px] text-[var(--ink-soft)] tabular-nums">
                {primaryMetric || project.technologies.slice(0, 2).join(' · ')}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-medium text-[var(--accent)] whitespace-nowrap">
                <span>View Case Study</span>
                <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </div>
          </div>
        </button>
      </SpotlightCard>
    </Reveal>
  );
};

export const FeaturedProjectsSection: React.FC<FeaturedProjectsSectionProps> = ({
  projects,
  onSelectProject,
  onViewAllWork,
}) => {
  if (!projects || projects.length === 0) return null;

  return (
    <section
      id="featured-projects"
      aria-labelledby="featured-projects-heading"
      className="mx-auto max-w-[1160px] px-5 pt-24 pb-8 sm:px-8"
    >
      <div className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <EyebrowReveal>Featured Projects</EyebrowReveal>
          <h2
            id="featured-projects-heading"
            className="font-serif-editorial mt-2 text-4xl text-[var(--ink)] sm:text-5xl"
          >
            Selected builds <em className="italic text-[var(--accent)]">in production.</em>
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--muted)]">
            Click any project card to inspect its problem breakdown, full-screen preview,
            system architecture, and execution workflow.
          </p>
        </div>

        {onViewAllWork && (
          <button
            type="button"
            onClick={onViewAllWork}
            className="btn-pill-ghost inline-flex h-10 shrink-0 items-center gap-2 self-start px-5 text-xs font-medium whitespace-nowrap sm:self-auto"
          >
            <span>All 11 Projects</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {projects.map((project, idx) => (
          <FeaturedProjectCard
            key={project.id}
            project={project}
            index={idx}
            onSelect={onSelectProject}
          />
        ))}
      </div>
    </section>
  );
};
