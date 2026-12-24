import React from 'react';

interface EmptyStateProps {
  icon?: React.ReactNode;
  imageSrc?: string;
  imageAlt?: string;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondaryAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  imageSrc,
  imageAlt = 'Study desk illustration',
  title,
  description,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondaryAction,
}) => {
  return (
    <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center space-y-4 shadow-xs">
      {imageSrc ? (
        <div className="mx-auto w-48 h-34 rounded-2xl overflow-hidden bg-[#FAF6EC] p-1.5 border border-[#E6DFD0] dark:border-slate-700 shadow-inner">
          <img src={imageSrc} alt={imageAlt} className="w-full h-full rounded-xl object-cover" />
        </div>
      ) : (
        icon && (
          <div className="mx-auto w-12 h-12 rounded-2xl bg-[var(--accent-soft)] flex items-center justify-center text-[var(--accent)]">
            {icon}
          </div>
        )
      )}
      <div className="space-y-1.5">
        <h3 className="font-editorial text-lg font-semibold">{title}</h3>
        <p className="text-sm text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
          {description}
        </p>
      </div>
      {(actionLabel || secondaryLabel) && (
        <div className="flex flex-wrap justify-center gap-2.5 pt-1">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="min-h-12 px-5 rounded-xl bg-[var(--accent-strong)] text-white font-semibold text-sm shadow-xs"
            >
              {actionLabel}
            </button>
          )}
          {secondaryLabel && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="min-h-12 px-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] font-semibold text-sm"
            >
              {secondaryLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
