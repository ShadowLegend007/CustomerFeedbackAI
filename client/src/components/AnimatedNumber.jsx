import React, { useEffect, useState } from 'react';

export default function AnimatedNumber({
  value,
  duration = 850,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
}) {
  const numericTarget = Number(value);
  const isValid = Number.isFinite(numericTarget);

  const [displayValue, setDisplayValue] = useState(() => {
    if (!isValid) return 0;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return numericTarget;
    }
    return 0;
  });

  useEffect(() => {
    if (!isValid) return undefined;

    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setDisplayValue(numericTarget);
      return undefined;
    }

    let rafId = null;
    const startTime = performance.now();

    const step = (now) => {
      const progress = Math.min(1, (now - startTime) / duration);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(numericTarget * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setDisplayValue(numericTarget);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [numericTarget, duration, isValid]);

  if (!isValid) return null;

  const formatted =
    decimals > 0
      ? displayValue.toFixed(decimals)
      : Math.round(displayValue).toLocaleString();

  return (
    <span className={`tabular-nums inline-block ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
