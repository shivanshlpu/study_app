import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileKey2,
  KeyRound,
  Upload,
  X,
} from 'lucide-react';
import {
  matchAnswerKeyToQuestions,
  type KeyMatchableQuestion,
} from '../../engine/parser/keyParser';
import { extractPdfFromBuffer } from '../../engine/parser/pdfExtractor';

interface AnswerKeyModalProps {
  open: boolean;
  examTitle: string;
  questions: KeyMatchableQuestion[];
  onApply: (
    updates: Array<{ questionKey: string; questionNumber: number; correctOptionId: string }>
  ) => Promise<void> | void;
  onClose: () => void;
}

export const AnswerKeyModal: React.FC<AnswerKeyModalProps> = ({
  open,
  examTitle,
  questions,
  onApply,
  onClose,
}) => {
  const [keyText, setKeyText] = useState('');
  const [overwriteExisting, setOverwriteExisting] = useState(false);
  const [loadedFileName, setLoadedFileName] = useState<string | null>(null);
  const [readingFile, setReadingFile] = useState(false);
  const [applying, setApplying] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFileError(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !applying) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, applying, onClose]);

  const hasAnyExistingAnswers = useMemo(
    () => questions.some((q) => Boolean(q.correctOptionId)),
    [questions]
  );

  const matchResult = useMemo(() => {
    if (!keyText.trim()) return null;
    return matchAnswerKeyToQuestions(questions, keyText, { overwriteExisting });
  }, [questions, keyText, overwriteExisting]);

  if (!open) return null;

  const handleUploadKeyFile = async (file: File | null) => {
    if (!file) return;
    setFileError(null);
    setReadingFile(true);
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.pdf')) {
        const buf = await file.arrayBuffer();
        const extracted = await extractPdfFromBuffer(buf, 'auto');
        if (extracted.isScannedImageOnly || !extracted.fullText.trim()) {
          setFileError(
            `"${file.name}" looks like a scanned image PDF with no selectable text. Paste the answer key text directly below instead.`
          );
          return;
        }
        setKeyText(extracted.fullText.trim());
      } else {
        const content = await file.text();
        setKeyText(content.trim());
      }
      setLoadedFileName(file.name);
    } catch (err) {
      setFileError(
        err instanceof Error ? `Could not read file: ${err.message}` : 'Unable to read key file.'
      );
    } finally {
      setReadingFile(false);
    }
  };

  const handleConfirmApply = async () => {
    if (!matchResult || matchResult.updates.length === 0) return;
    setApplying(true);
    setFileError(null);
    try {
      await onApply(matchResult.updates);
      setKeyText('');
      setLoadedFileName(null);
      setOverwriteExisting(false);
      onClose();
    } catch (err) {
      setFileError(
        err instanceof Error ? err.message : 'Unable to apply answers right now.'
      );
    } finally {
      setApplying(false);
    }
  };

  const missingCount = questions.filter((q) => !q.correctOptionId).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="answer-key-modal-title"
    >
      <div className="w-full max-w-xl max-h-[92vh] rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="answer-key-modal-title" className="font-bold text-base sm:text-lg">
                Match & Add Answer Key
              </h2>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                {examTitle} • {questions.length} Qs
                {missingCount > 0 ? ` (${missingCount} awaiting answer)` : ' (all answered)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={applying}
            aria-label="Close answer key matcher"
            className="min-h-10 min-w-10 rounded-xl hover:bg-[var(--bg-subtle)] flex items-center justify-center text-[var(--text-secondary)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {fileError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 p-3 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <p>{fileError}</p>
            </div>
          )}

          {/* Upload PDF / TXT Answer Key */}
          <label className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[var(--accent)] transition-colors px-4 py-3 cursor-pointer">
            <div className="flex items-center gap-3 min-w-0">
              <FileKey2 className="w-5 h-5 text-[var(--accent)] shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">
                  {readingFile
                    ? 'Reading file offline...'
                    : loadedFileName
                      ? `Loaded: ${loadedFileName}`
                      : 'Upload Answer Key File (PDF, TXT, or MD)'}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Or paste the answer key text directly below
                </p>
              </div>
            </div>
            <span className="min-h-9 px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0">
              <Upload className="w-3.5 h-3.5 text-[var(--accent)]" />
              Browse
            </span>
            <input
              type="file"
              accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
              className="hidden"
              disabled={readingFile || applying}
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                void handleUploadKeyFile(f);
                e.currentTarget.value = '';
              }}
            />
          </label>

          {/* Paste Key Box */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="answer-key-modal-input" className="text-xs font-bold">
                Paste Answer Key (supports 1-B, 2. D, Q3: A, tables, or line-by-line keys)
              </label>
              {keyText && (
                <button
                  type="button"
                  onClick={() => {
                    setKeyText('');
                    setLoadedFileName(null);
                    setFileError(null);
                  }}
                  className="text-xs font-semibold text-rose-600 px-2 min-h-8"
                >
                  Clear
                </button>
              )}
            </div>
            <textarea
              id="answer-key-modal-input"
              rows={5}
              value={keyText}
              onChange={(e) => setKeyText(e.target.value)}
              placeholder={`Examples:\n1-B, 2-D, 3-A, 4-C\nQ5. B  Q6. D\nOr copy-paste a table directly from PDF / WhatsApp`}
              className="w-full p-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
          </div>

          {hasAnyExistingAnswers && (
            <label className="flex items-center gap-2.5 text-xs font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                checked={overwriteExisting}
                onChange={(e) => setOverwriteExisting(e.target.checked)}
                className="w-4 h-4 accent-teal-600"
              />
              Replace existing answers too (off by default to protect already answered questions)
            </label>
          )}

          {/* Live Match Preview */}
          {matchResult && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 space-y-3">
              {matchResult.parsedKey.matchedPairsCount === 0 ? (
                <div className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p>
                    No answer pairs detected yet. Make sure pairs look like{' '}
                    <strong>1-B, 2-D</strong> or <strong>Q1. A</strong>.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {matchResult.filledNewCount} new filled
                    </span>
                    {matchResult.updatedCount > 0 && (
                      <span className="px-2.5 py-1 rounded-full bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                        {matchResult.updatedCount} updated
                      </span>
                    )}
                    {matchResult.keptExistingCount > 0 && (
                      <span className="px-2.5 py-1 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                        {matchResult.keptExistingCount} kept existing
                      </span>
                    )}
                    {matchResult.remainingMissingCount > 0 && (
                      <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        {matchResult.remainingMissingCount} still missing
                      </span>
                    )}
                  </div>

                  {(matchResult.unmatchedKeyNumbers.length > 0 ||
                    matchResult.invalidOptionCount > 0 ||
                    matchResult.parsedKey.conflicts.length > 0) && (
                    <div className="text-[11px] text-amber-800 dark:text-amber-300 space-y-0.5">
                      {matchResult.unmatchedKeyNumbers.length > 0 && (
                        <p>
                          Extra key numbers not found in this exam (#
                          {matchResult.unmatchedKeyNumbers.slice(0, 8).join(', #')}
                          {matchResult.unmatchedKeyNumbers.length > 8 ? '…' : ''}) were skipped.
                        </p>
                      )}
                      {matchResult.invalidOptionCount > 0 && (
                        <p>
                          {matchResult.invalidOptionCount} question(s) had a key letter that is not among their options.
                        </p>
                      )}
                      {matchResult.parsedKey.conflicts.length > 0 && (
                        <p>
                          Duplicate conflicting entries found in pasted key for Q
                          {matchResult.parsedKey.conflicts.map((c) => c.questionNumber).join(', Q')}.
                        </p>
                      )}
                    </div>
                  )}

                  {/* Per-question quick preview */}
                  <div className="max-h-44 overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                    {matchResult.items.map((item) => (
                      <div
                        key={item.questionKey}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="font-bold text-[var(--accent)] mr-1.5">
                            Q{item.questionNumber}.
                          </span>
                          <span className="text-[var(--text-secondary)] truncate">
                            {item.questionPreview}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-md font-bold shrink-0 text-[11px] ${
                            item.status === 'filled'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : item.status === 'updated'
                                ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                                : item.status === 'invalid_option'
                                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                  : item.status === 'still_missing'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                    : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {item.status === 'filled'
                            ? `-> ${item.nextOptionId} (New)`
                            : item.status === 'updated'
                              ? `${item.previousOptionId} -> ${item.nextOptionId}`
                              : item.status === 'kept_existing'
                                ? `Kept ${item.previousOptionId} (key: ${item.keyLetter})`
                                : item.status === 'invalid_option'
                                  ? `No Opt ${item.keyLetter}`
                                  : item.status === 'still_missing'
                                    ? 'Missing'
                                    : `${item.previousOptionId ?? '-'}`}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={applying}
            className="flex-1 min-h-12 px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] font-semibold text-sm"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!matchResult || matchResult.updates.length === 0 || applying}
            onClick={() => void handleConfirmApply()}
            className="flex-1 min-h-12 px-4 rounded-xl bg-[var(--accent-strong)] text-white font-semibold text-sm disabled:opacity-40"
          >
            {applying
              ? 'Applying...'
              : `Apply ${matchResult?.updates.length ?? 0} ${
                  (matchResult?.updates.length ?? 0) === 1 ? 'Answer' : 'Answers'
                }`}
          </button>
        </div>
      </div>
    </div>
  );
};
