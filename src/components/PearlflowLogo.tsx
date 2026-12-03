import React from 'react';

interface PearlflowLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
}

export const PearlflowLogo: React.FC<PearlflowLogoProps> = ({
  size = 'md',
  showWordmark = true,
}) => {
  const iconSizes = {
    sm: 'h-6 w-6',
    md: 'h-7 w-7',
    lg: 'h-9 w-9',
  };

  const textSizes = {
    sm: 'text-sm',
    md: 'text-base',
    lg: 'text-lg',
  };

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className={`${iconSizes[size]} rounded-lg shrink-0 shadow-xs`}
      >
        <defs>
          <radialGradient id="pearlflowOrb" cx="38%" cy="32%" r="65%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor="#E4E4E7" />
            <stop offset="100%" stopColor="#A1A1AA" />
          </radialGradient>
        </defs>
        <rect width="64" height="64" rx="15" fill="#111113" />
        <rect
          x="1"
          y="1"
          width="62"
          height="62"
          rx="14"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="1.5"
        />
        <rect x="12" y="27" width="3.5" height="10" rx="1.75" fill="#71717A" />
        <rect x="18.5" y="20" width="3.5" height="24" rx="1.75" fill="#D4D4D8" />
        <circle cx="32" cy="32" r="8" fill="url(#pearlflowOrb)" />
        <circle cx="32" cy="32" r="11.5" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
        <rect x="42" y="20" width="3.5" height="24" rx="1.75" fill="#D4D4D8" />
        <rect x="48.5" y="27" width="3.5" height="10" rx="1.75" fill="#71717A" />
      </svg>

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
