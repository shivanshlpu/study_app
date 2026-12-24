import React from 'react';

interface DataPoint {
  label: string;
  scorePct: number;
  accuracyPct: number;
}

interface TrendChartsProps {
  points: DataPoint[];
}

export const TrendCharts: React.FC<TrendChartsProps> = ({ points }) => {
  if (points.length === 0) return null;

  // Show up to latest 12 attempts in chronological order
  const ordered = [...points].slice(0, 12).reverse();
  const width = 340;
  const height = 150;
  const padX = 24;
  const padY = 18;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const toCoords = (selector: (p: DataPoint) => number) =>
    ordered.map((pt, i) => {
      const x = ordered.length === 1 ? padX + plotW / 2 : padX + (i / (ordered.length - 1)) * plotW;
      const clamped = Math.max(0, Math.min(100, selector(pt)));
      const y = padY + plotH - (clamped / 100) * plotH;
      return { x, y, val: Math.round(clamped), label: pt.label };
    });

  const scorePts = toCoords((p) => p.scorePct);
  const accPts = toCoords((p) => p.accuracyPct);

  const pathFrom = (pts: Array<{ x: number; y: number }>) =>
    pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold text-sm">Score & Accuracy Trend</h3>
        <div className="flex items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-teal-600 dark:bg-teal-400" />
            Score %
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            Accuracy %
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-36 overflow-visible"
        role="img"
        aria-label="Score and accuracy trend chart"
      >
        {[0, 50, 100].map((tick) => {
          const y = padY + plotH - (tick / 100) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padX}
                x2={width - padX}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeOpacity={0.12}
                strokeDasharray="3 3"
              />
              <text
                x={2}
                y={y + 3}
                fontSize={9}
                fill="currentColor"
                opacity={0.55}
              >
                {tick}%
              </text>
            </g>
          );
        })}

        {ordered.length > 1 && (
          <>
            <path
              d={pathFrom(scorePts)}
              fill="none"
              stroke="#0f766e"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={pathFrom(accPts)}
              fill="none"
              stroke="#f59e0b"
              strokeWidth={2.2}
              strokeDasharray="5 3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {scorePts.map((pt, idx) => (
          <circle
            key={`s_${idx}`}
            cx={pt.x}
            cy={pt.y}
            r={3.5}
            fill="#0f766e"
            stroke="var(--bg-surface)"
            strokeWidth={1.5}
          />
        ))}
        {accPts.map((pt, idx) => (
          <circle
            key={`a_${idx}`}
            cx={pt.x}
            cy={pt.y}
            r={3.2}
            fill="#f59e0b"
            stroke="var(--bg-surface)"
            strokeWidth={1.5}
          />
        ))}
      </svg>

      <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
        <span>Oldest ({ordered[0].label})</span>
        <span>Latest ({ordered[ordered.length - 1].label})</span>
      </div>
    </div>
  );
};
