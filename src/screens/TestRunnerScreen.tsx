import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eraser,
  LayoutGrid,
  Send,
  Shield,
  XCircle,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import type { AppRoute } from '../types/navigation';
import type { AttemptAnswer, AttemptBundle, ExamLanguage } from '../types/domain';
import {
  computeAttemptTimer,
  formatDurationClock,
  reconcileSectionTimers,
} from '../engine/timer';
import {
  attachExamListeners,
  enterExamFocusEnvironment,
  exitExamFocusEnvironment,
} from '../services/proctoring';
import { QuestionPaletteSheet } from '../components/exam/QuestionPaletteSheet';
import { FocusWarningModal } from '../components/exam/FocusWarningModal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { LanguageSelector } from '../components/common/LanguageSelector';
import { extractLanguageText, hasDevanagari, hasLatinText } from '../utils/bilingual';

interface TestRunnerScreenProps {
  attemptId: string;
  onNavigate: (route: AppRoute) => void;
}

export const TestRunnerScreen: React.FC<TestRunnerScreenProps> = ({
  attemptId,
  onNavigate,
}) => {
  const { db, refreshPendingAttempt } = useApp();
  const [bundle, setBundle] = useState<AttemptBundle | null>(null);
  const [assetUrls, setAssetUrls] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [warningModalOpen, setWarningModalOpen] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const leftAtRef = useRef<number | null>(null);
  const submittingRef = useRef(false);

  const finishAttempt = useCallback(
    async (status: 'completed' | 'auto_submitted') => {
      if (!db || submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      try {
        await db.attempts.finalizeAttempt(attemptId, status, Date.now());
        await exitExamFocusEnvironment();
        await refreshPendingAttempt();
        onNavigate({ name: 'results', attemptId });
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [db, attemptId, refreshPendingAttempt, onNavigate]
  );

  // Initial load + crash recovery + media preload
  useEffect(() => {
    if (!db) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const loaded = await db.attempts.resumeAttempt(attemptId, Date.now());
        if (!active || !loaded) return;

        if (loaded.attempt.status !== 'in_progress') {
          onNavigate({ name: 'results', attemptId });
          return;
        }

        // Reconcile section timers if time elapsed while closed
        if (
          loaded.attempt.timingMode === 'section' &&
          loaded.attempt.sectionTimers.length > 0
        ) {
          const rec = reconcileSectionTimers(
            loaded.attempt.sectionTimers,
            loaded.attempt.currentSectionIndex,
            Date.now(),
            loaded.attempt.pauseStartedAt
          );
          if (rec.allSectionsExpired) {
            await finishAttempt('auto_submitted');
            return;
          }
          if (rec.currentSectionIndex !== loaded.attempt.currentSectionIndex) {
            await db.attempts.updateSectionState(
              attemptId,
              rec.sectionTimers,
              rec.currentSectionIndex,
              Date.now()
            );
            loaded.attempt.sectionTimers = rec.sectionTimers;
            loaded.attempt.currentSectionIndex = rec.currentSectionIndex;
          }
        } else {
          const timer = computeAttemptTimer(loaded.attempt, Date.now());
          if (timer.isExpired) {
            await finishAttempt('auto_submitted');
            return;
          }
        }

        const assetIds = loaded.questions
          .map((q) => q.assetId)
          .filter((id): id is string => Boolean(id));
        const urls = await db.media.getManyAsDataUrls(assetIds);
        if (active) {
          setAssetUrls(urls);
          setBundle(loaded);
          setNowMs(Date.now());
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [db, attemptId, onNavigate, finishAttempt]);

  // Proctored exam focus environment + appState + back button interception
  useEffect(() => {
    if (!db || !bundle) return;
    const isExam = bundle.attempt.mode === 'exam';
    let handleCleanup: (() => Promise<void>) | null = null;
    let mounted = true;

    const setup = async () => {
      if (isExam) {
        await enterExamFocusEnvironment();
      }
      const handles = await attachExamListeners({
        onLeaveApp: () => {
          if (!isExam || submittingRef.current) return;
          const leaveTs = Date.now();
          leftAtRef.current = leaveTs;
          void (async () => {
            const newCount = await db.attempts.recordFocusEvent({
              attemptId,
              eventType: 'background',
              occurredAt: leaveTs,
              incrementExitCount: true,
            });
            setBundle((prev) =>
              prev
                ? {
                    ...prev,
                    attempt: { ...prev.attempt, focusExitCount: newCount },
                  }
                : null
            );
            const maxExits = bundle.attempt.maxFocusExits;
            if (maxExits !== null && maxExits > 0 && newCount >= maxExits) {
              await db.attempts.recordFocusEvent({
                attemptId,
                eventType: 'auto_submit',
                occurredAt: Date.now(),
              });
              await finishAttempt('auto_submitted');
            }
          })();
        },
        onReturnApp: () => {
          if (!isExam || submittingRef.current) return;
          const returnTs = Date.now();
          const awayMs =
            leftAtRef.current !== null ? Math.max(0, returnTs - leftAtRef.current) : null;
          leftAtRef.current = null;
          void db.attempts.recordFocusEvent({
            attemptId,
            eventType: 'return',
            occurredAt: returnTs,
            durationAwayMs: awayMs,
          });
          setWarningModalOpen(true);
        },
        onHardwareBack: () => {
          if (paletteOpen) {
            setPaletteOpen(false);
            return;
          }
          setExitConfirmOpen(true);
        },
      });
      if (mounted) {
        handleCleanup = handles.cleanup;
      } else {
        await handles.cleanup();
      }
    };

    void setup();
    return () => {
      mounted = false;
      if (handleCleanup) void handleCleanup();
      if (isExam) {
        void exitExamFocusEnvironment();
      }
    };
  }, [db, bundle?.attempt.id, bundle?.attempt.mode, bundle?.attempt.maxFocusExits, attemptId, finishAttempt, paletteOpen]);

  // 1-second timer tick computed from persisted timestamps
  useEffect(() => {
    if (!bundle || !db) return;
    const id = window.setInterval(() => {
      const ts = Date.now();
      setNowMs(ts);

      if (bundle.attempt.timingMode === 'section' && bundle.attempt.sectionTimers.length > 0) {
        const rec = reconcileSectionTimers(
          bundle.attempt.sectionTimers,
          bundle.attempt.currentSectionIndex,
          ts,
          bundle.attempt.pauseStartedAt
        );
        if (rec.allSectionsExpired) {
          void finishAttempt('auto_submitted');
          return;
        }
        if (rec.currentSectionIndex !== bundle.attempt.currentSectionIndex) {
          const nextSec = rec.sectionTimers[rec.currentSectionIndex];
          const firstIdxInSec = bundle.questions.findIndex(
            (q) => (q.sectionId ?? 'general') === nextSec.sectionId
          );
          const nextQIdx = firstIdxInSec >= 0 ? firstIdxInSec : bundle.attempt.currentQuestionIndex;
          const nextQ = bundle.questions[nextQIdx];
          void db.attempts.updateSectionState(
            attemptId,
            rec.sectionTimers,
            rec.currentSectionIndex,
            ts
          );
          if (nextQ) {
            void db.attempts.navigateToQuestion({
              attemptId,
              previousQuestionId: bundle.attempt.activeQuestionId,
              previousEnteredAt: bundle.attempt.questionEnteredAt,
              pauseStartedAt: bundle.attempt.pauseStartedAt,
              nextQuestionId: nextQ.id,
              nextIndex: nextQIdx,
              nowMs: ts,
            });
          }
          setBundle((prev) =>
            prev
              ? {
                  ...prev,
                  attempt: {
                    ...prev.attempt,
                    sectionTimers: rec.sectionTimers,
                    currentSectionIndex: rec.currentSectionIndex,
                    currentQuestionIndex: nextQIdx,
                    activeQuestionId: nextQ?.id ?? prev.attempt.activeQuestionId,
                    questionEnteredAt: ts,
                  },
                }
              : null
          );
        }
      } else {
        const snap = computeAttemptTimer(bundle.attempt, ts);
        if (snap.isExpired) {
          void finishAttempt('auto_submitted');
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [bundle, db, attemptId, finishAttempt]);

  const answersMap = useMemo(() => {
    const map = new Map<string, AttemptAnswer>();
    for (const ans of bundle?.answers ?? []) {
      map.set(ans.attemptQuestionId, ans);
    }
    return map;
  }, [bundle]);

  const lockedSectionIds = useMemo(() => {
    const locked = new Set<string>();
    if (bundle?.attempt.timingMode === 'section') {
      for (const sec of bundle.attempt.sectionTimers) {
        if (sec.locked) locked.add(sec.sectionId);
      }
    }
    return locked;
  }, [bundle]);

  if (loading || !bundle) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-sm text-[var(--text-secondary)]">
        Loading test session...
      </div>
    );
  }

  const { attempt, questions } = bundle;
  const currentIdx = Math.min(
    Math.max(0, attempt.currentQuestionIndex),
    Math.max(0, questions.length - 1)
  );
  const currentQuestion = questions[currentIdx];
  const currentAnswer = answersMap.get(currentQuestion.id);
  const timerSnap = computeAttemptTimer(attempt, nowMs);

  const goToIndex = async (targetIdx: number) => {
    if (!db || targetIdx < 0 || targetIdx >= questions.length || targetIdx === currentIdx) return;
    const nextQ = questions[targetIdx];
    const secId = nextQ.sectionId ?? 'general';
    if (lockedSectionIds.has(secId)) return;

    const ts = Date.now();
    const { deltaMs, enteredAt } = await db.attempts.navigateToQuestion({
      attemptId,
      previousQuestionId: attempt.activeQuestionId,
      previousEnteredAt: attempt.questionEnteredAt,
      pauseStartedAt: attempt.pauseStartedAt,
      nextQuestionId: nextQ.id,
      nextIndex: targetIdx,
      nowMs: ts,
    });

    setBundle((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        attempt: {
          ...prev.attempt,
          currentQuestionIndex: targetIdx,
          activeQuestionId: nextQ.id,
          questionEnteredAt: enteredAt,
          lastActiveAt: enteredAt,
        },
        answers: prev.answers.map((a) => {
          if (a.attemptQuestionId === attempt.activeQuestionId) {
            return { ...a, timeSpentMs: a.timeSpentMs + deltaMs };
          }
          if (a.attemptQuestionId === nextQ.id) {
            return { ...a, isVisited: true };
          }
          return a;
        }),
      };
    });
  };

  const handleSelectOption = async (optionId: string) => {
    if (!db || currentAnswer?.isLocked) return;
    const ts = Date.now();
    const lockNow = attempt.mode === 'practice' && attempt.instantFeedback;

    await db.attempts.saveAnswer({
      attemptId,
      attemptQuestionId: currentQuestion.id,
      selectedOptionId: optionId,
      isLocked: lockNow,
      nowMs: ts,
    });

    setBundle((prev) =>
      prev
        ? {
            ...prev,
            answers: prev.answers.map((a) =>
              a.attemptQuestionId === currentQuestion.id
                ? {
                    ...a,
                    selectedOptionId: optionId,
                    isLocked: lockNow,
                    isVisited: true,
                    answeredAt: ts,
                  }
                : a
            ),
          }
        : null
    );
  };

  const handleClearOption = async () => {
    if (!db || currentAnswer?.isLocked || !currentAnswer?.selectedOptionId) return;
    const ts = Date.now();
    await db.attempts.saveAnswer({
      attemptId,
      attemptQuestionId: currentQuestion.id,
      selectedOptionId: null,
      isLocked: false,
      nowMs: ts,
    });
    setBundle((prev) =>
      prev
        ? {
            ...prev,
            answers: prev.answers.map((a) =>
              a.attemptQuestionId === currentQuestion.id
                ? { ...a, selectedOptionId: null, answeredAt: null }
                : a
            ),
          }
        : null
    );
  };

  const handleToggleMark = async () => {
    if (!db) return;
    const nextMarked = !currentAnswer?.isMarkedForReview;
    await db.attempts.toggleMarkForReview({
      attemptId,
      attemptQuestionId: currentQuestion.id,
      marked: nextMarked,
    });
    setBundle((prev) =>
      prev
        ? {
            ...prev,
            answers: prev.answers.map((a) =>
              a.attemptQuestionId === currentQuestion.id
                ? { ...a, isMarkedForReview: nextMarked, isVisited: true }
                : a
            ),
          }
        : null
    );
  };

  const handlePausePracticeAndExit = async () => {
    if (!db) return;
    await db.attempts.pausePracticeAttempt(attemptId, Date.now());
    await refreshPendingAttempt();
    onNavigate({ name: 'home' });
  };

  const handleLanguageSwitch = async (nextLang: ExamLanguage) => {
    setBundle((prev) =>
      prev ? { ...prev, attempt: { ...prev.attempt, language: nextLang } } : null
    );
    if (db) {
      await db.attempts.updateLanguage(attemptId, nextLang);
    }
  };

  const activeLang: ExamLanguage = attempt.language ?? 'bilingual';
  const progressPct = Math.max(
    1,
    Math.min(100, Math.round(((currentIdx + 1) / Math.max(1, questions.length)) * 100))
  );
  const showLanguageToggle =
    hasDevanagari(currentQuestion.questionText) ||
    currentQuestion.options.some((o) => hasDevanagari(o.text) && hasLatinText(o.text));
  const renderedStem = extractLanguageText(currentQuestion.questionText, activeLang);
  const renderedExplanation = currentQuestion.explanation
    ? extractLanguageText(currentQuestion.explanation, activeLang)
    : null;

  const answeredTotal = bundle.answers.filter((a) => Boolean(a.selectedOptionId)).length;
  const markedTotal = bundle.answers.filter((a) => a.isMarkedForReview).length;
  const unansweredTotal = questions.length - answeredTotal;
  const showInstantResult =
    attempt.mode === 'practice' &&
    attempt.instantFeedback &&
    Boolean(currentAnswer?.isLocked && currentAnswer?.selectedOptionId);

  const displayTimerMs =
    attempt.timingMode === 'section' ? timerSnap.sectionRemainingMs : timerSnap.remainingMs;

  const attachedImage = currentQuestion.assetId
    ? assetUrls.get(currentQuestion.assetId) ?? null
    : null;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)]">
      {/* Fixed Top Bar */}
      <header className="sticky top-0 z-20 bg-[var(--bg-surface)]/95 backdrop-blur-md border-b border-[var(--border-subtle)] safe-pt">
        <div className="max-w-3xl mx-auto px-3 sm:px-5 pb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setExitConfirmOpen(true)}
              aria-label="Exit options"
              className="min-h-12 min-w-12 flex items-center justify-center rounded-xl hover:bg-[var(--bg-subtle)]"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm tabular-nums whitespace-nowrap">
                  Q {currentIdx + 1}/{questions.length}
                </span>
                {attempt.mode === 'exam' && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                    <Shield className="w-3 h-3 text-[var(--accent)]" />
                    Focus
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {displayTimerMs !== null ? (
              <div
                className={`min-h-11 px-3 rounded-xl border text-sm font-bold tabular-nums inline-flex items-center gap-1.5 transition-colors duration-300 ${
                  timerSnap.isFinalFiveMinutes
                    ? 'bg-amber-100 dark:bg-amber-950/60 border-amber-400 dark:border-amber-600 text-amber-900 dark:text-amber-200'
                    : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                }`}
                aria-label="Remaining time"
              >
                <Clock className="w-4 h-4" />
                {formatDurationClock(displayTimerMs)}
              </div>
            ) : (
              <span className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--text-secondary)]">
                Untimed
              </span>
            )}

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open question palette"
              className="min-h-12 min-w-12 flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            >
              <LayoutGrid className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setSubmitConfirmOpen(true)}
              className="min-h-12 px-3 rounded-xl bg-[var(--accent-strong)] text-white font-semibold text-xs inline-flex items-center gap-1"
            >
              <Send className="w-3.5 h-3.5" />
              Submit
            </button>
          </div>
        </div>
        <div className="h-1 w-full bg-[var(--bg-subtle)]">
          <div
            className="h-full bg-[var(--accent-strong)] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Question & Options Body */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 pb-28">
        <div className="max-w-3xl mx-auto space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              {currentQuestion.sectionTitle &&
                questions.some((q) => q.sectionTitle !== currentQuestion.sectionTitle) && (
                  <span className="px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-semibold">
                    {currentQuestion.sectionTitle}
                  </span>
                )}
              {currentQuestion.topic && (
                <span className="px-2.5 py-1 rounded-full bg-[var(--bg-subtle)] font-semibold">
                  {currentQuestion.topic}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 ml-auto">
              {showLanguageToggle && (
                <LanguageSelector
                  compact
                  value={activeLang}
                  onChange={(nextLang) => void handleLanguageSwitch(nextLang)}
                />
              )}
              <span className="tabular-nums font-medium">
                +{attempt.marksCorrect} / −{attempt.marksWrong}
              </span>
            </div>
          </div>

          <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] card-elevated p-5 sm:p-7 space-y-4">
            <p className="question-prose whitespace-pre-line font-medium leading-relaxed">
              {renderedStem}
            </p>

            {attachedImage && (
              <button
                type="button"
                onClick={() => setZoomImageUrl(attachedImage)}
                className="block w-full rounded-xl border border-[var(--border-subtle)] bg-white p-2"
              >
                <img
                  src={attachedImage}
                  alt="Question diagram"
                  className="max-h-60 mx-auto object-contain rounded"
                />
                <span className="block text-[11px] text-slate-500 mt-1">
                  Tap image to enlarge
                </span>
              </button>
            )}
          </div>

          {/* Large Touch Option Cards */}
          <div className="space-y-3" role="radiogroup" aria-label="Answer options">
            {currentQuestion.options.map((opt) => {
              const isSelected = currentAnswer?.selectedOptionId === opt.id;
              const isCorrectOption = currentQuestion.correctOptionId === opt.id;

              let cardStyle =
                'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent)]';
              let badgeStyle = 'bg-[var(--bg-subtle)] text-[var(--text-primary)]';
              let statusIcon: React.ReactNode = null;

              if (showInstantResult) {
                if (isCorrectOption) {
                  cardStyle =
                    'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100';
                  badgeStyle = 'bg-emerald-600 text-white';
                  statusIcon = (
                    <CheckCircle2
                      className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0"
                      aria-label="Correct answer"
                    />
                  );
                } else if (isSelected && !isCorrectOption) {
                  cardStyle =
                    'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-950 dark:text-rose-100';
                  badgeStyle = 'bg-rose-600 text-white';
                  statusIcon = (
                    <XCircle
                      className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0"
                      aria-label="Wrong answer"
                    />
                  );
                }
              } else if (isSelected) {
                cardStyle =
                  'border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]';
                badgeStyle = 'bg-[var(--accent-strong)] text-white';
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={Boolean(currentAnswer?.isLocked)}
                  onClick={() => void handleSelectOption(opt.id)}
                  className={`w-full min-h-14 p-3.5 rounded-2xl border-2 text-left flex items-center gap-3.5 transition-colors active:scale-[0.99] ${cardStyle}`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl font-bold text-sm flex items-center justify-center shrink-0 ${badgeStyle}`}
                  >
                    {opt.label}
                  </span>
                  <span className="option-prose flex-1 whitespace-pre-line">
                    {extractLanguageText(opt.text, activeLang)}
                  </span>
                  {statusIcon}
                </button>
              );
            })}
          </div>

          {showInstantResult && renderedExplanation && (
            <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Explanation
              </p>
              <p className="text-sm whitespace-pre-line">{renderedExplanation}</p>
            </div>
          )}
        </div>
      </main>

      {/* Fixed Bottom Controls */}
      <footer className="fixed bottom-0 inset-x-0 z-20 bg-[var(--bg-surface)]/95 backdrop-blur-md border-t border-[var(--border-subtle)] safe-pb px-3 sm:px-6 pt-2.5">
        <div className="max-w-3xl mx-auto flex items-center gap-2">
          <button
            type="button"
            disabled={currentIdx === 0 || lockedSectionIds.has(questions[currentIdx - 1]?.sectionId ?? 'general')}
            onClick={() => void goToIndex(currentIdx - 1)}
            className="min-h-12 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </button>

          <button
            type="button"
            onClick={() => void handleToggleMark()}
            className={`min-h-12 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 flex-1 justify-center ${
              currentAnswer?.isMarkedForReview
                ? 'border-amber-500 bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
            }`}
          >
            <Bookmark
              className={`w-4 h-4 ${currentAnswer?.isMarkedForReview ? 'fill-current' : ''}`}
            />
            {currentAnswer?.isMarkedForReview ? 'Marked' : 'Mark for review'}
          </button>

          {!currentAnswer?.isLocked && currentAnswer?.selectedOptionId && (
            <button
              type="button"
              onClick={() => void handleClearOption()}
              aria-label="Clear selected answer"
              className="min-h-12 min-w-12 px-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold inline-flex items-center justify-center"
            >
              <Eraser className="w-4 h-4" />
            </button>
          )}

          {currentIdx < questions.length - 1 ? (
            <button
              type="button"
              onClick={() => void goToIndex(currentIdx + 1)}
              className="min-h-12 px-4 rounded-xl bg-[var(--accent-strong)] text-white text-xs font-semibold inline-flex items-center gap-1"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSubmitConfirmOpen(true)}
              className="min-h-12 px-4 rounded-xl bg-[var(--accent-strong)] text-white text-xs font-semibold inline-flex items-center gap-1"
            >
              Finish
              <Send className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </footer>

      <QuestionPaletteSheet
        open={paletteOpen}
        questions={questions}
        answersMap={answersMap}
        currentIndex={currentIdx}
        lockedSectionIds={lockedSectionIds}
        onSelectQuestion={(idx) => void goToIndex(idx)}
        onClose={() => setPaletteOpen(false)}
      />

      <FocusWarningModal
        open={warningModalOpen}
        exitCount={attempt.focusExitCount}
        maxExits={attempt.maxFocusExits}
        onAcknowledge={() => setWarningModalOpen(false)}
      />

      <ConfirmDialog
        open={submitConfirmOpen}
        title="Submit Test?"
        message={`Answered: ${answeredTotal}\nUnanswered: ${unansweredTotal}\nMarked for review: ${markedTotal}\n\nOnce submitted, your score and review report are saved permanently.`}
        confirmLabel={submitting ? 'Submitting...' : 'Submit Now'}
        onConfirm={() => void finishAttempt('completed')}
        onCancel={() => setSubmitConfirmOpen(false)}
      />

      <ConfirmDialog
        open={exitConfirmOpen}
        title={attempt.mode === 'exam' ? 'Leave Proctored Exam?' : 'Pause Practice Session?'}
        message={
          attempt.mode === 'exam'
            ? 'In Exam mode, the clock keeps running until you submit. Do you want to submit your test now or stay in the exam?'
            : 'Your answers and progress are already saved. You can pause and resume later from the Home screen.'
        }
        confirmLabel={attempt.mode === 'exam' ? 'Submit & Exit' : 'Pause & Exit'}
        cancelLabel="Stay in Test"
        destructive={attempt.mode === 'exam'}
        onConfirm={() => {
          setExitConfirmOpen(false);
          if (attempt.mode === 'exam') {
            void finishAttempt('completed');
          } else {
            void handlePausePracticeAndExit();
          }
        }}
        onCancel={() => setExitConfirmOpen(false)}
      />

      {zoomImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setZoomImageUrl(null)}
          role="dialog"
          aria-modal="true"
        >
          <img
            src={zoomImageUrl}
            alt="Enlarged question diagram"
            className="max-w-full max-h-full rounded-xl bg-white p-2 object-contain"
          />
        </div>
      )}
    </div>
  );
};
