import React, { useEffect, useRef, useState } from 'react';

const POINT_COUNT = 26;
const VIEW_WIDTH = 220;
const VIEW_HEIGHT = 56;

const buildInitialSamples = () => {
  const pts = [];
  let val = 24;
  for (let i = 0; i < POINT_COUNT; i++) {
    val = Math.max(18, Math.min(88, val + Math.sin(i * 0.65) * 6 + 1.8));
    pts.push(val);
  }
  return pts;
};

export default function LiveSparkline({ className = 'h-16', showArea = false }) {
  const [samples, setSamples] = useState(buildInitialSamples);
  const [phase, setPhase] = useState(0);
  const phaseRef = useRef(0);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return undefined;
    }

    let rafId = null;
    let lastStep = performance.now();

    const tick = (now) => {
      const elapsed = now - lastStep;
      // Continuously interpolate smooth horizontal advance every frame and push new samples every 420ms
      const nextPhase = Math.min(1, elapsed / 420);
      phaseRef.current = nextPhase;
      setPhase(nextPhase);

      if (elapsed >= 420) {
        lastStep = now;
        setSamples((prev) => {
          const last = prev[prev.length - 1];
          const t = now * 0.004;
          const wave = Math.sin(t) * 7 + Math.cos(t * 1.7) * 4;
          // Continuous gentle growth trend that wraps cleanly so it stays dynamic indefinitely
          const next = last >= 86 ? 32 + Math.abs(wave) : Math.max(16, Math.min(90, last + 2.4 + wave * 0.35));
          return [...prev.slice(1), next];
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  const stepX = VIEW_WIDTH / (POINT_COUNT - 2);
  const coords = samples.map((val, idx) => {
    const x = (idx - phase) * stepX;
    const y = VIEW_HEIGHT - 6 - ((val - 10) / 85) * (VIEW_HEIGHT - 12);
    return { x, y };
  });

  const linePoints = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const lastPoint = coords[coords.length - 1];
  const prevPoint = coords[coords.length - 2] || lastPoint;
  // Clamp indicator dot inside right edge smoothly
  const dotX = Math.min(VIEW_WIDTH - 4, Math.max(VIEW_WIDTH - stepX, lastPoint.x));
  const t = Math.max(0, Math.min(1, (dotX - prevPoint.x) / (lastPoint.x - prevPoint.x || 1)));
  const dotY = prevPoint.y + (lastPoint.y - prevPoint.y) * t;

  const areaPoints = `0,${VIEW_HEIGHT} ${linePoints} ${VIEW_WIDTH},${VIEW_HEIGHT}`;

  return (
    <svg
      className={`w-full text-primary ${className}`}
      preserveAspectRatio="none"
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      aria-hidden="true"
    >
      {/* Subtle reference baselines */}
      <line x1="0" y1="14" x2={VIEW_WIDTH} y2="14" stroke="#cbc6bd" strokeWidth="0.6" strokeDasharray="3 3" />
      <line x1="0" y1="30" x2={VIEW_WIDTH} y2="30" stroke="#cbc6bd" strokeWidth="0.6" strokeDasharray="3 3" />
      <line x1="0" y1="44" x2={VIEW_WIDTH} y2="44" stroke="#cbc6bd" strokeWidth="0.6" strokeDasharray="3 3" />

      {showArea && (
        <polygon points={areaPoints} fill="currentColor" fillOpacity="0.09" />
      )}

      <polyline
        fill="none"
        points={linePoints}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      <circle
        className="fill-secondary-container stroke-primary dossier-beacon"
        cx={dotX}
        cy={dotY}
        r="3.2"
        strokeWidth="1.2"
      />
    </svg>
  );
}
