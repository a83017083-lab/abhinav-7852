import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Github,
  Instagram,
  Linkedin,
} from 'lucide-react';
import { PERSONAL_PROFILE } from '../data/portfolio';
import type { SiteContent } from '../data/siteContent';
import { getSafeResumeUrl, resolveQuickJumpRoute } from '../utils/credentialsLogic';
import { resolveMediaUrl } from '../utils/publicApi';
import { RevealLine, SlotRollText } from './MotionPrimitives';

interface InteractiveSkylineFooterProps {
  onNavigate: (sectionId: string) => void;
  onJumpToSection?: (sectionId: string) => void;
  onCopyEmail: () => void;
  copiedEmail: boolean;
  siteContent?: SiteContent;
}

const SOCIAL_ICON_MAP = {
  github: Github,
  instagram: Instagram,
  linkedin: Linkedin,
} as const;

const BUILDINGS = [
  { x: 26, y: 158, w: 68, h: 122, cols: 3, rows: 6 },
  { x: 102, y: 124, w: 74, h: 156, cols: 3, rows: 8 },
  { x: 184, y: 170, w: 60, h: 110, cols: 3, rows: 5 },
  { x: 252, y: 106, w: 82, h: 174, cols: 4, rows: 9 },
  { x: 344, y: 146, w: 72, h: 134, cols: 3, rows: 7 },
  { x: 424, y: 120, w: 78, h: 160, cols: 4, rows: 8 },
  // Center gap around x: 520..760 for Abhinav's portrait & golden sun halo
  { x: 770, y: 112, w: 82, h: 168, cols: 4, rows: 8 },
  { x: 862, y: 142, w: 70, h: 138, cols: 3, rows: 7 },
  { x: 942, y: 98, w: 84, h: 182, cols: 4, rows: 9 },
  { x: 1036, y: 154, w: 66, h: 126, cols: 3, rows: 6 },
  { x: 1112, y: 118, w: 80, h: 162, cols: 4, rows: 8 },
  { x: 1200, y: 164, w: 64, h: 116, cols: 3, rows: 5 },
];

export const InteractiveSkylineFooter: React.FC<InteractiveSkylineFooterProps> = ({
  onNavigate,
  onJumpToSection,
  onCopyEmail,
  copiedEmail,
  siteContent,
}) => {
  const [jumpQuery, setJumpQuery] = useState('');
  const [cursorSvgX, setCursorSvgX] = useState<number | null>(null);
  const skylineRef = useRef<HTMLDivElement | null>(null);

  const brandMark = siteContent?.profile.brandMark || 'Abhinav Studio';
  const email = siteContent?.profile.email || PERSONAL_PROFILE.email;
  const resumeHref = getSafeResumeUrl(
    siteContent?.profile.resumeUrl,
    PERSONAL_PROFILE.resumeUrl
  );
  const resolvedResumeHref = resumeHref ? resolveMediaUrl(resumeHref) : null;
  const portraitUrl = resolveMediaUrl(siteContent?.profile.portraitUrl || PERSONAL_PROFILE.portraitUrl);
  const socialLinks = siteContent?.profile.socialLinks || PERSONAL_PROFILE.socialLinks;
  const availabilityText =
    siteContent?.profile.availabilityText ||
    siteContent?.footer.availabilityText ||
    '2 slots open for January';
  const farewellHeading = siteContent?.footer.farewellHeading || 'See you';
  const farewellAccent = siteContent?.footer.farewellAccent || 'around.';
  const copyrightText = siteContent?.footer.copyrightText || 'Abhinav Kumar Studio · Built with precision';
  const skylineBannerText =
    siteContent?.footer.skylineBannerText || "OPEN FOR NEW BUILDS ✦ LET'S TALK";

  const handleQuickJump = (e: React.FormEvent) => {
    e.preventDefault();
    const target = resolveQuickJumpRoute(jumpQuery);
    if (target.sectionId && onJumpToSection) {
      onJumpToSection(target.sectionId);
    } else {
      onNavigate(target.page);
    }
    setJumpQuery('');
  };

  const handleSkylineMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!skylineRef.current) return;
    const rect = skylineRef.current.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / Math.max(rect.width, 1);
    setCursorSvgX(ratio * 1280);
  };

  return (
    <footer className="border-t border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]">
      {/* Unified Single Footer Section (Brand + Quick Jump + Contact + Compact Sign-Off Row) */}
      <div className="mx-auto max-w-[1160px] px-5 pt-14 pb-10 sm:px-8 sm:pt-18">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          {/* Col 1: Brand Identity + Live Availability */}
          <div className="md:col-span-4">
            <p className="text-2xl font-bold tracking-tight text-[var(--ink)]">
              {brandMark}
              <span className="text-[var(--accent)]">.</span>
            </p>
            <p className="mt-2.5 text-xs leading-relaxed text-[var(--muted)]">
              Entrepreneur &amp; AI Developer · Co-Founder, VECTORA AI
            </p>
            <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1 font-mono text-[10px] tracking-[0.14em] text-[var(--muted)] uppercase">
              <span className="animate-pulse-ring h-1.5 w-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
              <span>{availabilityText}</span>
            </p>
          </div>

          {/* Col 2: Quick Jump Search + Public Navigation Links */}
          <div className="md:col-span-4">
            <p className="font-mono text-[10px] tracking-[0.18em] text-[var(--muted)] uppercase">
              Explore
            </p>

            <form
              onSubmit={handleQuickJump}
              role="search"
              className="mt-3 flex items-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] p-1.5 pl-4 transition-colors focus-within:border-[var(--accent)]"
            >
              <input
                type="text"
                value={jumpQuery}
                onChange={(e) => setJumpQuery(e.target.value)}
                aria-label="Jump to a section"
                placeholder='Where to? Try "skills" or "work"'
                className="w-full bg-transparent text-xs text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!jumpQuery.trim()}
                aria-label="Jump to section"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--sun)] text-[var(--on-sun)] transition-opacity disabled:opacity-35 hover:opacity-90"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </form>

            <nav
              aria-label="Footer navigation"
              className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--muted)]"
            >
              {[
                { id: 'home', href: '/', label: 'Home' },
                { id: 'about', href: '/about', label: 'About' },
                { id: 'work', href: '/work', label: 'Work' },
                { id: 'now', href: '/now', label: 'Now' },
                { id: 'contact', href: '/contact', label: 'Contact' },
              ].map((item) => (
                <a
                  key={item.id}
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(item.id);
                  }}
                  className="font-underline-glide transition-colors hover:text-[var(--ink)]"
                >
                  {item.label}
                </a>
              ))}
              <a
                href="https://zaplink-lemon.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors hover:text-[var(--accent)]"
              >
                <span className="font-underline-glide">ZapLink</span>
                <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
              </a>
            </nav>
          </div>

          {/* Col 3: Copy Email Pill + Social Circles + Let's talk */}
          <div className="md:col-span-4">
            <p className="font-mono text-[10px] tracking-[0.18em] text-[var(--muted)] uppercase">
              Get in touch
            </p>

            <button
              type="button"
              onClick={onCopyEmail}
              className="mt-3 flex w-full items-center justify-between gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2 text-xs text-[var(--ink)] transition-colors hover:border-[var(--accent)]"
            >
              <span className="truncate font-mono text-[11.5px]">{email}</span>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 font-mono text-[10px] tracking-wider uppercase">
                {copiedEmail ? (
                  <>
                    <Check className="h-3 w-3 text-[var(--accent)]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3 text-[var(--muted)]" />
                    <span>Copy</span>
                  </>
                )}
              </span>
            </button>

            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              {socialLinks.map((social) => {
                const Icon = SOCIAL_ICON_MAP[social.id as keyof typeof SOCIAL_ICON_MAP];
                if (!Icon) return null;
                return (
                  <a
                    key={social.id}
                    href={social.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={social.label}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </a>
                );
              })}

              <a
                href="/contact"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('contact');
                }}
                className="group btn-pill-solid inline-flex h-9 items-center gap-1.5 px-4 text-xs font-medium"
              >
                <SlotRollText>Let&apos;s talk</SlotRollText>
                <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </a>
            </div>
          </div>
        </div>

        {/* Integrated Compact Sign-Off Bar with Download Resume Button */}
        <div
          id="resume-download"
          className="mt-10 flex flex-col gap-5 border-t border-[var(--border)] pt-6 sm:flex-row sm:items-end sm:justify-between"
        >
          <div>
            <h2 className="text-4xl font-semibold tracking-tight text-[var(--ink)] sm:text-5xl">
              <RevealLine delay={0.05}>
                {farewellHeading}{' '}
                <em className="font-serif-editorial gold-italic-shimmer font-normal italic text-[var(--accent)]">
                  {farewellAccent}
                </em>
              </RevealLine>
            </h2>
            <p className="mt-2 font-mono text-[10.5px] text-[var(--muted)]">
              © {new Date().getFullYear()} {copyrightText}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 self-start sm:self-end">
            {resolvedResumeHref && (
              <a
                href={resolvedResumeHref}
                download="Abhinav-Kumar-Resume.pdf"
                className="group btn-pill-solid inline-flex h-10 items-center gap-2 px-5 text-xs font-medium whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <SlotRollText>Download Resume</SlotRollText>
              </a>
            )}

            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="group inline-flex h-10 items-center gap-2 font-mono text-[11px] tracking-[0.16em] text-[var(--muted)] uppercase transition-colors hover:text-[var(--ink)]"
            >
              <SlotRollText hoverClassName="text-[var(--accent)]">Back to top</SlotRollText>
              <ArrowUp className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-y-0.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Signature Interactive Light-Paper Skyline Illustration Band (Exact Reference Match!) */}
      <div
        ref={skylineRef}
        onPointerMove={handleSkylineMove}
        onPointerLeave={() => setCursorSvgX(null)}
        className="relative overflow-hidden border-t border-black/10 bg-[#F2F4F1] text-[#1C1D20] select-none"
      >
        <p className="pointer-events-none absolute right-5 top-3.5 z-20 font-mono text-[9.5px] tracking-[0.16em] text-black/45 uppercase sm:right-8">
          Move your cursor to light up the skyline
        </p>

        {/* Cursor-Follow Warm Spotlight on Skyline */}
        {cursorSvgX !== null && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 z-0 w-72 -translate-x-1/2 opacity-55 transition-opacity duration-300"
            style={{
              left: `${(cursorSvgX / 1280) * 100}%`,
              background:
                'radial-gradient(circle at 50% 65%, rgba(255, 227, 138, 0.55), transparent 72%)',
            }}
          />
        )}

        <div className="relative z-10 mx-auto h-[265px] w-full max-w-[1440px] sm:h-[315px]">
          <svg
            viewBox="0 0 1280 280"
            preserveAspectRatio="xMidYMax slice"
            className="h-full w-full"
            role="img"
            aria-label="Interactive illustrated skyline with VECTORA AI billboard, moving train, clouds, and cursor-lit windows"
          >
            {/* Subtle Ghosted Backdrop Letters */}
            <text
              x="640"
              y="185"
              textAnchor="middle"
              fill="none"
              stroke="rgba(28,29,32,0.06)"
              strokeWidth="1.5"
              fontSize="188"
              fontWeight="700"
              fontFamily="Geist, sans-serif"
              letterSpacing="10"
            >
              ABHINAV.
            </text>

            {/* Drifting Animated Clouds */}
            <g className="animate-sky-cloud-a" fill="none" stroke="rgba(20,20,24,0.42)" strokeWidth="1.3">
              <path d="M55 72 Q65 56 84 62 Q98 48 118 58 Q134 56 140 72 Z" />
            </g>
            <g className="animate-sky-cloud-b" fill="none" stroke="rgba(20,20,24,0.38)" strokeWidth="1.2">
              <path d="M0 52 Q8 40 23 45 Q36 36 52 46 Q63 45 68 54 Z" />
            </g>

            {/* Gliding Birds */}
            <g className="animate-sky-birds" fill="none" stroke="rgba(20,20,24,0.5)" strokeWidth="1.2" strokeLinecap="round">
              <path d="M240 82 Q245 76 250 82 Q255 76 260 82" />
              <path d="M270 72 Q274 68 278 72 Q282 68 286 72" />
              <path d="M980 68 Q985 63 990 68 Q995 63 1000 68" />
            </g>

            {/* Flying Paper Plane + "OPEN FOR NEW BUILDS" Banner */}
            <g className="animate-plane-drift">
              <path
                d="M715 56 L772 42 L755 64 L744 58 L735 66 Z"
                fill="#F2F4F1"
                stroke="#1C1D20"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path d="M772 54 Q790 60 806 54" fill="none" stroke="#1C1D20" strokeWidth="1.2" />
              <rect
                x="808"
                y="40"
                width="274"
                height="26"
                rx="4"
                fill="#F2F4F1"
                stroke="#1C1D20"
                strokeWidth="1.3"
              />
              <text
                x="945"
                y="57"
                textAnchor="middle"
                fill="#1C1D20"
                fontSize="10"
                fontFamily="Geist Mono, monospace"
                letterSpacing="1.6"
              >
                {skylineBannerText}
              </text>
            </g>

            {/* Golden Sun Halo + Rotating Circular Stamp behind Center Portrait */}
            <g transform="translate(640, 215)">
              <circle r="106" fill="#FFE38A" opacity="0.92" />
              <circle
                r="122"
                fill="none"
                stroke="#1C1D20"
                strokeWidth="1"
                strokeDasharray="3 7"
                opacity="0.45"
              />
              <g className="animate-spin-slow">
                <defs>
                  <path
                    id="footer-stamp-path"
                    d="M 0, -134 a 134,134 0 1,1 0,268 a 134,134 0 1,1 0,-268"
                  />
                </defs>
                <text
                  fill="rgba(28,29,32,0.68)"
                  fontSize="9.5"
                  fontFamily="Geist Mono, monospace"
                  letterSpacing="3.4"
                >
                  <textPath href="#footer-stamp-path">
                    ABHINAV KUMAR ✦ ENTREPRENEUR ✦ AI DEVELOPER ✦ VECTORA AI ✦
                  </textPath>
                </text>
              </g>
            </g>

            {/* Cable-Stayed Bridge Left Accent */}
            <g stroke="#141418" strokeWidth="1.15" fill="none" opacity="0.68">
              <path d="M135 280 L158 104 L182 280" />
              <line x1="158" y1="126" x2="45" y2="275" />
              <line x1="158" y1="142" x2="72" y2="275" />
              <line x1="158" y1="158" x2="98" y2="275" />
              <line x1="158" y1="126" x2="268" y2="275" />
              <line x1="158" y1="142" x2="240" y2="275" />
              <line x1="158" y1="158" x2="212" y2="275" />
            </g>

            {/* Architectural Skyline Buildings + Cursor-Lit Golden Windows */}
            {BUILDINGS.map((b, bIdx) => {
              const padX = 10;
              const padY = 12;
              const winW = (b.w - padX * 2 - (b.cols - 1) * 6) / b.cols;
              const winH = 9;
              return (
                <g key={bIdx}>
                  <rect
                    x={b.x}
                    y={b.y}
                    width={b.w}
                    height={b.h}
                    fill="#F2F4F1"
                    stroke="#1C1D20"
                    strokeWidth="1.25"
                  />
                  {Array.from({ length: b.rows }).map((_, r) =>
                    Array.from({ length: b.cols }).map((__, c) => {
                      const wx = b.x + padX + c * (winW + 6);
                      const wy = b.y + padY + r * 16;
                      if (wy + winH > 268) return null;
                      const dist =
                        cursorSvgX !== null ? Math.abs(wx + winW / 2 - cursorSvgX) : 9999;
                      const isAmbientLit = (bIdx + r * 3 + c) % 7 === 0;
                      const isLit = dist < 145 || isAmbientLit;
                      return (
                        <rect
                          key={`${r}-${c}`}
                          x={wx}
                          y={wy}
                          width={winW}
                          height={winH}
                          fill={isLit ? '#FFE38A' : 'transparent'}
                          stroke="#1C1D20"
                          strokeWidth="0.9"
                          opacity={isLit ? 0.96 : 0.45}
                        />
                      );
                    })
                  )}
                </g>
              );
            })}

            {/* VECTORA AI Rooftop Billboard */}
            <g transform="translate(390, 152)">
              <rect
                x="0"
                y="0"
                width="148"
                height="56"
                rx="6"
                fill="#1C1D20"
                stroke="#1C1D20"
                strokeWidth="1.5"
              />
              <text
                x="74"
                y="29"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="16"
                fontWeight="700"
                fontFamily="Geist, sans-serif"
              >
                VECTORA <tspan fill="#FFE38A">AI</tspan>
              </text>
              <text
                x="74"
                y="45"
                textAnchor="middle"
                fill="#A1A1AA"
                fontSize="7.5"
                fontFamily="Geist Mono, monospace"
                letterSpacing="1.8"
              >
                BUILD WHAT&apos;S NEXT
              </text>
            </g>

            {/* Animated Passing Commuter Train on Skyline Foreground */}
            <g className="animate-sky-train">
              <rect x="0" y="261" width="164" height="15" rx="3" fill="#1C1D20" />
              <rect x="10" y="265" width="18" height="6" rx="1" fill="#FFE38A" />
              <rect x="34" y="265" width="18" height="6" rx="1" fill="#FFE38A" />
              <rect x="58" y="265" width="18" height="6" rx="1" fill="#FFE38A" />
              <rect x="88" y="265" width="18" height="6" rx="1" fill="#FFE38A" />
              <rect x="112" y="265" width="18" height="6" rx="1" fill="#FFE38A" />
              <rect x="136" y="265" width="18" height="6" rx="1" fill="#FFE38A" />
            </g>

            {/* Ground Baseline */}
            <line x1="0" y1="278" x2="1280" y2="278" stroke="#141418" strokeWidth="2" />
          </svg>

          {/* Centered Portrait Medallion inside Golden Halo with Hover Greeting Tag */}
          <figure className="group absolute bottom-0 left-1/2 z-10 -translate-x-1/2">
            <span className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-black/15 bg-white/95 px-3 py-1 font-mono text-[10px] font-medium text-[#1C1D20] opacity-0 shadow-md transition-all duration-300 group-hover:-translate-y-1 group-hover:opacity-100">
              Hi, I&apos;m {brandMark}
            </span>
            <div className="h-[155px] w-[132px] overflow-hidden rounded-t-[66px] border-x-2 border-t-2 border-[#141418] bg-[#141418] shadow-lg sm:h-[188px] sm:w-[160px] sm:rounded-t-[80px]">
              <img
                src={portraitUrl}
                alt="Abhinav Kumar"
                loading="lazy"
                decoding="async"
                width={160}
                height={188}
                className="h-full w-full object-cover object-top grayscale contrast-110 transition-transform duration-500 group-hover:scale-105"
              />
            </div>
          </figure>
        </div>
      </div>
    </footer>
  );
};
