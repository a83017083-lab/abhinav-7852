import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useInView,
  useMotionValue,
  useSpring,
  type HTMLMotionProps,
} from 'framer-motion';

export const EASE_SMOOTH: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const EASE_REVEAL: [number, number, number, number] = [0.18, 0.85, 0.26, 1];

interface RevealProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  duration?: number;
  className?: string;
}

/**
 * GPU-composited scroll reveal observing a static outer ref so fast jumps never miss intersection.
 */
export const Reveal: React.FC<RevealProps> = ({
  children,
  delay = 0,
  y = 24,
  duration = 0.72,
  className = '',
  ...rest
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 'some' });

  return (
    <div ref={ref} className={className}>
      <motion.div
        initial={{ opacity: 0, y, scale: 0.985 }}
        animate={inView ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y, scale: 0.985 }}
        transition={{ duration, delay, ease: EASE_SMOOTH }}
        className="h-full"
        {...rest}
      >
        {children}
      </motion.div>
    </div>
  );
};

interface RevealLineProps {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}

/**
 * Masked editorial headline reveal observing the static mask wrapper.
 */
export const RevealLine: React.FC<RevealLineProps> = ({
  children,
  delay = 0,
  className = '',
}) => {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 'some' });

  return (
    <span ref={ref} className={`block overflow-hidden pb-[0.14em] -mb-[0.14em] ${className}`}>
      <motion.span
        className="block"
        initial={{ y: '104%', opacity: 0 }}
        animate={inView ? { y: '0%', opacity: 1 } : { y: '104%', opacity: 0 }}
        transition={{ duration: 0.86, delay, ease: EASE_REVEAL }}
      >
        {children}
      </motion.span>
    </span>
  );
};

interface AnimatedSectionBeamProps {
  className?: string;
}

export const AnimatedSectionBeam: React.FC<AnimatedSectionBeamProps> = ({
  className = '',
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 'some' });

  return (
    <div ref={ref} className={className}>
      <motion.div
        aria-hidden="true"
        initial={{ scaleX: 0, opacity: 0 }}
        animate={inView ? { scaleX: 1, opacity: 1 } : { scaleX: 0, opacity: 0 }}
        transition={{ duration: 0.95, ease: EASE_SMOOTH }}
        style={{ transformOrigin: '0% 50%' }}
        className="h-px w-full bg-gradient-to-r from-[var(--accent)]/40 via-[var(--border)] to-transparent"
      />
    </div>
  );
};

interface SpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  accent?: 'gold' | 'neutral';
  interactive?: boolean;
}

/**
 * Editorial dark/light card with warm gold cursor-reactive sheen (zero React re-renders on move).
 */
export const SpotlightCard: React.FC<SpotlightCardProps> = ({
  children,
  className = '',
  accent = 'gold',
  interactive = true,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || e.pointerType !== 'mouse') return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    el.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  const spotColor =
    accent === 'gold'
      ? 'var(--spot)'
      : 'rgba(242, 244, 241, 0.06)';

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      style={{ '--spot-color': spotColor } as React.CSSProperties}
      className={`spotlight-card relative overflow-hidden rounded-[22px] border border-[var(--border)] bg-[var(--surface)] transition-[border-color,transform] duration-300 ease-out hover:border-[var(--border-strong)] ${
        interactive ? 'hover:-translate-y-0.5' : ''
      } ${className}`}
    >
      <div className="spotlight-sheen pointer-events-none absolute inset-0 z-0" aria-hidden="true" />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
};

interface MagneticWrapProps {
  children: React.ReactNode;
  strength?: number;
  className?: string;
}

export const MagneticWrap: React.FC<MagneticWrapProps> = ({
  children,
  strength = 0.2,
  className = 'inline-block',
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 260, damping: 20, mass: 0.4 });
  const y = useSpring(rawY, { stiffness: 260, damping: 20, mass: 0.4 });

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    rawX.set((e.clientX - (rect.left + rect.width / 2)) * strength);
    rawY.set((e.clientY - (rect.top + rect.height / 2)) * strength);
  };

  const handleLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  return (
    <motion.div
      ref={ref}
      style={{ x, y }}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface RotatingRoleTickerProps {
  roles: readonly string[];
  intervalMs?: number;
}

export const RotatingRoleTicker: React.FC<RotatingRoleTickerProps> = ({
  roles,
  intervalMs = 2800,
}) => {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (roles.length <= 1) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % roles.length);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [roles.length, intervalMs]);

  return (
    <span className="relative inline-flex h-[1.4em] items-center overflow-hidden align-middle">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={roles[index]}
          initial={{ y: '95%', opacity: 0 }}
          animate={{ y: '0%', opacity: 1 }}
          exit={{ y: '-95%', opacity: 0 }}
          transition={{ duration: 0.5, ease: EASE_SMOOTH }}
          className="inline-block whitespace-nowrap font-mono text-[11px] tracking-[0.14em] text-[var(--accent)] uppercase"
        >
          {roles[index]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
};

interface DoubleEditorialMarqueeProps {
  topItems: readonly string[];
  bottomItems: readonly string[];
}

/**
 * Exact replica of the reference site's iconic 2-row counter-scrolling Instrument Serif marquee:
 * Top row: solid large serif + gold stars (scrolls left)
 * Bottom row: outlined italic serif + gold stars (scrolls right)
 */
export const DoubleEditorialMarquee: React.FC<DoubleEditorialMarqueeProps> = ({
  topItems,
  bottomItems,
}) => {
  const topTrack = [...topItems, ...topItems, ...topItems, ...topItems];
  const bottomTrack = [...bottomItems, ...bottomItems, ...bottomItems, ...bottomItems];

  return (
    <div
      className="marquee-group relative overflow-hidden py-10 sm:py-14 select-none"
      aria-hidden="true"
    >
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-[var(--bg)] to-transparent sm:w-28" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-[var(--bg)] to-transparent sm:w-28" />

      {/* Top Row — Solid Display Serif */}
      <div className="marquee-row-left flex w-max items-center gap-7 sm:gap-10">
        {topTrack.map((item, idx) => (
          <span
            key={`top-${item}-${idx}`}
            className="font-serif-editorial flex items-center gap-7 text-4xl leading-none text-[var(--ink)] sm:gap-10 sm:text-6xl"
          >
            <span>{item}</span>
            <span className="text-base text-[var(--accent)] sm:text-xl">✦</span>
          </span>
        ))}
      </div>

      {/* Bottom Row — Outlined Italic Display Serif scrolling opposite */}
      <div className="marquee-row-right mt-2.5 flex w-max items-center gap-7 sm:mt-3.5 sm:gap-10">
        {bottomTrack.map((item, idx) => (
          <span
            key={`bot-${item}-${idx}`}
            className="serif-outline italic flex items-center gap-7 text-4xl leading-none sm:gap-10 sm:text-6xl"
          >
            <span>{item}</span>
            <span className="text-base not-italic text-[var(--accent)] sm:text-xl" style={{ WebkitTextStroke: '0px' }}>
              ✦
            </span>
          </span>
        ))}
      </div>
    </div>
  );
};

/**
 * Subtle warm-gold desktop cursor ambient light (zero React re-renders).
 */
export const AmbientCursorGlow: React.FC = () => {
  const glowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const finePointer = window.matchMedia('(pointer: fine)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!finePointer || reduced) return;

    const el = glowRef.current;
    if (!el) return;

    let targetX = -500;
    let targetY = -500;
    let currentX = -500;
    let currentY = -500;
    let rafId = 0;
    let active = false;

    const tick = () => {
      currentX += (targetX - currentX) * 0.14;
      currentY += (targetY - currentY) * 0.14;
      el.style.transform = `translate3d(${currentX - 220}px, ${currentY - 220}px, 0)`;

      if (Math.abs(targetX - currentX) > 0.3 || Math.abs(targetY - currentY) > 0.3) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const handleMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      targetX = e.clientX;
      targetY = e.clientY;
      if (!active) {
        active = true;
        currentX = targetX;
        currentY = targetY;
        el.style.opacity = '1';
      }
      if (!rafId) rafId = requestAnimationFrame(tick);
    };

    const handleLeave = () => {
      active = false;
      el.style.opacity = '0';
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    document.addEventListener('pointerleave', handleLeave);

    return () => {
      window.removeEventListener('pointermove', handleMove);
      document.removeEventListener('pointerleave', handleLeave);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      ref={glowRef}
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-30 hidden h-[440px] w-[440px] rounded-full opacity-0 transition-opacity duration-500 md:block"
      style={{
        background:
          'radial-gradient(circle, rgba(255,227,138,0.08) 0%, rgba(255,227,138,0.025) 40%, transparent 70%)',
        willChange: 'transform',
      }}
    />
  );
};
