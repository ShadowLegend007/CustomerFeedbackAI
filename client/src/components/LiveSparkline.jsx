import React, { useEffect, useId, useRef, useState } from 'react';

const VISIBLE_POINTS = 13;
const STEP_DURATION_MS = 720;
const RIGHT_PAD = 9;
const TOP_PAD = 8;
const BOTTOM_PAD = 8;

function nextRandomValue(prev) {
  const isPullback = Math.random() < 0.28;
  const delta = isPullback
    ? -(0.8 + Math.random() * 2.6)
    : 1.0 + Math.random() * 5.8;
  return prev + delta;
}

function buildInitialSamples() {
  const pts = [20 + Math.random() * 6];
  for (let i = 1; i <= VISIBLE_POINTS; i++) {
    pts.push(nextRandomValue(pts[pts.length - 1]));
  }
  return pts;
}

function computeTargetBounds(values) {
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const span = Math.max(18, rawMax - rawMin);
  const mid = (rawMin + rawMax) / 2;
  const minVal = Math.min(rawMin, mid - span / 2);
  const maxVal = Math.max(rawMax, mid + span / 2);
  return {
    min: minVal - span * 0.08,
    max: maxVal + span * 0.08,
  };
}

export default function LiveSparkline({
  className = 'h-16',
  showArea = false,
  showGrid = false,
}) {
  const containerRef = useRef(null);
  const clipId = useId();
  const [size, setSize] = useState({ width: 160, height: 64 });

  const initialSamplesRef = useRef(null);
  if (!initialSamplesRef.current) {
    initialSamplesRef.current = buildInitialSamples();
  }

  const initialBounds = computeTargetBounds(initialSamplesRef.current.slice(0, VISIBLE_POINTS));
  const engineRef = useRef({
    samples: initialSamplesRef.current,
    progress: 0,
    pulse: 0,
    displayMin: initialBounds.min,
    displayMax: initialBounds.max,
  });

  const [renderState, setRenderState] = useState(() => ({
    samples: engineRef.current.samples,
    progress: 0,
    pulse: 0,
    displayMin: engineRef.current.displayMin,
    displayMax: engineRef.current.displayMax,
  }));

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.max(80, Math.round(rect.width));
      const h = Math.max(36, Math.round(rect.height));
      setSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
    };

    measure();

    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return undefined;
    }

    let rafId = null;
    let lastTime = performance.now();

    const tick = (now) => {
      const dt = Math.min(64, now - lastTime);
      lastTime = now;

      const engine = engineRef.current;
      engine.progress += dt / STEP_DURATION_MS;
      engine.pulse = (now % 1600) / 1600;

      if (engine.progress >= 1) {
        engine.progress %= 1;
        const shifted = engine.samples.slice(1);
        const last = shifted[shifted.length - 1];
        let next = nextRandomValue(last);
        let nextSamples = [...shifted, next];

        // Keep numeric range bounded without changing relative visual shape
        if (next > 100000) {
          const offset = shifted[0] - 20;
          nextSamples = nextSamples.map((v) => v - offset);
          engine.displayMin -= offset;
          engine.displayMax -= offset;
        }
        engine.samples = nextSamples;
      }

      const len = engine.samples.length;
      const tipValue =
        engine.samples[len - 2] + (engine.samples[len - 1] - engine.samples[len - 2]) * engine.progress;
      const activeWindow = [...engine.samples.slice(0, len - 1), tipValue];
      const target = computeTargetBounds(activeWindow);

      const lerpFactor = 1 - Math.pow(0.92, dt / 16.67);
      engine.displayMin += (target.min - engine.displayMin) * lerpFactor;
      engine.displayMax += (target.max - engine.displayMax) * lerpFactor;

      setRenderState({
        samples: engine.samples,
        progress: engine.progress,
        pulse: engine.pulse,
        displayMin: engine.displayMin,
        displayMax: engine.displayMax,
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  const { width, height } = size;
  const plotRight = Math.max(32, width - RIGHT_PAD);
  const plotHeight = Math.max(16, height - TOP_PAD - BOTTOM_PAD);
  const stepX = plotRight / (VISIBLE_POINTS - 1);

  const { samples, progress, pulse, displayMin, displayMax } = renderState;
  const range = Math.max(1, displayMax - displayMin);
  const mapY = (val) => {
    const ratio = (val - displayMin) / range;
    return TOP_PAD + plotHeight - Math.max(0, Math.min(1, ratio)) * plotHeight;
  };

  const len = samples.length;
  const baseCoords = samples.slice(0, len - 1).map((val, idx) => ({
    x: (idx - progress) * stepX,
    y: mapY(val),
  }));

  const tipValue = samples[len - 2] + (samples[len - 1] - samples[len - 2]) * progress;
  const tipY = mapY(tipValue);
  const coords = [...baseCoords, { x: plotRight, y: tipY }];

  const linePoints = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPoints = `${coords[0].x.toFixed(1)},${height} ${linePoints} ${plotRight.toFixed(1)},${height}`;
  const pulseRadius = 3.2 + pulse * 4.5;
  const pulseOpacity = Math.max(0, 0.75 * (1 - pulse));

  return (
    <div ref={containerRef} className={`w-full ${className}`}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-full block text-primary"
        aria-hidden="true"
      >
        <defs>
          <clipPath id={clipId}>
            <rect x="0" y="0" width={plotRight + 1} height={height} />
          </clipPath>
        </defs>

        {showGrid && (
          <>
            <line x1="0" y1={Math.round(height * 0.25)} x2={plotRight} y2={Math.round(height * 0.25)} stroke="#cbc6bd" strokeWidth="0.6" strokeDasharray="3 3" />
            <line x1="0" y1={Math.round(height * 0.55)} x2={plotRight} y2={Math.round(height * 0.55)} stroke="#cbc6bd" strokeWidth="0.6" strokeDasharray="3 3" />
            <line x1="0" y1={Math.round(height * 0.85)} x2={plotRight} y2={Math.round(height * 0.85)} stroke="#cbc6bd" strokeWidth="0.6" strokeDasharray="3 3" />
          </>
        )}

        <g clipPath={`url(#${clipId})`}>
          {showArea && (
            <polygon points={areaPoints} fill="currentColor" fillOpacity="0.08" />
          )}

          <polyline
            fill="none"
            points={linePoints}
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </g>

        <circle
          cx={plotRight}
          cy={tipY}
          r={pulseRadius.toFixed(2)}
          fill="none"
          stroke="#fdd01c"
          strokeWidth="1.4"
          strokeOpacity={pulseOpacity.toFixed(2)}
        />
        <circle
          cx={plotRight}
          cy={tipY}
          r="3.2"
          fill="#fdd01c"
          stroke="#000000"
          strokeWidth="1.4"
        />
      </svg>
    </div>
  );
}
