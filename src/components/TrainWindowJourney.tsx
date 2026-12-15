import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Bot,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  Globe,
  Pause,
  Play,
  Rocket,
  Server,
  Sparkles,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import type { JourneyStop, LearningJourneyArea } from '../data/portfolio';
import { Reveal } from './MotionPrimitives';

interface TrainWindowJourneyProps {
  stops: JourneyStop[];
  learningAreas: LearningJourneyArea[];
}

type JourneyTrack = 'journey' | 'learning';

interface UnifiedTrainStop {
  id: string;
  step: string;
  shortTitle: string;
  railLabel: string;
  dateRange: string;
  phase: string;
  badge: string;
  isCurrent: boolean;
  isDateUnavailable?: boolean;
  summary?: string;
  skills?: string[];
  icon?: LucideIcon;
}

const LEARNING_RAIL_LABELS: Record<string, string> = {
  'n8n-automation': 'n8n Auto',
  'ai-agents-development': 'AI Agents',
  'ai-prompt-engineering': 'Prompt Eng',
  'python-backend-development': 'Python API',
  'web-development': 'Web Dev',
  'database-integrations': 'Databases',
  'startup-product-building': 'Startups',
};

const LEARNING_ICONS: Record<string, LucideIcon> = {
  'n8n-automation': Workflow,
  'ai-agents-development': Bot,
  'ai-prompt-engineering': Sparkles,
  'python-backend-development': Server,
  'web-development': Globe,
  'database-integrations': Database,
  'startup-product-building': Rocket,
};

const TRANSIT_DURATION_MS = 850;
const AUTO_ADVANCE_MS = 5600;

export const TrainWindowJourney: React.FC<TrainWindowJourneyProps> = ({
  stops,
  learningAreas,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [activeTrack, setActiveTrack] = useState<JourneyTrack>('journey');
  const [activeIndex, setActiveIndex] = useState(0);
  const [targetIndex, setTargetIndex] = useState(0);
  const [phase, setPhase] = useState<'arrived' | 'traveling'>('arrived');
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);
  const [direction, setDirection] = useState<1 | -1>(1);

  const transitTimerRef = useRef<number | null>(null);

  const clearTransitTimer = () => {
    if (transitTimerRef.current !== null) {
      window.clearTimeout(transitTimerRef.current);
      transitTimerRef.current = null;
    }
  };

  const trackStops = useMemo<UnifiedTrainStop[]>(() => {
    if (activeTrack === 'journey') {
      return stops.map((s) => ({
        id: s.id,
        step: s.step,
        shortTitle: s.shortTitle,
        railLabel: s.railLabel,
        dateRange: s.dateRange,
        phase: s.phase,
        badge: s.badge,
        isCurrent: s.isCurrent,
        isDateUnavailable: false,
        summary: s.summary,
      }));
    }
    return learningAreas.map((area) => ({
      id: area.id,
      step: area.number,
      shortTitle: area.title,
      railLabel: LEARNING_RAIL_LABELS[area.id] ?? area.title,
      dateRange: area.dateLabel,
      phase: area.title,
      badge: area.dateStatus === 'confirmed' ? 'Confirmed Date' : 'Date Unspecified',
      isCurrent: area.dateStatus === 'confirmed',
      isDateUnavailable: area.dateStatus === 'unavailable',
      skills: area.skills,
      icon: LEARNING_ICONS[area.id] ?? Sparkles,
    }));
  }, [activeTrack, stops, learningAreas]);

  const handleTrackChange = (nextTrack: JourneyTrack) => {
    if (nextTrack === activeTrack) return;
    clearTransitTimer();
    setActiveTrack(nextTrack);
    setActiveIndex(0);
    setTargetIndex(0);
    setPhase('arrived');
    setDirection(1);
  };

  const travelToStop = (nextIdx: number, manual = false) => {
    if (trackStops.length === 0) return;
    const bounded = ((nextIdx % trackStops.length) + trackStops.length) % trackStops.length;
    if (bounded === activeIndex && phase === 'arrived') {
      if (manual) setIsAutoPlaying(false);
      return;
    }

    if (manual) {
      setIsAutoPlaying(false);
    }

    clearTransitTimer();
    setDirection(bounded >= activeIndex ? 1 : -1);
    setTargetIndex(bounded);

    if (prefersReducedMotion) {
      setActiveIndex(bounded);
      setPhase('arrived');
      return;
    }

    setPhase('traveling');
    transitTimerRef.current = window.setTimeout(() => {
      setActiveIndex(bounded);
      setPhase('arrived');
      transitTimerRef.current = null;
    }, TRANSIT_DURATION_MS);
  };

  useEffect(() => {
    if (!isAutoPlaying || prefersReducedMotion || trackStops.length <= 1) return;

    const timer = window.setInterval(() => {
      setTargetIndex((prevTarget) => {
        const nextIdx = (prevTarget + 1) % trackStops.length;
        clearTransitTimer();
        setDirection(1);
        setPhase('traveling');
        transitTimerRef.current = window.setTimeout(() => {
          setActiveIndex(nextIdx);
          setPhase('arrived');
          transitTimerRef.current = null;
        }, TRANSIT_DURATION_MS);
        return nextIdx;
      });
    }, AUTO_ADVANCE_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, [isAutoPlaying, prefersReducedMotion, trackStops.length, activeTrack]);

  useEffect(() => {
    return () => clearTransitTimer();
  }, []);

  if (trackStops.length === 0) return null;

  const safeActiveIdx = Math.min(activeIndex, trackStops.length - 1);
  const safeTargetIdx = Math.min(targetIndex, trackStops.length - 1);
  const activeStop = trackStops[safeActiveIdx] ?? trackStops[0];
  const upcomingStop = trackStops[safeTargetIdx] ?? activeStop;
  const isTraveling = phase === 'traveling';
  const ActiveIcon = activeStop.icon;

  const stopCount = trackStops.length;
  const edgeOffsetPct = 50 / stopCount;
  const progressWidthPct = stopCount > 1 ? (safeTargetIdx / stopCount) * 100 : 0;

  const statusText = isTraveling
    ? `NEXT STOP · ${upcomingStop.shortTitle.toUpperCase()}`
    : `NOW AT · ${activeStop.shortTitle.toUpperCase()} · STOP ${safeActiveIdx + 1} OF ${stopCount}`;

  return (
    <div className="mt-24" data-testid="train-window-journey">
      {/* Header matching Reference: WHERE / The road so far. */}
      <div className="text-center">
        <p className="font-mono text-[11px] tracking-[0.22em] text-[var(--accent)] uppercase">
          {activeTrack === 'journey' ? 'Where' : 'My Top 7 Learning Areas'}
        </p>
        <h3 className="font-serif-editorial mt-2 text-4xl leading-[1.04] text-[var(--ink)] sm:text-6xl">
          The road <em className="italic text-[var(--accent)]">so far.</em>
        </h3>
        <p className="mx-auto mt-3 max-w-xl text-xs leading-relaxed text-[var(--muted)] sm:text-sm">
          {activeTrack === 'journey'
            ? 'Ride through my milestones — from NCC and BCC to Python AI/ML, S³AI+, and Vectorai.tech.'
            : 'My Journey in AI, Automation, Development & Entrepreneurship — 7 core learning stops.'}
        </p>

        {/* Clean Train Route Switcher (My Journey 4 Stops <-> Top 7 Learning Areas 7 Stops) */}
        <div
          role="group"
          aria-label="Select train journey route"
          className="mt-6 inline-flex flex-wrap items-center justify-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] p-1 shadow-sm"
        >
          <button
            type="button"
            aria-pressed={activeTrack === 'journey'}
            onClick={() => handleTrackChange('journey')}
            className={`rounded-full px-4 py-2 text-xs font-medium transition-all duration-200 sm:px-5 ${
              activeTrack === 'journey'
                ? 'bg-[var(--sun)] text-[var(--on-sun)] shadow-sm'
                : 'text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            My Journey ({stops.length})
          </button>
          <button
            type="button"
            aria-pressed={activeTrack === 'learning'}
            onClick={() => handleTrackChange('learning')}
            className={`rounded-full px-4 py-2 text-xs font-medium transition-all duration-200 sm:px-5 ${
              activeTrack === 'learning'
                ? 'bg-[var(--sun)] text-[var(--on-sun)] shadow-sm'
                : 'text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            Top 7 Learning Areas ({learningAreas.length})
          </button>
        </div>
      </div>

      {/* Animated Train Cabin Window Frame */}
      <Reveal delay={0.12} y={24} className="mx-auto mt-9 max-w-[780px]">
        <div
          className="relative overflow-hidden rounded-[28px] border border-white/10 bg-[#181A1F] p-4 pb-11 shadow-2xl sm:rounded-[34px] sm:p-6 sm:pb-14"
          aria-label="Animated train window showing journey milestones"
        >
          {/* Subtle cabin top reflection */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white/[0.05] to-transparent"
          />

          {/* Metallic Inner Window Bezel */}
          <div className="relative rounded-[26px] bg-gradient-to-b from-[#C7CFD8] via-[#A9B2BC] to-[#8C95A0] p-[6px] shadow-[inset_0_2px_4px_rgba(255,255,255,0.45),0_10px_24px_rgba(0,0,0,0.45)] sm:rounded-[32px] sm:p-[8px]">
            <div className="relative aspect-[16/9.6] w-full overflow-hidden rounded-[20px] border-[2px] border-[#15171C] bg-[#9FB5CE] sm:rounded-[24px]">
              {/* Scenic Animated Train Window SVG */}
              <svg
                viewBox="0 0 800 480"
                className="h-full w-full select-none"
                role="img"
                aria-label={`Train window view — ${statusText}`}
                preserveAspectRatio="xMidYMid slice"
              >
                <defs>
                  {/* Warm Dawn Sky Gradient matching reference screenshots */}
                  <linearGradient id="train-sky-grad" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#89A4C4" />
                    <stop offset="46%" stopColor="#C4C9D2" />
                    <stop offset="78%" stopColor="#E9D8C4" />
                    <stop offset="100%" stopColor="#F1DEC4" />
                  </linearGradient>

                  {/* Distant Mountain Gradient */}
                  <linearGradient id="train-mtn-far" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#A6AEBF" />
                    <stop offset="100%" stopColor="#C5C4CF" />
                  </linearGradient>

                  {/* Mid Mountain Gradient */}
                  <linearGradient id="train-mtn-near" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#7A84A0" />
                    <stop offset="100%" stopColor="#9FA6BA" />
                  </linearGradient>

                  {/* Rolling Green Hill Gradient */}
                  <linearGradient id="train-hill-grad" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#8AA86B" />
                    <stop offset="100%" stopColor="#6D8F56" />
                  </linearGradient>

                  {/* Warm Sun Glow */}
                  <radialGradient id="train-sun-glow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#FFF7D6" stopOpacity="0.95" />
                    <stop offset="55%" stopColor="#F5E5B8" stopOpacity="0.55" />
                    <stop offset="100%" stopColor="#F5E5B8" stopOpacity="0" />
                  </radialGradient>

                  {/* Subtle Window Glass Diagonal Glare */}
                  <linearGradient id="train-glass-glare" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.18" />
                    <stop offset="48%" stopColor="#FFFFFF" stopOpacity="0.04" />
                    <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                  </linearGradient>
                </defs>

                {/* 1. Sky Backdrop */}
                <rect x="0" y="0" width="800" height="480" fill="url(#train-sky-grad)" />

                {/* 2. Warm Sun in upper right */}
                <circle cx="678" cy="112" r="78" fill="url(#train-sun-glow)" />
                <circle cx="678" cy="112" r="42" fill="#F8EBC7" opacity="0.95" />

                {/* 3. Drifting Warm Peach Clouds (Slowest Parallax Layer) */}
                <g
                  className={`train-layer-clouds ${isTraveling ? 'train-fast' : 'train-cruise'}`}
                >
                  {[0, 800].map((offset) => (
                    <g key={`clouds-${offset}`} transform={`translate(${offset}, 0)`}>
                      <path
                        d="M55 58 C65 36, 118 32, 142 46 C168 38, 224 44, 240 66 L52 66 Z"
                        fill="#E8C9A9"
                        opacity="0.72"
                      />
                      <path
                        d="M445 104 C460 88, 504 86, 528 98 C550 92, 588 96, 602 110 L440 110 Z"
                        fill="#ECCEAE"
                        opacity="0.62"
                      />
                      <path
                        d="M275 130 C286 118, 322 117, 340 126 C356 122, 382 126, 392 135 L270 135 Z"
                        fill="#F0D8BE"
                        opacity="0.5"
                      />
                    </g>
                  ))}
                </g>

                {/* 4. Distant Snow-Capped Mountain Range (Slow Parallax) */}
                <g
                  className={`train-layer-mountains ${isTraveling ? 'train-fast' : 'train-paused'}`}
                >
                  {[0, 800].map((offset) => (
                    <g key={`mtn-${offset}`} transform={`translate(${offset}, 0)`}>
                      <polygon points="0,335 120,188 235,335" fill="url(#train-mtn-far)" />
                      <polygon points="270,335 415,172 555,335" fill="url(#train-mtn-far)" />
                      <polygon points="515,335 660,152 800,335" fill="url(#train-mtn-far)" />
                      <polygon points="-20,348 82,196 198,348" fill="url(#train-mtn-near)" />
                      <polygon
                        points="82,196 58,232 74,225 84,236 96,224 108,233"
                        fill="#F8F9FC"
                        opacity="0.92"
                      />
                      <polygon points="135,348 256,162 392,348" fill="url(#train-mtn-near)" />
                      <polygon
                        points="256,162 225,210 245,200 258,215 272,201 290,211"
                        fill="#F8F9FC"
                        opacity="0.95"
                      />
                      <polygon points="352,348 455,212 565,348" fill="#8690AA" />
                      <polygon
                        points="455,212 435,238 450,232 460,242 475,235"
                        fill="#F8F9FC"
                        opacity="0.82"
                      />
                      <polygon points="612,348 730,178 830,348" fill="url(#train-mtn-near)" />
                      <polygon
                        points="730,178 703,218 721,210 733,222 746,210 760,218"
                        fill="#F8F9FC"
                        opacity="0.92"
                      />
                    </g>
                  ))}
                </g>

                {/* 5. Rolling Hills & Pine/Deciduous Forest (Medium Parallax) */}
                <g
                  className={`train-layer-hills ${isTraveling ? 'train-fast' : 'train-paused'}`}
                >
                  {[0, 800].map((offset) => (
                    <g key={`hills-${offset}`} transform={`translate(${offset}, 0)`}>
                      <path
                        d="M0,334 Q140,285 280,316 T560,310 T800,334 L800,402 L0,402 Z"
                        fill="url(#train-hill-grad)"
                      />
                      <path
                        d="M0,356 Q190,322 390,348 T800,342 L800,402 L0,402 Z"
                        fill="#7D9E61"
                        opacity="0.85"
                      />
                      <rect x="0" y="388" width="800" height="14" fill="#D4C77B" />

                      <rect x="34" y="352" width="5" height="38" fill="#2A4030" />
                      <circle cx="36" cy="342" r="21" fill="#3B5B44" />
                      <circle cx="52" cy="350" r="14" fill="#466B50" />

                      <polygon points="88,312 68,378 108,378" fill="#35553E" />
                      <rect x="86" y="376" width="5" height="14" fill="#24382A" />

                      <rect x="128" y="358" width="4" height="32" fill="#2A4030" />
                      <circle cx="130" cy="352" r="15" fill="#43654B" />

                      <polygon points="212,320 194,380 230,380" fill="#2F4D38" />
                      <rect x="210" y="378" width="4" height="12" fill="#213527" />

                      <rect x="255" y="346" width="6" height="44" fill="#293E2F" />
                      <circle cx="258" cy="336" r="24" fill="#3C5E46" />
                      <circle cx="278" cy="346" r="18" fill="#4B7154" />
                      <circle cx="238" cy="352" r="15" fill="#32503B" />

                      <polygon points="354,316 334,380 374,380" fill="#365740" />
                      <polygon points="384,324 366,382 402,382" fill="#2C4935" />
                      <rect x="352" y="378" width="4" height="12" fill="#213527" />
                      <rect x="382" y="380" width="4" height="10" fill="#213527" />

                      <rect x="444" y="348" width="6" height="42" fill="#2A4030" />
                      <circle cx="447" cy="338" r="22" fill="#3F6249" />
                      <circle cx="468" cy="350" r="16" fill="#4F7559" />

                      <polygon points="538,314 518,378 558,378" fill="#314F3A" />
                      <rect x="536" y="376" width="5" height="14" fill="#213527" />

                      <rect x="615" y="352" width="5" height="38" fill="#293E2F" />
                      <circle cx="617" cy="342" r="19" fill="#3E6148" />
                      <circle cx="635" cy="352" r="14" fill="#4E7357" />

                      <polygon points="706,318 686,380 726,380" fill="#35553E" />
                      <polygon points="742,306 718,382 766,382" fill="#2B4734" />
                      <rect x="704" y="378" width="4" height="12" fill="#213527" />
                      <rect x="740" y="380" width="5" height="10" fill="#213527" />
                    </g>
                  ))}
                </g>

                {/* 6. Track / Roadside Gravel Bed */}
                <rect x="0" y="402" width="800" height="78" fill="#7D818B" />
                <rect x="0" y="402" width="800" height="5" fill="#989CA6" />

                {/* 7. Passing Utility Poles & Sagging Power Lines (Fastest Parallax) */}
                <g
                  className={`train-layer-poles ${isTraveling ? 'train-fast' : 'train-paused'}`}
                >
                  {[0, 800].map((offset) => (
                    <g key={`poles-${offset}`} transform={`translate(${offset}, 0)`}>
                      <path
                        d="M0,104 Q325,134 650,94 Q725,112 800,104"
                        fill="none"
                        stroke="#25322C"
                        strokeWidth="2.2"
                        opacity="0.72"
                      />
                      <path
                        d="M0,122 Q325,152 650,112 Q725,130 800,122"
                        fill="none"
                        stroke="#25322C"
                        strokeWidth="1.8"
                        opacity="0.58"
                      />
                      <rect x="646" y="64" width="11" height="340" fill="#26362C" />
                      <rect x="612" y="92" width="80" height="8" rx="2" fill="#26362C" />
                      <rect x="622" y="84" width="4" height="10" fill="#1C2720" />
                      <rect x="678" y="84" width="4" height="10" fill="#1C2720" />
                      <rect x="615" y="106" width="8" height="298" fill="#1F282B" />
                      <ellipse cx="619" cy="108" rx="12" ry="6" fill="#2A3438" />
                    </g>
                  ))}
                </g>

                {/* 8. Diagonal Window Glass Reflections */}
                <polygon points="35,0 160,0 0,210 0,85" fill="url(#train-glass-glare)" />
                <polygon
                  points="210,0 265,0 45,320 0,320"
                  fill="url(#train-glass-glare)"
                  opacity="0.65"
                />
              </svg>

              {/* Roadside Station Signboard on Twin Posts */}
              <div className="pointer-events-none absolute inset-x-0 bottom-[16%] flex justify-center">
                <AnimatePresence mode="wait">
                  {!isTraveling && (
                    <motion.div
                      key={`${activeTrack}-${activeStop.id}`}
                      initial={
                        prefersReducedMotion
                          ? { opacity: 1 }
                          : { x: direction === 1 ? 260 : -260, opacity: 0 }
                      }
                      animate={{ x: 0, opacity: 1 }}
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { x: direction === 1 ? -260 : 260, opacity: 0 }
                      }
                      transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
                      className="flex w-[78%] max-w-[460px] flex-col items-center"
                    >
                      {/* Obsidian Gold/Blue-Bordered Station Signboard */}
                      <div
                        className={`w-full rounded-[14px] border-[1.75px] bg-[#0F0F11]/96 px-3.5 py-2.5 text-center shadow-[0_14px_30px_rgba(0,0,0,0.45)] sm:rounded-[18px] sm:px-7 sm:py-5 ${
                          activeStop.isDateUnavailable
                            ? 'border-[#AAB4BE]/70 border-dashed'
                            : 'border-[#FFE38A]/85'
                        }`}
                      >
                        <p
                          className={`font-mono text-[9.5px] tracking-[0.16em] uppercase sm:text-[11px] sm:tracking-[0.18em] ${
                            activeStop.isDateUnavailable
                              ? 'italic text-[#D0D3CF]'
                              : 'text-[#FFE38A]'
                          }`}
                        >
                          {activeTrack === 'learning'
                            ? `${activeStop.step} · ${activeStop.dateRange}`
                            : activeStop.dateRange}
                        </p>
                        <p className="mt-1 text-sm font-semibold leading-snug tracking-tight text-[#F7F7F5] sm:mt-1.5 sm:text-2xl">
                          {activeStop.shortTitle}
                        </p>
                      </div>

                      {/* Twin Roadside Support Posts planted cleanly into track edge */}
                      <div aria-hidden="true" className="flex w-[76%] justify-between">
                        <span className="h-9 w-[6px] bg-[#1E242B] shadow-sm sm:h-24 sm:w-[9px]" />
                        <span className="h-9 w-[6px] bg-[#1E242B] shadow-sm sm:h-24 sm:w-[9px]" />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* Dark Cabin Windowsill Ledge */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-7 h-[3px] bg-white/[0.11] sm:bottom-9"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-[#111317] sm:h-9"
          />

          {/* Steaming White Coffee Cup & Saucer on Right Sill */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-8 bottom-3.5 z-20 sm:right-14 sm:bottom-4.5"
          >
            <svg width="74" height="72" viewBox="0 0 74 72" fill="none">
              <path
                d="M27 28 C23 20, 31 14, 27 6"
                stroke="#F5F5F2"
                strokeWidth="2.1"
                strokeLinecap="round"
                opacity="0.45"
                className="train-steam-a"
              />
              <path
                d="M38 26 C34 17, 43 11, 38 3"
                stroke="#F5F5F2"
                strokeWidth="2.1"
                strokeLinecap="round"
                opacity="0.38"
                className="train-steam-b"
              />
              <path
                d="M49 40 C58 40, 58 54, 48 54"
                stroke="#EAECEF"
                strokeWidth="3.6"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M17 35 L51 35 L47 60 C46.5 62.5, 44.5 64, 42 64 L26 64 C23.5 64, 21.5 62.5, 21 60 Z"
                fill="#F7F8FA"
              />
              <ellipse cx="34" cy="35" rx="17" ry="3.2" fill="#4A2F1D" />
              <path
                d="M42 36 L49 36 L45.5 61 C45 62.8, 43.5 63.8, 41.5 64 L39 64 Z"
                fill="#DCE1E8"
                opacity="0.7"
              />
              <ellipse cx="35" cy="65.5" rx="25" ry="4.2" fill="#E3E7EE" />
              <ellipse cx="35" cy="64.5" rx="19" ry="2.2" fill="#FFFFFF" opacity="0.8" />
            </svg>
          </div>
        </div>
      </Reveal>

      {/* Interactive Dashed Horizontal Station Rail (Dynamic 4-Stop or 7-Stop Track) */}
      <div className="mx-auto mt-9 max-w-[780px]">
        <div className="relative">
          {/* Dashed background rail aligned dynamically to first & last station node centers */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[11px] border-t-2 border-dashed border-[var(--border-strong)]"
            style={{
              left: `${edgeOffsetPct}%`,
              right: `${edgeOffsetPct}%`,
            }}
          />

          {/* Gold progress overlay rail */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[11px] border-t-2 border-[var(--accent)] transition-all duration-500 ease-out"
            style={{
              left: `${edgeOffsetPct}%`,
              width: `${progressWidthPct}%`,
            }}
          />

          <div
            className={`relative grid ${
              stopCount === 7
                ? 'grid-cols-7 gap-1 sm:gap-2'
                : 'grid-cols-4 gap-1.5 sm:gap-4'
            }`}
            role="group"
            aria-label={activeTrack === 'journey' ? 'Journey stops' : 'Top 7 learning stops'}
          >
            {trackStops.map((stop, idx) => {
              const isSelected = idx === safeActiveIdx && !isTraveling;
              const isTarget = idx === safeTargetIdx;
              const isPassed = idx < safeTargetIdx;

              return (
                <button
                  key={stop.id}
                  type="button"
                  aria-pressed={isTarget}
                  aria-label={`${stop.step} ${stop.shortTitle} (${stop.dateRange})`}
                  onClick={() => travelToStop(idx, true)}
                  className="group flex flex-col items-center text-center focus-visible:outline-none"
                >
                  {/* Circular Station Node (Dashed outline if date unavailable in learning track) */}
                  <span
                    className={`relative z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 transition-all duration-300 ${
                      stop.isDateUnavailable && !isSelected
                        ? 'border-dashed'
                        : ''
                    } ${
                      isSelected
                        ? 'scale-110 border-[var(--accent)] bg-[var(--accent)] shadow-[0_0_0_5px_var(--accent-soft)]'
                        : isTarget
                          ? 'scale-105 border-[var(--accent)] bg-[var(--surface)]'
                          : isPassed
                            ? 'border-[var(--accent)] bg-[var(--bg)]'
                            : 'border-[var(--border-strong)] bg-[var(--bg)] group-hover:border-[var(--accent)]'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full transition-colors ${
                        isSelected
                          ? 'bg-[var(--btn-solid-ink)]'
                          : isPassed || isTarget
                            ? 'bg-[var(--accent)]'
                            : 'bg-transparent group-hover:bg-[var(--accent)]/60'
                      }`}
                    />
                  </span>

                  {/* Station Label */}
                  <span
                    className={`mt-2.5 leading-tight font-semibold transition-colors ${
                      stopCount === 7
                        ? 'text-[10px] sm:text-xs'
                        : 'text-[11px] sm:text-sm'
                    } ${
                      isTarget
                        ? 'text-[var(--ink)]'
                        : 'text-[var(--muted)] group-hover:text-[var(--ink)]'
                    }`}
                  >
                    {stopCount === 7 ? (
                      <>
                        <span className="font-mono sm:hidden">{stop.step}</span>
                        <span className="hidden sm:inline">{stop.railLabel}</span>
                      </>
                    ) : (
                      stop.railLabel
                    )}
                  </span>

                  {/* Station Date */}
                  <span
                    className={`mt-1 font-mono uppercase transition-colors ${
                      stopCount === 7
                        ? 'hidden text-[9px] tracking-[0.04em] sm:block'
                        : 'text-[9px] tracking-[0.06em] sm:text-[10.5px] sm:tracking-[0.12em]'
                    } ${
                      stop.isDateUnavailable
                        ? 'italic text-[var(--muted)]'
                        : stop.isCurrent || isTarget
                          ? 'text-[var(--accent)]'
                          : 'text-[var(--muted)]'
                    }`}
                  >
                    {stopCount === 7
                      ? stop.isDateUnavailable
                        ? 'N/A'
                        : stop.dateRange.replace(' onwards', '+')
                      : stop.dateRange}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Status Ticker + Prev/Next + Auto-Ride Controls */}
        <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <p
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-2 text-center font-mono text-[10px] tracking-[0.15em] text-[var(--muted)] uppercase sm:text-[11px]"
          >
            <span
              aria-hidden="true"
              className={`h-2.5 w-2.5 shrink-0 rounded-full transition-colors ${
                isTraveling
                  ? 'animate-pulse bg-[var(--accent)]'
                  : 'bg-[var(--ink-soft)]'
              }`}
            />
            <span>{statusText}</span>
          </p>

          <div className="inline-flex items-center gap-2">
            <button
              type="button"
              onClick={() => travelToStop(safeTargetIdx - 1, true)}
              aria-label="Previous stop"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--muted)] transition-colors hover:border-[var(--accent)] hover:text-[var(--ink)]"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setIsAutoPlaying((prev) => !prev)}
              aria-label={isAutoPlaying ? 'Pause automatic journey ride' : 'Resume automatic journey ride'}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1 font-mono text-[10px] tracking-[0.12em] text-[var(--muted)] uppercase transition-colors hover:border-[var(--accent)] hover:text-[var(--ink)]"
            >
              {isAutoPlaying ? (
                <>
                  <Pause className="h-2.5 w-2.5 text-[var(--accent)]" />
                  <span>Auto</span>
                </>
              ) : (
                <>
                  <Play className="h-2.5 w-2.5 text-[var(--accent)]" />
                  <span>Play</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => travelToStop(safeTargetIdx + 1, true)}
              aria-label="Next stop"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--muted)] transition-colors hover:border-[var(--accent)] hover:text-[var(--ink)]"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Active Stop Editorial Detail Card */}
        <div className="mt-6">
          <AnimatePresence mode="wait">
            <motion.article
              key={`${activeTrack}-${activeStop.id}`}
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              data-testid="train-active-stop-card"
              className="rounded-[24px] border border-[var(--border-strong)] bg-[var(--surface)] p-6 shadow-sm sm:p-8"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span
                  className={`inline-flex items-center gap-1.5 font-mono text-[11px] tracking-[0.14em] uppercase ${
                    activeStop.isDateUnavailable
                      ? 'italic text-[var(--muted)]'
                      : 'text-[var(--accent)]'
                  }`}
                >
                  {activeTrack === 'learning' &&
                    (activeStop.isDateUnavailable ? (
                      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ))}
                  <span>
                    {activeStop.step} · {activeStop.dateRange}
                  </span>
                </span>

                <span
                  className={`rounded-full border px-3 py-1 font-mono text-[10px] tracking-[0.14em] uppercase ${
                    activeStop.isDateUnavailable
                      ? 'border-dashed border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--muted)]'
                      : activeStop.isCurrent
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--muted)]'
                  }`}
                >
                  {activeStop.badge}
                </span>
              </div>

              <div className="mt-3 flex items-center gap-3">
                {ActiveIcon && (
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--accent)]"
                  >
                    <ActiveIcon className="h-5 w-5" strokeWidth={1.8} />
                  </span>
                )}
                <h4 className="font-serif-editorial text-3xl leading-tight text-[var(--ink)] sm:text-4xl">
                  {activeStop.phase}
                </h4>
              </div>

              {activeStop.summary && (
                <p className="mt-3 text-sm leading-relaxed text-[var(--muted)] sm:text-base">
                  {activeStop.summary}
                </p>
              )}

              {activeStop.skills && activeStop.skills.length > 0 && (
                <ul
                  aria-label={`${activeStop.phase} skills`}
                  className="mt-5 grid grid-cols-1 gap-x-6 gap-y-2.5 border-t border-[var(--border)] pt-4 sm:grid-cols-2"
                >
                  {activeStop.skills.map((skill) => (
                    <li
                      key={skill}
                      className="flex items-start gap-2.5 text-sm leading-snug text-[var(--ink-soft)]"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-[2px] bg-[var(--accent)]"
                      />
                      <span>{skill}</span>
                    </li>
                  ))}
                </ul>
              )}
            </motion.article>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
