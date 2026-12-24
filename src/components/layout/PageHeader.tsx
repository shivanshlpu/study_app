import React from 'react';
import { ArrowLeft } from 'lucide-react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  rightSlot?: React.ReactNode;
  maxWidthClass?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  onBack,
  rightSlot,
  maxWidthClass = 'max-w-5xl',
}) => {
  return (
    <header className="sticky top-0 md:top-16 z-20 bg-[var(--bg-page)]/92 backdrop-blur-md border-b border-[var(--border-subtle)] safe-pt md:pt-3.5 px-4 sm:px-6 pb-3.5">
      <div className={`${maxWidthClass} mx-auto flex items-center gap-3`}>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className="min-h-11 min-w-11 -ml-1.5 flex items-center justify-center rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-[var(--text-primary)] transition-colors"
          >
            <ArrowLeft className="w-4.5 h-4.5" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="font-editorial text-xl sm:text-2xl font-semibold tracking-tight truncate leading-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">{subtitle}</p>
          )}
        </div>
        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </div>
    </header>
  );
};
