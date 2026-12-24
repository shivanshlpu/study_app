import React from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: React.ReactNode;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
  children,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 shadow-xl space-y-4">
        <div className="space-y-1.5">
          <h2 id="confirm-dialog-title" className="text-lg font-bold">
            {title}
          </h2>
          <p className="text-sm text-[var(--text-secondary)] whitespace-pre-line">{message}</p>
        </div>
        {children}
        <div className="flex gap-3 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 min-h-12 px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] font-semibold text-sm"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`flex-1 min-h-12 px-4 rounded-xl font-semibold text-sm text-white ${
              destructive
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-[var(--accent-strong)] hover:opacity-95'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
