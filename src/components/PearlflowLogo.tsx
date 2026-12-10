import React, { useId } from 'react';

interface PearlflowMarkProps {
  className?: string;
}

/**
 * Corporate Pearlflow "Flow P" vector brand mark: architectural ivory-to-emerald
 * ribbon cradling the signature obsidian black pearl.
 */
export const PearlflowMark: React.FC<PearlflowMarkProps> = ({
  className = 'h-7 w-7 rounded-lg',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bgId = `pf-bg-${uid}`;
  const ribbonId = `pf-ribbon-${uid}`;
  const pearlId = `pf-pearl-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 shadow-xs ${className}`}
    >
      <defs>
        <linearGradient id={bgId} x1="10" y1="8" x2="112" y2="116" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#14151B" />
          <stop offset="100%" stopColor="#070709" />
        </linearGradient>
        <linearGradient id={ribbonId} x1="34" y1="22" x2="92" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="62%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#10B981" />
        </linearGradient>
        <radialGradient id={pearlId} cx="35%" cy="30%" r="68%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="26%" stopColor="#64748B" />
          <stop offset="65%" stopColor="#111827" />
          <stop offset="100%" stopColor="#020617" />
        </radialGradient>
      </defs>
      <rect width="120" height="120" rx="28" fill={`url(#${bgId})`} />
      <rect
        x="1.5"
        y="1.5"
        width="117"
        height="117"
        rx="26.5"
        stroke="#FFFFFF"
        strokeOpacity="0.14"
        strokeWidth="1.5"
      />
      <path
        d="M40 94V32C40 27.6 43.6 24 48 24H65C80.5 24 91 34.1 91 48.5C91 62.9 80.5 73 65 73H52"
        stroke={`url(#${ribbonId})`}
        strokeWidth="11"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="65"
        cy="48.5"
        r="11.5"
        fill={`url(#${pearlId})`}
        stroke="#FFFFFF"
        strokeOpacity="0.3"
        strokeWidth="1.2"
      />
      <circle cx="61.5" cy="45" r="2.7" fill="#FFFFFF" opacity="0.92" />
    </svg>
  );
};

interface PearlflowLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
}

export const PearlflowLogo: React.FC<PearlflowLogoProps> = ({
  size = 'md',
  showWordmark = true,
}) => {
  const boxSizes = {
    sm: 'h-6 w-6 rounded-lg',
    md: 'h-7 w-7 rounded-lg',
    lg: 'h-9 w-9 rounded-xl',
  };

  const textSizes = {
    sm: 'text-sm',
    md: 'text-base',
    lg: 'text-lg',
  };

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <PearlflowMark className={boxSizes[size]} />

      {showWordmark && (
        <span
          className={`font-display font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 ${textSizes[size]}`}
        >
          Pearlflow
        </span>
      )}
    </span>
  );
};
