import type { CSSProperties } from 'react';

interface ProgressBarProps {
  percent: number;
  label: string;
  color?: string;
  heightClass?: string;
}

export function ProgressBar({
  percent,
  label,
  color = '#6366f1',
  heightClass = 'h-2',
}: ProgressBarProps) {
  const safePercent = Math.max(0, Math.min(100, Math.round(percent)));
  const style = { '--progress-fill': color } as CSSProperties;

  return (
    <progress
      className={`syllabus-progress block w-full ${heightClass}`}
      value={safePercent}
      max={100}
      aria-label={label}
      aria-valuetext={`${safePercent}%`}
      style={style}
    />
  );
}
