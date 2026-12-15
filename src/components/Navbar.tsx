import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useScroll, useSpring } from 'framer-motion';
import { Moon, Sun } from 'lucide-react';
import { PERSONAL_PROFILE } from '../data/portfolio';
import { resolveMediaUrl } from '../utils/publicApi';
import { EASE_SMOOTH, SlotRollText } from './MotionPrimitives';

const NAV_ITEMS = [
  { id: 'about', num: '01', label: 'About' },
  { id: 'work', num: '02', label: 'Work' },
  { id: 'now', num: '03', label: 'Now' },
  { id: 'notes', num: '04', label: 'Notes' },
] as const;

interface NavbarProps {
  activeSection: string;
  onNavigate: (sectionId: string) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  portraitUrl?: string;
  name?: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeSection,
  onNavigate,
  isDark,
  onToggleTheme,
  portraitUrl,
  name,
}) => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const barRef = useRef<HTMLElement | null>(null);

  const displayPortrait = resolveMediaUrl(portraitUrl || PERSONAL_PROFILE.portraitUrl);
  const displayName = name || PERSONAL_PROFILE.name;

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 32,
    restDelta: 0.001,
  });

  useEffect(() => {
    let rafId = 0;
    const handleScroll = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        setScrolled(window.scrollY > 12);
        rafId = 0;
      });
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const handleDocClick = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };

    document.addEventListener('click', handleDocClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('click', handleDocClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [mobileMenuOpen]);

  const handleLinkClick = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    onNavigate(id);
  };

  return (
    <header
      ref={barRef}
      data-open={mobileMenuOpen ? 'true' : 'false'}
      style={{
        backgroundColor: scrolled ? 'var(--glass-solid)' : 'var(--header-scrolled)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
      }}
      className="fixed top-0 left-0 right-0 z-50 border-b border-[var(--border)] transition-colors duration-300"
    >
      {/* 120fps Golden Top Reading Progress Rail */}
      <motion.div
        aria-hidden="true"
        className="accent-gradient pointer-events-none absolute top-0 left-0 right-0 h-[2px]"
        style={{ scaleX: smoothProgress, transformOrigin: '0% 50%' }}
      />

      <div className="relative mx-auto flex h-[70px] max-w-[1160px] items-center justify-between gap-4 px-5 sm:px-8">
        {/* Zone 1: Circular Portrait Avatar + Name */}
        <a
          href="/"
          onClick={(e) => handleLinkClick(e, 'home')}
          aria-current={activeSection === 'home' ? 'page' : undefined}
          className="group inline-flex items-center gap-3 whitespace-nowrap shrink-0 text-[var(--ink)]"
          aria-label={`${displayName} — Home`}
        >
          <span className="relative h-8 w-8 overflow-hidden rounded-full border border-[var(--border-strong)] bg-[var(--surface)] transition-transform duration-300 group-hover:scale-105">
            <img
              src={displayPortrait}
              alt=""
              aria-hidden="true"
              width={32}
              height={32}
              className="h-full w-full object-cover object-top"
            />
          </span>
          <span className="text-[14.5px] font-semibold tracking-tight text-[var(--ink)]">
            <SlotRollText hoverClassName="text-[var(--accent)]">{displayName}</SlotRollText>
          </span>
        </a>

        {/* Zone 2 & 3: Numbered Editorial Links + Resume + Let's talk + Theme Toggle */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          <nav className="hidden lg:flex items-center gap-1" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const active = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={`/${item.id}`}
                  aria-current={active ? 'page' : undefined}
                  onClick={(e) => handleLinkClick(e, item.id)}
                  className={`group relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] whitespace-nowrap shrink-0 transition-colors duration-200 ${
                    active ? 'text-[var(--ink)] font-medium' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-active-pill"
                      transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                      className="absolute inset-0 rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)]"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={`relative z-10 font-mono text-[10px] transition-colors duration-200 ${
                      active ? 'text-[var(--accent)]' : 'text-[var(--muted)]/80 group-hover:text-[var(--accent)]'
                    }`}
                  >
                    {item.num}
                  </span>
                  <SlotRollText className="relative z-10" hoverClassName="text-[var(--ink)]">
                    {item.label}
                  </SlotRollText>
                </a>
              );
            })}
          </nav>

          <a
            href="/contact"
            aria-current={activeSection === 'contact' ? 'page' : undefined}
            onClick={(e) => handleLinkClick(e, 'contact')}
            className="group btn-pill-solid hidden sm:inline-flex h-10 items-center justify-center px-5 text-[13px] font-medium whitespace-nowrap shrink-0"
          >
            <SlotRollText>Let&apos;s talk</SlotRollText>
          </a>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-pressed={isDark}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink)] transition-colors duration-200 hover:border-[var(--accent)] hover:text-[var(--accent)]"
          >
            {isDark ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>

          {/* Mobile Hamburger */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMobileMenuOpen((prev) => !prev);
            }}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink)] transition-colors hover:border-[var(--accent)] lg:hidden"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls="menu-sheet"
          >
            <svg viewBox="0 0 20 14" className="h-[46%] w-[46%]" fill="none" aria-hidden="true">
              {mobileMenuOpen ? (
                <path
                  d="M3 1.5L17 12.5M17 1.5L3 12.5"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              ) : (
                <path
                  d="M0 1h20M0 7h20M0 13h20"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              )}
            </svg>
          </button>
        </div>

        {/* Animated Mobile Menu Sheet */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.nav
              id="menu-sheet"
              aria-label="Mobile navigation"
              initial={{ opacity: 0, y: -10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.97 }}
              transition={{ duration: 0.24, ease: EASE_SMOOTH }}
              className="absolute right-5 top-[calc(100%+8px)] z-50 min-w-[240px] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-2.5 shadow-2xl sm:right-8 lg:hidden"
            >
              <div className="flex flex-col gap-0.5">
                <a
                  href="/"
                  aria-current={activeSection === 'home' ? 'page' : undefined}
                  onClick={(e) => handleLinkClick(e, 'home')}
                  className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm transition-colors ${
                    activeSection === 'home'
                      ? 'bg-[var(--surface-2)] font-medium text-[var(--ink)]'
                      : 'text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]'
                  }`}
                >
                  <span className="font-mono text-[10px] text-[var(--accent)]">00</span>
                  <span>Home</span>
                </a>
                {NAV_ITEMS.map((item, idx) => {
                  const active = activeSection === item.id;
                  return (
                    <motion.a
                      key={item.id}
                      href={`/${item.id}`}
                      aria-current={active ? 'page' : undefined}
                      onClick={(e) => handleLinkClick(e, item.id)}
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.2, delay: idx * 0.035, ease: EASE_SMOOTH }}
                      className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm transition-colors ${
                        active
                          ? 'bg-[var(--surface-2)] font-medium text-[var(--ink)]'
                          : 'text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <span className="font-mono text-[10px] text-[var(--accent)]">{item.num}</span>
                      <span>{item.label}</span>
                    </motion.a>
                  );
                })}

                <a
                  href="/contact"
                  aria-current={activeSection === 'contact' ? 'page' : undefined}
                  onClick={(e) => handleLinkClick(e, 'contact')}
                  className="btn-pill-solid mt-2 flex h-10 w-full items-center justify-center text-sm font-medium"
                >
                  Let&apos;s talk
                </a>
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </div>
    </header>
  );
};
