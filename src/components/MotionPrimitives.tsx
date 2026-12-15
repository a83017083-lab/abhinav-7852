import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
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
 * GPU-composited 3D springy scroll reveal matching the reference site's pose/rise motion.
 */
export const Reveal: React.FC<RevealProps> = ({
  children,
  delay = 0,
  y = 26,
  duration = 0.72,
  className = '',
  ...rest
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 'some' });
  const reduced = useReducedMotion();

  return (
    <div ref={ref} className={`perspective-1000 ${className}`}>
      <motion.div
        initial={reduced ? { opacity: 1 } : { opacity: 0, y, rotateX: 4, scale: 0.98 }}
        animate={
          inView || reduced
            ? { opacity: 1, y: 0, rotateX: 0, scale: 1 }
            : { opacity: 0, y, rotateX: 4, scale: 0.98 }
        }
        transition={{ duration: reduced ? 0 : duration, delay: reduced ? 0 : delay, ease: EASE_SMOOTH }}
        className="h-full"
        {...rest}
      >
        {children}
      </motion.div>
    </div>
  );
};

interface ScrollParallaxProps {
  children: React.ReactNode;
  offset?: number;
  className?: string;
}

/**
 * Smooth vertical scroll-linked parallax wrapper (moves elements up/down as you scroll)
 * matching the reference site's vertical depth choreography. Disabled under reduced motion.
 */
export const ScrollParallax: React.FC<ScrollParallaxProps> = ({
  children,
  offset = 32,
  className = '',
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 26,
    mass: 0.3,
  });
  const y = useTransform(smoothProgress, [0, 1], reduced ? [0, 0] : [offset, -offset]);

  return (
    <div ref={ref} className={className}>
      <motion.div style={{ y }} className="h-full will-change-transform">
        {children}
      </motion.div>
    </div>
  );
};

interface Tilt3DProps {
  children: React.ReactNode;
  maxTilt?: number;
  className?: string;
}

/**
 * Interactive 3D perspective tilt wrapper matching the reference portrait and feature cards.
 */
export const Tilt3D: React.FC<Tilt3DProps> = ({
  children,
  maxTilt = 7,
  className = '',
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();
  const rawRx = useMotionValue(0);
  const rawRy = useMotionValue(0);
  const rotateX = useSpring(rawRx, { stiffness: 220, damping: 22, mass: 0.5 });
  const rotateY = useSpring(rawRy, { stiffness: 220, damping: 22, mass: 0.5 });

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType !== 'mouse' || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5;
    const py = (e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5;
    rawRx.set(-py * maxTilt * 2);
    rawRy.set(px * maxTilt * 2);
  };

  const handleLeave = () => {
    rawRx.set(0);
    rawRy.set(0);
  };

  return (
    <div ref={ref} className={`perspective-1000 ${className}`} onPointerMove={handleMove} onPointerLeave={handleLeave}>
      <motion.div
        style={reduced ? undefined : { rotateX, rotateY, transformStyle: 'preserve-3d' }}
        className="h-full"
      >
        {children}
      </motion.div>
    </div>
  );
};

interface RevealLineProps {
  children: React.ReactNode;
  delay?: number;
  stagger?: number;
  className?: string;
}

/**
 * Recursively splits React children into animated words while preserving inline
 * tags like <em className="italic text-[var(--accent)]">...</em> cleanly.
 */
function renderAnimatedWords(
  nodes: React.ReactNode,
  inView: boolean,
  reduced: boolean,
  baseDelay: number,
  stagger: number,
  counter: { current: number }
): React.ReactNode {
  return React.Children.map(nodes, (child) => {
    if (typeof child === 'string') {
      const parts = child.split(/(\s+)/);
      return parts.map((part, i) => {
        if (!part) return null;
        if (/^\s+$/.test(part)) {
          return <React.Fragment key={`sp-${counter.current}-${i}`}>{part}</React.Fragment>;
        }
        const wordIdx = counter.current++;
        return (
          <span
            key={`w-${wordIdx}`}
            className="inline-block overflow-hidden align-bottom pb-[0.14em] -mb-[0.14em] pr-[0.06em] -mr-[0.06em]"
          >
            <motion.span
              className="reveal-word-glyph inline-block will-change-transform"
              initial={
                reduced
                  ? { opacity: 1 }
                  : { y: '112%', rotateX: 22, opacity: 0, filter: 'blur(5px)' }
              }
              animate={
                inView || reduced
                  ? { y: '0%', rotateX: 0, opacity: 1, filter: 'blur(0px)' }
                  : { y: '112%', rotateX: 22, opacity: 0, filter: 'blur(5px)' }
              }
              transition={{
                duration: reduced ? 0 : 0.78,
                delay: reduced ? 0 : baseDelay + wordIdx * stagger,
                ease: EASE_REVEAL,
              }}
              style={{ transformOrigin: '50% 100%' }}
            >
              {part}
            </motion.span>
          </span>
        );
      });
    }

    if (typeof child === 'number') {
      const wordIdx = counter.current++;
      return (
        <span
          key={`n-${wordIdx}`}
          className="inline-block overflow-hidden align-bottom pb-[0.14em] -mb-[0.14em]"
        >
          <motion.span
            className="reveal-word-glyph inline-block will-change-transform"
            initial={
              reduced
                ? { opacity: 1 }
                : { y: '112%', rotateX: 22, opacity: 0, filter: 'blur(5px)' }
            }
            animate={
              inView || reduced
                ? { y: '0%', rotateX: 0, opacity: 1, filter: 'blur(0px)' }
                : { y: '112%', rotateX: 22, opacity: 0, filter: 'blur(5px)' }
            }
            transition={{
              duration: reduced ? 0 : 0.78,
              delay: reduced ? 0 : baseDelay + wordIdx * stagger,
              ease: EASE_REVEAL,
            }}
            style={{ transformOrigin: '50% 100%' }}
          >
            {child}
          </motion.span>
        </span>
      );
    }

    if (React.isValidElement<{ children?: React.ReactNode }>(child)) {
      const clonedChildren = renderAnimatedWords(
        child.props.children,
        inView,
        reduced,
        baseDelay,
        stagger,
        counter
      );
      return React.cloneElement(child, undefined, clonedChildren);
    }

    return child;
  });
}

/**
 * Kinetic word-by-word masked editorial headline reveal with subtle 3D rotation
 * and blur-to-sharp focus settle. Preserves inline <em> gold italic accents.
 */
export const RevealLine: React.FC<RevealLineProps> = ({
  children,
  delay = 0,
  stagger = 0.048,
  className = '',
}) => {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 'some' });
  const reduced = Boolean(useReducedMotion());

  if (reduced) {
    return <span className={`block ${className}`}>{children}</span>;
  }

  const counter = { current: 0 };

  return (
    <span ref={ref} className={`perspective-1000 block ${className}`}>
      {renderAnimatedWords(children, inView, reduced, delay, stagger, counter)}
    </span>
  );
};

interface EyebrowRevealProps {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}

/**
 * Tactile letter-spacing contraction reveal for uppercase Geist Mono eyebrows.
 */
export const EyebrowReveal: React.FC<EyebrowRevealProps> = ({
  children,
  delay = 0,
  className = '',
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 'some' });
  const reduced = Boolean(useReducedMotion());

  return (
    <div ref={ref} className={className}>
      <motion.div
        initial={reduced ? { opacity: 1 } : { opacity: 0, y: 10, letterSpacing: '0.32em' }}
        animate={
          inView || reduced
            ? { opacity: 1, y: 0, letterSpacing: '0.18em' }
            : { opacity: 0, y: 10, letterSpacing: '0.32em' }
        }
        transition={{ duration: reduced ? 0 : 0.72, delay: reduced ? 0 : delay, ease: EASE_SMOOTH }}
      >
        {children}
      </motion.div>
    </div>
  );
};

interface CountUpStatProps {
  value: string;
  durationMs?: number;
  className?: string;
}

/**
 * Smooth editorial count-up numeral with leading-zero preservation (01, 02, 11, 17).
 * Uses tabular numerals and vertical settle without bottom clipping.
 */
export const CountUpStat: React.FC<CountUpStatProps> = ({
  value,
  durationMs = 950,
  className = '',
}) => {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 'some' });
  const reduced = Boolean(useReducedMotion());
  const match = value.match(/^([^0-9]*)(\d+)(.*)$/);
  const targetNum = match ? Number.parseInt(match[2], 10) : null;
  const padLen = match ? match[2].length : 0;
  const prefix = match ? match[1] : '';
  const suffix = match ? match[3] : '';

  const [displayValue, setDisplayValue] = useState<string>(value);

  useEffect(() => {
    if (reduced || targetNum === null || !inView) {
      setDisplayValue(value);
      return;
    }

    let rafId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / durationMs, 1);
      // Ease out quintic for editorial deceleration
      const eased = 1 - Math.pow(1 - progress, 4);
      const current = Math.round(eased * targetNum);
      const formatted = String(current).padStart(padLen, '0');
      setDisplayValue(`${prefix}${formatted}${suffix}`);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplayValue(value);
      }
    };

    setDisplayValue(`${prefix}${'0'.repeat(Math.max(1, padLen))}${suffix}`);
    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [inView, reduced, targetNum, padLen, prefix, suffix, value, durationMs]);

  return (
    <motion.span
      ref={ref}
      initial={reduced ? { opacity: 1 } : { opacity: 0, y: 12 }}
      animate={inView || reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
      transition={{ duration: reduced ? 0 : 0.65, ease: EASE_SMOOTH }}
      className={`inline-block ${className}`}
    >
      {displayValue}
    </motion.span>
  );
};

interface SlotRollTextProps {
  children: React.ReactNode;
  hoverClassName?: string;
  className?: string;
}

/**
 * Vertical slot-roll typography transition triggered by parent `.group` hover/focus.
 */
export const SlotRollText: React.FC<SlotRollTextProps> = ({
  children,
  hoverClassName = '',
  className = '',
}) => (
  <span className={`font-roll-wrap ${className}`}>
    <span className="font-roll-primary">{children}</span>
    <span aria-hidden="true" className={`font-roll-secondary ${hoverClassName}`}>
      {children}
    </span>
  </span>
);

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
 * Editorial dark/light card with warm gold cursor-reactive sheen + subtle 3D hover tilt
 * (zero React re-renders on pointer move).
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
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    el.style.setProperty('--mx', `${x}px`);
    el.style.setProperty('--my', `${y}px`);
    const rx = ((y / Math.max(rect.height, 1)) - 0.5) * -5;
    const ry = ((x / Math.max(rect.width, 1)) - 0.5) * 5;
    el.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-2px)`;
  };

  const handlePointerLeave = () => {
    const el = cardRef.current;
    if (!el) return;
    el.style.transform = '';
  };

  const spotColor =
    accent === 'gold'
      ? 'var(--spot)'
      : 'rgba(242, 244, 241, 0.06)';

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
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
  const reduced = useReducedMotion();
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 260, damping: 20, mass: 0.4 });
  const y = useSpring(rawY, { stiffness: 260, damping: 20, mass: 0.4 });

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType !== 'mouse' || !ref.current) return;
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
      style={reduced ? undefined : { x, y }}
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

const FALLBACK_ROLES = ['AI Developer', 'Entrepreneur', 'AI Builder', 'Problem Solver'];

/**
 * Always-visible rotating role label — never renders blank during transitions (fixes Bug #3).
 */
export const RotatingRoleTicker: React.FC<RotatingRoleTickerProps> = ({
  roles,
  intervalMs = 3000,
}) => {
  const cleanRoles = roles.map((r) => r.trim()).filter(Boolean);
  const list = cleanRoles.length > 0 ? cleanRoles : FALLBACK_ROLES;
  const [index, setIndex] = useState(0);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (list.length <= 1 || reduced) return;

    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % list.length);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [list.length, intervalMs, reduced]);

  const currentRole = list[index % list.length] || 'AI Developer';

  return (
    <span className="relative inline-grid h-[1.45em] items-center overflow-hidden align-middle">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={currentRole}
          initial={reduced ? { opacity: 1 } : { y: '100%', opacity: 0 }}
          animate={{ y: '0%', opacity: 1 }}
          exit={reduced ? { opacity: 0 } : { y: '-100%', opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.36, ease: EASE_SMOOTH }}
          className="col-start-1 row-start-1 inline-block whitespace-nowrap font-mono text-[11px] font-medium tracking-[0.14em] text-[var(--accent)] uppercase"
        >
          {currentRole}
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
            <span className="font-tracking-hover transition-colors duration-300 hover:text-[var(--accent)]">
              {item}
            </span>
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
            <span className="serif-outline serif-outline-interactive inline-block">
              {item}
            </span>
            <span
              className="text-base not-italic text-[var(--accent)] sm:text-xl"
              style={{ WebkitTextStroke: '0px' }}
            >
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
