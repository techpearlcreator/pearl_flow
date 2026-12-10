import React, { useState } from 'react';

interface BlackPearlOrbProps {
  className?: string;
  isRecording?: boolean;
  isProcessing?: boolean;
}

/**
 * Exact monochrome obsidian Black Pearl inspired by kannaiah.dev's `.portfolio-logo-pearl`
 * dot (inverted black-pearl depth with subtle 30%/24% pinpoint pearl highlight, plus
 * 720-degree elastic roll-pop animation on mount, hover, or dictation state change).
 */
export const BlackPearlOrb: React.FC<BlackPearlOrbProps> = ({
  className = 'h-5 w-5',
  isRecording = false,
  isProcessing = false,
}) => {
  const [rollKey, setRollKey] = useState(0);

  return (
    <span
      onMouseEnter={() => setRollKey((k) => k + 1)}
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
    >
      {(isRecording || isProcessing) && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-full border animate-pearl-ripple ${
            isRecording ? 'border-red-400/80' : 'border-emerald-400/80'
          }`}
        />
      )}

      <span
        key={`${rollKey}-${isRecording ? 'rec' : 'idle'}`}
        aria-hidden="true"
        className={`black-pearl-sphere block h-full w-full rounded-full animate-pearl-roll transition-shadow ${
          isRecording
            ? 'ring-2 ring-red-500/85'
            : isProcessing
            ? 'ring-2 ring-emerald-400/85'
            : ''
        }`}
      />
    </span>
  );
};
