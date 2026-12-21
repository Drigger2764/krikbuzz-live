import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { EASE_OUT } from '../motion/tokens';

/**
 * Lazy-loaded SIX celebration overlay:
 * - Crisp SVG ball trajectory arc across the scorebug
 * - Restrained canvas particle burst (max 40 particles, stops within 900ms)
 */
export default function SixCelebration({ triggerId }: { triggerId: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = canvas.offsetWidth;
    const height = canvas.offsetHeight;
    canvas.width = Math.max(1, width * dpr);
    canvas.height = Math.max(1, height * dpr);
    ctx.scale(dpr, dpr);

    // Max 40 restrained brass/emerald sparks radiating from the arc apex.
    const palette = ['#E5A024', '#19B37D', '#F2EFE9'];
    const particles = Array.from({ length: 36 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 36 + (Math.random() - 0.5) * 0.25;
      const speed = 1.6 + Math.random() * 3.4;
      return {
        x: width * 0.84,
        y: height * 0.28,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.8,
        r: 1.5 + Math.random() * 2.2,
        color: palette[i % palette.length],
        life: 0,
      };
    });

    const start = performance.now();
    const maxMs = 880;
    let raf = 0;

    const draw = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / maxMs);
      ctx.clearRect(0, 0, width, height);

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.08;
        ctx.globalAlpha = Math.max(0, 1 - t * 1.15);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r);
      }

      if (t < 1) {
        raf = requestAnimationFrame(draw);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [triggerId]);

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        overflow: 'hidden',
        zIndex: 8,
      }}
    >
      <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
      <svg viewBox="0 0 600 160" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
        <motion.path
          d="M 30 140 Q 290 -18 525 46"
          fill="none"
          stroke="var(--six)"
          strokeWidth="2.5"
          strokeDasharray="6 4"
          initial={{ pathLength: 0, opacity: 0.9 }}
          animate={{ pathLength: 1, opacity: [0.9, 0.9, 0] }}
          transition={{ duration: 0.85, ease: EASE_OUT }}
        />
        <motion.circle
          r="5"
          fill="var(--six)"
          initial={{ cx: 30, cy: 140, opacity: 1 }}
          animate={{
            cx: [30, 290, 525],
            cy: [140, 22, 46],
            opacity: [1, 1, 0],
          }}
          transition={{ duration: 0.72, ease: EASE_OUT }}
        />
      </svg>
    </div>
  );
}
