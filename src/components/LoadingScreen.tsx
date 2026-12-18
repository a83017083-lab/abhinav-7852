import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface LoadingScreenProps {
  onComplete: () => void;
}

const WORDS = ['Build', 'Automate', 'Ship'];
const DURATION_MS = 3200;

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ onComplete }) => {
  const [progress, setProgress] = useState(0);
  const [wordIndex, setWordIndex] = useState(0);

  useEffect(() => {
    let rafId = 0;
    let doneTimer = 0;
    let startTime: number | null = null;

    const tick = (now: number) => {
      if (startTime === null) startTime = now;
      const elapsed = Math.max(0, now - startTime);
      const t = Math.min(elapsed / DURATION_MS, 1);
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const pct = Math.max(0, Math.min(100, Math.round(eased * 100)));
      setProgress(pct);

      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        doneTimer = window.setTimeout(onComplete, 480);
      }
    };

    rafId = requestAnimationFrame(tick);
    const wordInterval = window.setInterval(() => {
      setWordIndex((prev) => (prev + 1) % WORDS.length);
    }, 1050);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(doneTimer);
      window.clearInterval(wordInterval);
    };
  }, [onComplete]);

  return (
    <motion.div
      key="loading-screen"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.85, ease: [0.22, 1, 0.36, 1] } }}
      className="fixed inset-0 z-[9999] flex flex-col justify-between bg-[#000000] p-8 text-[#F2F4F1] md:p-12"
      aria-label="Loading Abhinav Kumar Studio"
    >
      <div className="flex items-center justify-between text-xs text-[#8D9197]">
        <span className="font-medium text-[#F2F4F1]">Abhinav Kumar</span>
        <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#FFE38A]">
          AI Systems Studio
        </span>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center">
        <AnimatePresence mode="wait">
          <motion.span
            key={WORDS[wordIndex]}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            className="font-serif-editorial italic text-5xl text-[#FFE38A] sm:text-6xl"
          >
            {WORDS[wordIndex]}.
          </motion.span>
        </AnimatePresence>
      </div>

      <div className="w-full">
        <div className="mb-3 flex items-center justify-between font-mono text-xs text-[#8D9197] tabular-nums">
          <span>Preparing workspace</span>
          <span>{String(progress).padStart(3, '0')}%</span>
        </div>
        <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="accent-gradient h-full origin-left will-change-transform"
            style={{ transform: `scaleX(${progress / 100})` }}
          />
        </div>
      </div>
    </motion.div>
  );
};
