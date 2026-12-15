import React, { useState } from 'react';
import { CalendarClock, Eye, EyeOff, Globe, X } from 'lucide-react';
import { resolveBackendAssetUrl } from '../api';
import type { PublishState, SiteContent } from '../types';

interface VisitorPreviewModalProps {
  open: boolean;
  content: SiteContent;
  onClose: () => void;
}

function getState(s?: PublishState): PublishState {
  return s === 'draft' || s === 'scheduled' ? s : 'published';
}

export const VisitorPreviewModal: React.FC<VisitorPreviewModalProps> = ({
  open,
  content,
  onClose,
}) => {
  const [includeUnpublished, setIncludeUnpublished] = useState(true);
  const [previewTab, setPreviewTab] = useState<'home' | 'work' | 'about' | 'now'>('home');

  if (!open) return null;

  const visibleProjects = content.projects.filter((p) =>
    includeUnpublished ? true : getState(p.publishState) === 'published'
  );

  const chapterStates = {
    about: getState(content.chapters?.about?.publishState),
    work: getState(content.chapters?.work?.publishState),
    now: getState(content.chapters?.now?.publishState),
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex flex-col">
      {/* Top Preview Control Bar */}
      <div className="border-b border-white/10 bg-[#0F0F11] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFE38A]/45 bg-[#FFE38A]/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-[#FFE38A]">
            <Eye className="w-3.5 h-3.5" /> Preview as Visitor
          </span>

          <div className="flex items-center rounded-full border border-white/15 bg-black/40 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setIncludeUnpublished(true)}
              className={`px-3 py-1 rounded-full transition-colors ${
                includeUnpublished
                  ? 'bg-[#FFE38A] text-[#141418] font-semibold'
                  : 'text-[#9898A2] hover:text-white'
              }`}
            >
              Drafts + Scheduled
            </button>
            <button
              type="button"
              onClick={() => setIncludeUnpublished(false)}
              className={`px-3 py-1 rounded-full transition-colors ${
                !includeUnpublished
                  ? 'bg-[#FFE38A] text-[#141418] font-semibold'
                  : 'text-[#9898A2] hover:text-white'
              }`}
            >
              Live Published Only
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {(['home', 'about', 'work', 'now'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setPreviewTab(tab)}
              className={`px-3 py-1.5 rounded-full font-mono text-[11px] uppercase tracking-[0.14em] transition-colors ${
                previewTab === tab
                  ? 'bg-white text-[#141418] font-semibold'
                  : 'border border-white/10 text-[#9898A2] hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
          <button
            type="button"
            onClick={onClose}
            className="ml-1 inline-flex items-center gap-1.5 rounded-full border border-white/20 px-3.5 py-1.5 text-xs text-white hover:border-[#FFE38A]"
          >
            <X className="w-3.5 h-3.5" /> Close Preview
          </button>
        </div>
      </div>

      {/* Simulated Public Obsidian Editorial Canvas */}
      <div className="flex-1 overflow-y-auto bg-[#0F0F11] text-[#EBEBE8] px-4 sm:px-8 py-10">
        <div className="max-w-5xl mx-auto space-y-10">
          {previewTab === 'home' && (
            <>
              <div className="rounded-3xl border border-white/10 bg-gradient-to-b from-black to-[#151519] p-7 sm:p-12">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-8">
                  <div className="space-y-4 max-w-2xl">
                    <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1 font-mono text-[11px] text-[#EBEBE8]">
                      <span className="w-2 h-2 rounded-full bg-[#FFE38A]" />
                      {content.profile.statusBadgePrefix} {content.profile.statusBadgeText} ·{' '}
                      <span className="text-[#FFE38A]">{content.profile.statusBadgeTag}</span>
                    </span>
                    <h1 className="font-serif-editorial text-4xl sm:text-6xl leading-[1.03] tracking-tight">
                      {content.profile.heroTitle}{' '}
                      <span className="italic text-[#FFE38A]">{content.profile.heroAccent}</span>
                    </h1>
                    <p className="text-sm sm:text-base text-[#9898A2] leading-relaxed">
                      {content.profile.heroIntro}
                    </p>
                  </div>
                  {content.profile.portraitUrl && (
                    <img
                      src={resolveBackendAssetUrl(content.profile.portraitUrl)}
                      alt={content.profile.name}
                      className="w-28 h-28 sm:w-36 sm:h-36 rounded-full object-cover border-2 border-[#FFE38A]/45 shrink-0"
                    />
                  )}
                </div>
              </div>

              {/* Chapter Publication Preview */}
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#FFE38A] mb-3">
                  Three Chapters Visibility
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(['about', 'work', 'now'] as const).map((ch) => {
                    const state = chapterStates[ch];
                    const hiddenToLiveVisitor = !includeUnpublished && state !== 'published';
                    if (hiddenToLiveVisitor) return null;
                    return (
                      <div
                        key={ch}
                        className="rounded-2xl border border-white/10 bg-[#17171B] p-5 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9898A2]">
                            Chapter · {ch}
                          </span>
                          <StateBadge state={state} scheduledAt={content.chapters?.[ch]?.scheduledPublishAt} />
                        </div>
                        <p className="font-serif-editorial text-2xl text-white capitalize">
                          {ch === 'about'
                            ? content.about.chapterTitle
                            : ch === 'work'
                              ? 'Selected Builds'
                              : 'Building Now'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {(previewTab === 'home' || previewTab === 'work') && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#FFE38A]">
                    Work Deck Preview
                  </p>
                  <h2 className="font-serif-editorial text-3xl sm:text-4xl text-white">
                    {visibleProjects.length} visible{' '}
                    <span className="italic text-[#FFE38A]">projects.</span>
                  </h2>
                </div>
                {!includeUnpublished && chapterStates.work !== 'published' && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs text-amber-300">
                    <EyeOff className="w-3.5 h-3.5" /> Work chapter is currently {chapterStates.work}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleProjects.map((project) => {
                  const st = getState(project.publishState);
                  return (
                    <div
                      key={project.id}
                      className="rounded-2xl border border-white/10 bg-[#17171B] overflow-hidden flex flex-col"
                    >
                      {project.previewImage && (
                        <img
                          src={resolveBackendAssetUrl(project.previewImage)}
                          alt={project.title}
                          className="w-full h-36 object-cover border-b border-white/10"
                        />
                      )}
                      <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9898A2]">
                              {project.category}
                            </span>
                            <StateBadge state={st} scheduledAt={project.scheduledPublishAt} />
                          </div>
                          <h3 className="font-serif-editorial text-2xl text-white leading-tight">
                            {project.title}
                          </h3>
                          <p className="text-xs text-[#9898A2] leading-relaxed line-clamp-3">
                            {project.shortDescription}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
                          {project.technologies.slice(0, 4).map((tech) => (
                            <span
                              key={tech}
                              className="rounded-full border border-white/10 px-2 py-0.5 font-mono text-[10px] text-[#EBEBE8]"
                            >
                              {tech}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {previewTab === 'about' && (
            <div className="rounded-3xl border border-white/10 bg-[#17171B] p-6 sm:p-10 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#FFE38A]">
                  About Chapter Preview
                </span>
                <StateBadge
                  state={chapterStates.about}
                  scheduledAt={content.chapters?.about?.scheduledPublishAt}
                />
              </div>
              <h2 className="font-serif-editorial text-4xl sm:text-5xl text-white">
                {content.about.chapterTitle}{' '}
                <span className="italic text-[#FFE38A]">{content.about.chapterAccent}</span>
              </h2>
              <p className="text-base text-[#EBEBE8] leading-relaxed">{content.about.lead}</p>
              {content.about.paragraphs.map((p, idx) => (
                <p key={idx} className="text-sm text-[#9898A2] leading-relaxed">
                  {p}
                </p>
              ))}
            </div>
          )}

          {previewTab === 'now' && (
            <div className="rounded-3xl border border-white/10 bg-[#17171B] p-6 sm:p-10 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#FFE38A]">
                  Now & Ventures Chapter Preview
                </span>
                <StateBadge
                  state={chapterStates.now}
                  scheduledAt={content.chapters?.now?.scheduledPublishAt}
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {content.startups.map((st) => (
                  <div
                    key={st.id}
                    className="rounded-2xl border border-white/10 bg-black/35 p-5 space-y-2"
                  >
                    <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#FFE38A]">
                      {st.role} · {st.websiteStatus}
                    </p>
                    <h3 className="font-serif-editorial text-3xl text-white">{st.name}</h3>
                    <p className="text-xs text-[#9898A2] leading-relaxed">{st.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const StateBadge: React.FC<{ state: PublishState; scheduledAt?: string }> = ({
  state,
  scheduledAt,
}) => {
  if (state === 'published') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-emerald-400">
        <Globe className="w-2.5 h-2.5" /> Published
      </span>
    );
  }
  if (state === 'scheduled') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full border border-[#FFE38A]/45 bg-[#FFE38A]/10 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-[#FFE38A]"
        title={scheduledAt ? `Scheduled for ${new Date(scheduledAt).toLocaleString()}` : undefined}
      >
        <CalendarClock className="w-2.5 h-2.5" /> Scheduled
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/5 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-[#9898A2]">
      <EyeOff className="w-2.5 h-2.5" /> Draft
    </span>
  );
};
