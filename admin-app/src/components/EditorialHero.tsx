import React, { useRef, useState } from 'react';
import { ArrowRight, Pause, Play } from 'lucide-react';
import { EDITORIAL_FALLBACK_BG, EDITORIAL_VIDEO_URL } from '../theme';
import type { AdminModuleId } from '../crmTypes';

interface EditorialHeroProps {
  videoEnabled: boolean;
  onNavigate: (module: AdminModuleId) => void;
  stats?: {
    totalLeads: number;
    activeClients: number;
    wonDeals: number;
    revenueLabel: string;
  };
}

export const EditorialHero: React.FC<EditorialHeroProps> = ({
  videoEnabled,
  onNavigate,
  stats,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [paused, setPaused] = useState(false);

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().catch(() => undefined);
      setPaused(false);
    } else {
      el.pause();
      setPaused(true);
    }
  };

  return (
    <section
      aria-label="Editorial CRM Hero"
      className="relative w-full overflow-hidden rounded-[24px] border border-[#dce3ec] editorial-video-stage"
      style={{ backgroundColor: EDITORIAL_FALLBACK_BG, minHeight: '520px' }}
    >
      {/* Full-bleed background video layer */}
      {videoEnabled && (
        <video
          ref={videoRef}
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
          src={EDITORIAL_VIDEO_URL}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          aria-hidden="true"
        />
      )}

      {/* Subtle dark alpha 0.2 scrim for video balance + luminous veil for #0f172a editorial legibility */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background: videoEnabled
            ? 'linear-gradient(180deg, rgba(0, 0, 0, 0.20) 0%, rgba(0, 0, 0, 0.14) 100%), radial-gradient(75% 75% at 50% 50%, rgba(255, 255, 255, 0.86) 0%, rgba(244, 247, 250, 0.62) 60%, rgba(244, 247, 250, 0.36) 100%)'
            : 'radial-gradient(75% 75% at 50% 50%, rgba(255, 255, 255, 0.96) 0%, rgba(235, 241, 247, 0.88) 100%)',
        }}
      />

      {/* 3-Column Distributed Navigation Bar */}
      <div className="relative z-10 max-w-[1280px] mx-auto px-6 sm:px-8 py-6 grid grid-cols-2 md:grid-cols-3 items-center gap-4">
        <div className="flex items-center justify-start">
          <button
            type="button"
            onClick={() => onNavigate('overview')}
            className="editorial-brand text-[30px] leading-none text-[#0f172a] whitespace-nowrap cursor-pointer"
          >
            Abhinav<sup className="text-[13px] ml-0.5 align-super">®</sup>
          </button>
        </div>

        <nav
          aria-label="Editorial quick navigation"
          className="hidden md:flex items-center justify-center gap-10"
        >
          {(
            [
              { id: 'analytics', label: 'Analytics' },
              { id: 'leads', label: 'Leads' },
              { id: 'deals', label: 'Pipeline' },
              { id: 'portfolio-cms', label: 'Portfolio' },
            ] as Array<{ id: AdminModuleId; label: string }>
          ).map((link) => (
            <button
              key={link.id}
              type="button"
              onClick={() => onNavigate(link.id)}
              className="text-[14px] font-semibold text-[#0f172a]/90 hover:text-[#0f172a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              style={{ fontFamily: '"Inter", sans-serif' }}
            >
              {link.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center justify-end gap-2.5">
          {videoEnabled && (
            <button
              type="button"
              onClick={togglePlay}
              aria-label={paused ? 'Play background video' : 'Pause background video'}
              title={paused ? 'Play video' : 'Pause video'}
              className="w-9 h-9 rounded-full bg-white/75 backdrop-blur-sm border border-[#0f172a]/15 text-[#0f172a] inline-flex items-center justify-center hover:bg-white transition-colors cursor-pointer shrink-0"
            >
              {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('analytics')}
            className="editorial-pill-btn shrink-0"
          >
            Open Studio
          </button>
        </div>
      </div>

      {/* Centered Editorial Hero Content with Staggered Entrance */}
      <div className="relative z-10 max-w-[1280px] mx-auto px-6 sm:px-8 pt-10 pb-14 md:pt-14 md:pb-16 flex flex-col items-center text-center">
        <h1 className="editorial-h1 editorial-fade-rise editorial-delay-0 max-w-[920px]">
          Clarity for every <em>client</em> relationship.
        </h1>

        <p
          className="editorial-fade-rise editorial-delay-200 mt-6 max-w-[670px] text-[16px] sm:text-[18px] font-medium"
          style={{
            lineHeight: 1.625,
            color: 'hsl(215, 28%, 24%)',
            fontFamily: '"Inter", sans-serif',
          }}
        >
          Your private command workspace uniting leads, pipeline momentum, revenue, and published
          portfolio work in one calm editorial view.
        </p>

        <div className="editorial-fade-rise editorial-delay-400 mt-12">
          <button
            type="button"
            onClick={() => onNavigate('leads')}
            className="editorial-pill-btn editorial-pill-btn-hero"
          >
            Manage Leads
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {stats && (
          <div
            className="editorial-fade-rise editorial-delay-400 mt-10 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[14px] font-semibold tabular-nums"
            style={{ color: 'hsl(215, 28%, 24%)', fontFamily: '"Inter", sans-serif' }}
          >
            <span>{stats.totalLeads.toLocaleString('en-IN')} leads</span>
            <span aria-hidden="true">·</span>
            <span>{stats.activeClients.toLocaleString('en-IN')} active clients</span>
            <span aria-hidden="true">·</span>
            <span>{stats.wonDeals.toLocaleString('en-IN')} won deals</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#0f172a] font-bold">{stats.revenueLabel} collected</span>
          </div>
        )}
      </div>
    </section>
  );
};
