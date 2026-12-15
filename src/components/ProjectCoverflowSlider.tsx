import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Sparkles,
} from 'lucide-react';
import type { ProjectItem } from '../data/portfolio';
import { STOCK_IMAGES } from '../data/portfolio';
import { resolveMediaUrl } from '../utils/publicApi';
import { EASE_SMOOTH } from './MotionPrimitives';

interface ProjectCoverflowSliderProps {
  projects: ProjectItem[];
  onSelectProject: (project: ProjectItem) => void;
}

const AUTO_INTERVAL_MS = 4600;
const DRAG_STEP_PX = 185;
const SWIPE_DISTANCE_THRESHOLD_PX = 40;
const SWIPE_VELOCITY_THRESHOLD = 0.25; // px per ms
const WHEEL_COOLDOWN_MS = 380;

const FALLBACK_COVERS = [
  STOCK_IMAGES.workspace,
  STOCK_IMAGES.darkCode,
  STOCK_IMAGES.minimalDesk,
  STOCK_IMAGES.micStudio,
  STOCK_IMAGES.serverRack,
  STOCK_IMAGES.hardware,
];

function getProjectCover(project: ProjectItem, index: number): string {
  if (project.previewImage) {
    return resolveMediaUrl(project.previewImage);
  }
  return FALLBACK_COVERS[index % FALLBACK_COVERS.length];
}

export const ProjectCoverflowSlider: React.FC<ProjectCoverflowSliderProps> = ({
  projects,
  onSelectProject,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [tickKey, setTickKey] = useState(0);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const count = projects.length;

  // Pointer gesture refs for zero-lag 60/120fps drag tracking
  const pointerIdRef = useRef<number | null>(null);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const startTimeRef = useRef(0);
  const lastXRef = useRef(0);
  const isHorizontalDragRef = useRef(false);
  const didDragRef = useRef(false);
  const lastWheelNavRef = useRef(0);

  const stepBy = useCallback(
    (delta: number) => {
      if (count <= 1 || delta === 0) return;
      setActiveIndex((prev) => ((prev + delta) % count + count) % count);
      setTickKey((k) => k + 1);
    },
    [count]
  );

  const goNext = useCallback(() => stepBy(1), [stepBy]);
  const goPrev = useCallback(() => stepBy(-1), [stepBy]);

  useEffect(() => {
    if (!isPlaying || isDragging || count <= 1) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
      setTickKey((k) => k + 1);
    }, AUTO_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [isPlaying, isDragging, count, tickKey]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Only primary mouse button or touch/pen
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointerIdRef.current = e.pointerId;
    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    lastXRef.current = e.clientX;
    startTimeRef.current = performance.now();
    isHorizontalDragRef.current = false;
    didDragRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;

    const dx = e.clientX - startXRef.current;
    const dy = e.clientY - startYRef.current;
    lastXRef.current = e.clientX;

    if (!isHorizontalDragRef.current) {
      // Wait until intent is clearly horizontal so vertical page scroll stays untouched
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        // User is scrolling vertically; release gesture tracking
        pointerIdRef.current = null;
        return;
      }
      isHorizontalDragRef.current = true;
      didDragRef.current = true;
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported in synthetic events
      }
    }

    // Clamp excessive drag so cards feel elastic and responsive
    const clampedDx = Math.max(-DRAG_STEP_PX * 1.45, Math.min(DRAG_STEP_PX * 1.45, dx));
    setDragOffsetPx(clampedDx);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;

    if (isHorizontalDragRef.current) {
      const dx = lastXRef.current - startXRef.current;
      const elapsed = Math.max(1, performance.now() - startTimeRef.current);
      const velocity = Math.abs(dx) / elapsed;

      if (Math.abs(dx) >= SWIPE_DISTANCE_THRESHOLD_PX || velocity >= SWIPE_VELOCITY_THRESHOLD) {
        // Dragging left (dx < 0) advances to Next; dragging right (dx > 0) goes to Prev
        const steps = Math.max(1, Math.min(2, Math.round(Math.abs(dx) / DRAG_STEP_PX) || 1));
        stepBy(dx < 0 ? steps : -steps);
      }

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }

      isHorizontalDragRef.current = false;
      setIsDragging(false);
      setDragOffsetPx(0);

      // Suppress the synthetic click that follows pointerup after a drag
      window.setTimeout(() => {
        didDragRef.current = false;
      }, 60);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    // Support horizontal two-finger trackpad swipes without blocking vertical page scrolling
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 22) return;
    const now = performance.now();
    if (now - lastWheelNavRef.current < WHEEL_COOLDOWN_MS) return;
    lastWheelNavRef.current = now;
    if (e.deltaX > 0) {
      goNext();
    } else {
      goPrev();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    }
  };

  if (count === 0) return null;

  const activeProject = projects[activeIndex];
  const activeCover = getProjectCover(activeProject, activeIndex);
  const dragShiftCards = dragOffsetPx / DRAG_STEP_PX;

  // Compute circular signed offset in [-floor(n/2), floor(n/2)]
  const getOffset = (idx: number): number => {
    let diff = idx - activeIndex;
    if (diff > count / 2) diff -= count;
    if (diff < -count / 2) diff += count;
    return diff;
  };

  return (
    <div
      style={{ boxShadow: 'var(--shadow)' }}
      className="relative overflow-hidden rounded-[28px] border border-[var(--border)] bg-[var(--surface)] px-4 pb-6 pt-8 sm:px-8 sm:pb-8 sm:pt-10"
      role="region"
      aria-label="Featured projects showcase slider"
    >
      {/* Subtle Warm Ambient Corner Aura matching Reference */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 top-0 h-72 w-72 rounded-full opacity-35 blur-3xl"
        style={{ background: 'radial-gradient(circle, var(--sage-soft), transparent 70%)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full opacity-55 blur-3xl"
        style={{ background: 'radial-gradient(circle, var(--glow), transparent 70%)' }}
      />

      {/* 3D Perspective Fanned Coverflow Stage — Touch/Hand Swipe, Mouse Drag, Trackpad & Arrows */}
      <div
        tabIndex={0}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onWheel={handleWheel}
        onKeyDown={handleKeyDown}
        aria-roledescription="carousel"
        className={`relative mx-auto flex h-[340px] w-full max-w-[920px] select-none touch-pan-y items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/60 sm:h-[395px] ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        style={{ perspective: '1200px' }}
      >
        {projects.map((project, idx) => {
          const baseOffset = getOffset(idx);
          const effectiveOffset = baseOffset + dragShiftCards;
          const abs = Math.abs(effectiveOffset);
          const isVisible = Math.abs(baseOffset) <= 2 || abs <= 2.35;

          if (!isVisible) return null;

          const isCenter = baseOffset === 0;
          const xPercent = effectiveOffset * 56;
          const scale = Math.max(0.7, 1 - abs * 0.14);
          const rotateY = Math.max(-34, Math.min(34, effectiveOffset * -16));
          const opacity = Math.max(0.22, 1 - abs * 0.34);
          const zIndex = Math.round(30 - abs * 10);
          const cover = getProjectCover(project, idx);

          return (
            <motion.button
              key={project.id}
              type="button"
              onClick={() => {
                if (didDragRef.current) return;
                if (isCenter) {
                  onSelectProject(project);
                } else {
                  setActiveIndex(idx);
                  setTickKey((k) => k + 1);
                }
              }}
              aria-label={
                isCenter
                  ? `Inspect ${project.title}`
                  : `Show project: ${project.title}`
              }
              initial={false}
              animate={{
                x: `${xPercent}%`,
                scale,
                rotateY,
                opacity,
                zIndex,
              }}
              transition={
                isDragging
                  ? { duration: 0 }
                  : { duration: 0.52, ease: EASE_SMOOTH }
              }
              style={{ transformStyle: 'preserve-3d' }}
              className={`group absolute flex h-[305px] w-[225px] flex-col overflow-hidden rounded-[22px] border text-left shadow-2xl sm:h-[355px] sm:w-[262px] ${
                isCenter
                  ? 'border-[#FFE38A]/55 bg-[#0F0F11] ring-1 ring-[#FFE38A]/25'
                  : 'border-white/12 bg-[#0F0F11]'
              }`}
            >
              {/* Cover Image */}
              <div className="relative h-full w-full overflow-hidden">
                <img
                  src={cover}
                  alt={project.title}
                  draggable={false}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className={`pointer-events-none h-full w-full object-cover transition-transform duration-700 ease-out ${
                    isCenter ? 'scale-[1.01] group-hover:scale-[1.06]' : 'scale-100'
                  }`}
                />
                <div
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/45 to-black/25"
                  aria-hidden="true"
                />

                {/* Top Badge (LIVE / Featured on ZapLink or Center Index) */}
                {isCenter && (
                  <span className="absolute right-3 top-3 rounded-full bg-[#FFE38A] px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-[#1C1D20] uppercase shadow">
                    {project.liveUrl ? 'LIVE' : project.number}
                  </span>
                )}

                {/* Center Gold Play/Inspect Medallion */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span
                    className={`flex h-12 w-12 items-center justify-center rounded-full transition-transform duration-300 ${
                      isCenter
                        ? 'bg-[#FFE38A] text-[#1C1D20] shadow-lg shadow-[#FFE38A]/25 group-hover:scale-110'
                        : 'bg-black/55 text-white/75 backdrop-blur-sm'
                    }`}
                  >
                    {project.liveUrl ? (
                      <ArrowUpRight className="h-5 w-5" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                  </span>
                </div>

                {/* Bottom Card Title & Stack */}
                <div className="absolute inset-x-0 bottom-0 p-4 text-center">
                  <p className="font-serif-editorial truncate text-xl leading-tight text-[#F2F4F1]">
                    {project.title}
                  </p>
                  <p className="mt-1 truncate font-mono text-[10px] tracking-[0.12em] text-[#D0D3CF]/80 uppercase">
                    {project.categoryDisplay} · {project.status}
                  </p>
                </div>
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Subtle Gesture Hint */}
      <p className="mt-1 text-center font-mono text-[10px] tracking-[0.14em] text-[var(--muted)]/80 uppercase">
        Swipe or drag cards · Use arrows or buttons
      </p>

      {/* Bottom Media-Deck Control Pill (Exact Replica of Reference Control Bar) */}
      <div className="relative z-40 mx-auto mt-4 flex w-full max-w-[680px] flex-wrap items-center justify-between gap-3 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 px-3 py-2 shadow-xl sm:flex-nowrap sm:px-4">
        {/* Transport Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous project"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setIsPlaying((prev) => !prev)}
            aria-label={isPlaying ? 'Pause slideshow' : 'Play slideshow'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink)] transition-colors hover:bg-[var(--surface-2)]"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next project"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Center Active Project Deck + Golden Progress Rail */}
        <button
          type="button"
          onClick={() => onSelectProject(activeProject)}
          className="group relative flex min-w-0 flex-1 items-center gap-3 overflow-hidden rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-left transition-colors hover:border-[var(--accent)]/50"
        >
          <img
            src={activeCover}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="h-7 w-7 shrink-0 rounded-md object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-[var(--ink)]">
              {activeProject.title}
            </p>
            <p className="truncate text-[10px] text-[var(--muted)]">
              {activeProject.technologies.slice(0, 3).join(' · ')}
            </p>
          </div>

          {/* Subtle Equalizer Activity Bars */}
          <div className="hidden items-end gap-[2px] pr-1 sm:flex" aria-hidden="true">
            <span
              className={`h-3 w-[2px] rounded-full bg-[var(--accent)] ${
                isPlaying ? 'animate-eq-1' : 'scale-y-50'
              }`}
            />
            <span
              className={`h-3 w-[2px] rounded-full bg-[var(--accent)] ${
                isPlaying ? 'animate-eq-2' : 'scale-y-75'
              }`}
            />
            <span
              className={`h-3 w-[2px] rounded-full bg-[var(--accent)] ${
                isPlaying ? 'animate-eq-3' : 'scale-y-50'
              }`}
            />
          </div>

          {/* Animated Auto-Advance Progress Line */}
          {isPlaying && (
            <motion.span
              key={`bar-${tickKey}`}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: AUTO_INTERVAL_MS / 1000, ease: 'linear' }}
              style={{ transformOrigin: '0% 50%' }}
              className="pointer-events-none absolute bottom-0 left-3 right-3 h-[1.5px] bg-[var(--accent)]"
              aria-hidden="true"
            />
          )}
        </button>

        {/* Counter + Inspect Action */}
        <div className="flex items-center gap-2 pr-1">
          <span className="font-mono text-[11px] text-[var(--muted)] tabular-nums">
            {String(activeIndex + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
          </span>
          <button
            type="button"
            onClick={() => onSelectProject(activeProject)}
            aria-label={`Open ${activeProject.title} details`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
          >
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
