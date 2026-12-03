import type { CSSProperties, ReactNode } from 'react';

interface ProgressRingProps {
  percent: number;
  label: string;
  valueText: string;
  accentColor?: string;
  sizePx?: number;
  thicknessPx?: number;
  children?: ReactNode;
}

export function ProgressRing({
  percent,
  label,
  valueText,
  accentColor = 'var(--accent-primary)',
  sizePx = 260,
  thicknessPx = 10,
  children,
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, percent));

  const style = {
    '--value': clamped,
    '--fill-color': accentColor,
    '--size': `min(${sizePx}px, 66vw)`,
    '--thickness': `${thicknessPx}px`,
  } as CSSProperties;

  return (
    <div className="progress-ring-wrapper">
      <progress
        className="progress-ring"
        value={clamped}
        max={100}
        aria-label={label}
        aria-valuetext={valueText}
        style={style}
      />
      <div
        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-5 text-center"
        aria-hidden="true"
      >
        {children}
      </div>
    </div>
  );
}
