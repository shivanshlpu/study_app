import React from 'react';
import { Bookmark, Check, X } from 'lucide-react';
import type { AttemptAnswer, AttemptQuestionSnapshot } from '../../types/domain';

interface QuestionPaletteSheetProps {
  open: boolean;
  questions: AttemptQuestionSnapshot[];
  answersMap: Map<string, AttemptAnswer>;
  currentIndex: number;
  lockedSectionIds: Set<string>;
  onSelectQuestion: (index: number) => void;
  onClose: () => void;
}

export const QuestionPaletteSheet: React.FC<QuestionPaletteSheetProps> = ({
  open,
  questions,
  answersMap,
  currentIndex,
  lockedSectionIds,
  onSelectQuestion,
  onClose,
}) => {
  if (!open) return null;

  let answeredCount = 0;
  let unansweredVisitedCount = 0;
  let markedCount = 0;
  let notVisitedCount = 0;

  for (const q of questions) {
    const a = answersMap.get(q.id);
    if (a?.isMarkedForReview) markedCount += 1;
    if (a?.selectedOptionId) {
      answeredCount += 1;
    } else if (a?.isVisited) {
      unansweredVisitedCount += 1;
    } else {
      notVisitedCount += 1;
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Question Palette"
    >
      <div className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-t-3xl bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] safe-pb">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="font-bold text-base">Question Palette</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Tap any number to jump to that question
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close palette"
            className="min-h-12 min-w-12 flex items-center justify-center rounded-xl hover:bg-[var(--bg-subtle)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 px-5 py-3 bg-[var(--bg-subtle)]/60 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-md bg-emerald-600 text-white flex items-center justify-center">
              <Check className="w-3 h-3" />
            </span>
            <span>Answered ({answeredCount})</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-md bg-amber-500 text-white flex items-center justify-center">
              <Bookmark className="w-3 h-3" />
            </span>
            <span>Marked ({markedCount})</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-md border-2 border-rose-500 bg-rose-50 dark:bg-rose-950/50" />
            <span>Unanswered ({unansweredVisitedCount})</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]" />
            <span>Not Visited ({notVisitedCount})</span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <div className="grid grid-cols-5 sm:grid-cols-8 gap-2.5">
            {questions.map((q, idx) => {
              const ans = answersMap.get(q.id);
              const isAnswered = Boolean(ans?.selectedOptionId);
              const isMarked = Boolean(ans?.isMarkedForReview);
              const isVisited = Boolean(ans?.isVisited);
              const isCurrent = idx === currentIndex;
              const isLockedSec = q.sectionId ? lockedSectionIds.has(q.sectionId) : false;

              let tileClass =
                'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]';
              if (isAnswered && isMarked) {
                tileClass =
                  'bg-emerald-600 text-white border-2 border-amber-400 ring-2 ring-amber-400/40';
              } else if (isMarked) {
                tileClass = 'bg-amber-500 text-white border border-amber-600';
              } else if (isAnswered) {
                tileClass = 'bg-emerald-600 text-white border border-emerald-700';
              } else if (isVisited) {
                tileClass =
                  'bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-400 text-rose-700 dark:text-rose-200';
              }

              return (
                <button
                  key={q.id}
                  type="button"
                  disabled={isLockedSec}
                  onClick={() => {
                    onSelectQuestion(idx);
                    onClose();
                  }}
                  className={`relative min-h-12 min-w-12 rounded-xl font-bold text-sm tabular-nums flex items-center justify-center transition-transform active:scale-95 disabled:opacity-40 ${tileClass} ${
                    isCurrent ? 'ring-2 ring-offset-2 ring-[var(--accent)]' : ''
                  }`}
                >
                  {idx + 1}
                  {isMarked && (
                    <Bookmark className="w-2.5 h-2.5 absolute top-1 right-1 fill-current" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
