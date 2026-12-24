import React from 'react';
import { ShieldAlert } from 'lucide-react';

interface FocusWarningModalProps {
  open: boolean;
  exitCount: number;
  maxExits: number | null;
  onAcknowledge: () => void;
}

export const FocusWarningModal: React.FC<FocusWarningModalProps> = ({
  open,
  exitCount,
  maxExits,
  onAcknowledge,
}) => {
  if (!open) return null;

  const remaining = maxExits !== null ? Math.max(0, maxExits - exitCount) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="focus-warning-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-amber-400 dark:border-amber-600 p-5 shadow-2xl space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 id="focus-warning-title" className="font-bold text-base">
              Focus Monitoring Warning ({exitCount}
              {maxExits !== null ? ` / ${maxExits}` : ''})
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              You left the exam screen. This exit has been recorded in your attempt focus log.
              {remaining !== null &&
                (remaining > 0
                  ? ` ${remaining} more ${remaining === 1 ? 'exit' : 'exits'} will automatically submit your test.`
                  : ' Exit limit reached.')}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onAcknowledge}
          className="w-full min-h-12 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-sm"
        >
          Return to Exam
        </button>
      </div>
    </div>
  );
};
