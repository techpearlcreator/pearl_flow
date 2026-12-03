import React, { useEffect, useRef } from 'react';

interface AcousticCanvasProps {
  energy: number;
  active: boolean;
  theme: 'dark' | 'light';
}

export const AcousticCanvas: React.FC<AcousticCanvasProps> = ({
  energy,
  active,
  theme,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const energyRef = useRef(energy);
  const activeRef = useRef(active);
  const themeRef = useRef(theme);
  const pointerRef = useRef({ x: 0.5, y: 0.42 });

  energyRef.current = energy;
  activeRef.current = active;
  themeRef.current = theme;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let t = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerRef.current = {
        x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
        y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
      };
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      if (w === 0 || h === 0) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      ctx.clearRect(0, 0, w, h);

      const isDark = themeRef.current === 'dark';
      const isLive = activeRef.current;
      const eVal = energyRef.current;
      const cx = w * (0.5 + (pointerRef.current.x - 0.5) * 0.06);
      const cy = h * (0.48 + (pointerRef.current.y - 0.48) * 0.06);

      // Subtle ambient radial glow
      const glowRadius = Math.min(w, h) * (0.46 + eVal * 0.08);
      const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, glowRadius);
      if (isLive) {
        grad.addColorStop(0, isDark ? 'rgba(16, 185, 129, 0.14)' : 'rgba(16, 185, 129, 0.18)');
        grad.addColorStop(0.55, isDark ? 'rgba(244, 244, 245, 0.04)' : 'rgba(16, 185, 129, 0.05)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else {
        grad.addColorStop(0, isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(16, 185, 129, 0.11)');
        grad.addColorStop(0.6, isDark ? 'rgba(255, 255, 255, 0.02)' : 'rgba(24, 24, 27, 0.03)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Concentric harmonic acoustic rings
      const ringCount = 5;
      const baseR = Math.min(w, h) * 0.14;
      for (let rIdx = 0; rIdx < ringCount; rIdx += 1) {
        const phase = t * (isLive ? 1.8 : 0.6) + rIdx * 0.75;
        const radius = baseR + rIdx * 34 + Math.sin(phase) * (isLive ? 6 + eVal * 18 : 2.5);
        const alpha = (isLive ? (isDark ? 0.22 : 0.30) : isDark ? 0.09 : 0.15) * (1 - rIdx / (ringCount + 1));

        ctx.beginPath();
        const segments = 96;
        for (let s = 0; s <= segments; s += 1) {
          const angle = (s / segments) * Math.PI * 2;
          const harmonic =
            Math.sin(angle * 4 + phase) * (isLive ? 4 + eVal * 14 : 1.5) +
            Math.cos(angle * 7 - phase * 1.3) * (isLive ? 2 + eVal * 6 : 0.8);
          const rr = radius + harmonic;
          const x = cx + Math.cos(angle) * rr;
          const y = cy + Math.sin(angle) * rr;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = isLive
          ? isDark
            ? `rgba(16, 185, 129, ${alpha.toFixed(3)})`
            : `rgba(5, 150, 105, ${alpha.toFixed(3)})`
          : isDark
          ? `rgba(255, 255, 255, ${alpha.toFixed(3)})`
          : `rgba(15, 23, 42, ${alpha.toFixed(3)})`;
        ctx.lineWidth = rIdx === 0 ? 1.4 : 1;
        ctx.stroke();
      }

      // Horizontal precision waveform ribbon along bottom of hero stage
      const lineY = h * 0.82;
      ctx.beginPath();
      const samples = 120;
      for (let i = 0; i <= samples; i += 1) {
        const x = (i / samples) * w;
        const norm = i / samples;
        const envelope = Math.sin(norm * Math.PI);
        const wave =
          Math.sin(norm * 14 - t * (isLive ? 4.2 : 1.4)) *
          Math.cos(norm * 5 + t * 0.9) *
          envelope *
          (isLive ? 16 + eVal * 34 : 5);
        const y = lineY + wave;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = isLive
        ? isDark
          ? 'rgba(52, 211, 153, 0.42)'
          : 'rgba(5, 150, 105, 0.45)'
        : isDark
        ? 'rgba(255, 255, 255, 0.10)'
        : 'rgba(5, 150, 105, 0.22)';
      ctx.lineWidth = 1.25;
      ctx.stroke();

      if (!reducedMotion) {
        t += 0.018;
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
};
