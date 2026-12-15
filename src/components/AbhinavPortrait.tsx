import React, { useState } from 'react';
import { PERSONAL_PROFILE } from '../data/portfolio';

interface AbhinavPortraitProps {
  variant?: 'medallion' | 'editorial';
  className?: string;
}

/**
 * Displays Abhinav Kumar's real uploaded portrait photograph with balanced editorial framing:
 * - Preserves his actual facial features, glasses, and natural skin tone.
 * - Cleanly frames inside the original outer pale-green border and softens edges into the dark UI.
 */
export const AbhinavPortrait: React.FC<AbhinavPortraitProps> = ({
  variant = 'editorial',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  if (variant === 'medallion') {
    return (
      <div
        className={`relative h-11 w-11 shrink-0 overflow-hidden rounded-full border border-white/20 bg-black ${className}`}
      >
        {!failed ? (
          <>
            <img
              src={PERSONAL_PROFILE.portraitUrl}
              alt="Abhinav Kumar"
              referrerPolicy="no-referrer"
              onError={() => setFailed(true)}
              className="h-full w-full scale-[1.26] object-cover object-[50%_26%] contrast-[1.06] brightness-[0.94] saturate-[0.9]"
            />
            <div
              className="pointer-events-none absolute inset-0 rounded-full"
              style={{
                boxShadow: 'inset 0 0 12px 3px rgba(0, 0, 0, 0.65)',
              }}
              aria-hidden="true"
            />
          </>
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-black text-xs font-semibold text-white">
            AK
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#08090D] ${className}`}>
      <div className="relative aspect-[4/4] w-full overflow-hidden bg-black">
        {!failed ? (
          <>
            <img
              src={PERSONAL_PROFILE.portraitUrl}
              alt="Abhinav Kumar — Entrepreneur and AI Developer"
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setFailed(true)}
              className="h-full w-full scale-[1.28] object-cover object-[50%_28%] contrast-[1.06] brightness-[0.9] saturate-[0.86]"
            />
            {/* Soft dark studio edge vignette harmonizing the bright photo background smoothly into the obsidian frame */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 62% 62% at 50% 42%, transparent 32%, rgba(4, 7, 14, 0.58) 70%, rgba(8, 9, 13, 0.98) 100%)',
              }}
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#08090D] via-[#08090D]/60 to-transparent"
              aria-hidden="true"
            />
          </>
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[#08090D]">
            <span className="font-display italic text-5xl text-white">AK</span>
          </div>
        )}
      </div>
    </div>
  );
};
