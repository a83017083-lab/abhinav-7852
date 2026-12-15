import React from 'react';

interface LogoProps {
  className?: string;
  size?: number;
}

/**
 * Original geometric AK Monogram — Abhinav Kumar Personal Identity.
 * Crisp white geometric letterforms with an electric-blue architectural wedge.
 * Strictly separate from ZapLink and startup branding.
 */
export const AkLogo: React.FC<LogoProps> = ({ className = '', size = 36 }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="1.5"
        y="1.5"
        width="61"
        height="61"
        rx="14"
        fill="#07090E"
        stroke="url(#ak-frame-grad)"
        strokeWidth="1.5"
      />
      {/* Letter A — architectural angled left stem and sharp crossbar */}
      <path
        d="M11.5 46L22.8 18H28.4L34.2 33.4L30.8 41.2L25.5 26.2L20.3 39.2H26.8L25 43.4H18.5L17.4 46H11.5Z"
        fill="#FFFFFF"
      />
      {/* Electric-blue diagonal bridge connecting A to K */}
      <path d="M26.8 39.2L35 28.4V34.2L29.6 41.2L26.8 39.2Z" fill="#00A8FF" />
      {/* Letter K — vertical stem and bold geometric arms */}
      <path
        d="M36 18H41.4V29.8L50.8 18H56.8L46.7 30.7L57.2 46H50.9L43 34.4L41.4 36.4V46H36V18Z"
        fill="#FFFFFF"
      />
      {/* Signature electric-blue baseline accent */}
      <rect x="11.5" y="50.5" width="45.5" height="2" rx="1" fill="url(#ak-bar-grad)" />
      <defs>
        <linearGradient id="ak-frame-grad" x1="2" y1="2" x2="62" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3B82F6" stopOpacity="0.65" />
          <stop offset="0.5" stopColor="#262C3B" />
          <stop offset="1" stopColor="#00A8FF" stopOpacity="0.8" />
        </linearGradient>
        <linearGradient id="ak-bar-grad" x1="11.5" y1="51.5" x2="57" y2="51.5" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3B82F6" />
          <stop offset="1" stopColor="#00A8FF" />
        </linearGradient>
      </defs>
    </svg>
  );
};

/**
 * Dedicated ZapLink Product Logo — completely separate from the AK personal monogram.
 */
export const ZapLinkLogo: React.FC<LogoProps> = ({ className = '', size = 36 }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="48" height="48" rx="12" fill="#0A1324" />
      <rect x="0.75" y="0.75" width="46.5" height="46.5" rx="11.25" stroke="#3B82F6" strokeOpacity="0.35" strokeWidth="1.5" />
      {/* Interlocked link arc */}
      <path
        d="M19 29.5L15.5 33C13.567 34.933 10.433 34.933 8.5 33C6.567 31.067 6.567 27.933 8.5 26L14 20.5C15.933 18.567 19.067 18.567 21 20.5"
        stroke="#93C5FD"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M29 18.5L32.5 15C34.433 13.067 37.567 13.067 39.5 15C41.433 16.933 41.433 20.067 39.5 22L34 27.5C32.067 29.433 28.933 29.433 27 27.5"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Lightning bolt core */}
      <path
        d="M26.5 12L18.5 25H24.2L21.5 36L29.5 23H23.8L26.5 12Z"
        fill="#00A8FF"
      />
    </svg>
  );
};

/**
 * Dedicated VECTORA AI Startup Mark.
 */
export const VectoraLogo: React.FC<LogoProps> = ({ className = '', size = 40 }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="48" height="48" rx="12" fill="#0B111E" stroke="#1E293B" strokeWidth="1.5" />
      <path d="M12 14L24 36L36 14" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M18.5 14L24 24.5L29.5 14" stroke="#00A8FF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24" cy="36" r="2.5" fill="#00A8FF" />
    </svg>
  );
};

/**
 * Dedicated S³AI+ Startup Placeholder Mark.
 */
export const S3AiLogo: React.FC<LogoProps> = ({ className = '', size = 40 }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="48" height="48" rx="12" fill="#0B0D12" stroke="#242A38" strokeWidth="1.5" strokeDasharray="3 3" />
      <text
        x="24"
        y="28.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="13.5"
        fontWeight="600"
        fontFamily="Inter, sans-serif"
      >
        S³+
      </text>
      <circle cx="38" cy="11" r="2" fill="#3B82F6" />
    </svg>
  );
};
