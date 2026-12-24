import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  MinusCircle,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import type { AppRoute } from '../types/navigation';
import type { AttemptBundle, ExamLanguage } from '../types/domain';
import { PageHeader } from '../components/layout/PageHeader';
import { LanguageSelector } from '../components/common/LanguageSelector';
import { formatScore, scoreAttempt } from '../engine/scoring';
import { formatHumanDuration } from '../engine/timer';
import { buildWrongAndSkippedQuestions } from '../engine/testGenerator';
import { extractLanguageText, hasDevanagari, hasLatinText } from '../utils/bilingual';

interface ResultsScreenProps {
  attemptId: string;
  onNavigate: (route: AppRoute) => void;
  onBack: () => void;
}

type ReviewFilter = 'all' | 'wrong' | 'skipped' | 'correct' | 'marked';

export const ResultsScreen: React.FC<ResultsScreenProps> = ({
  attemptId,
  onNavigate,
  onBack,
}) => {
  const { db } = useApp();
  const [bundle, setBundle] = useState<AttemptBundle | null>(null);
  const [assetUrls, setAssetUrls] = useState<Map<string, string>>(new Map());
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [reviewLang, setReviewLang] = useState<ExamLanguage>('bilingual');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!db) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await db.attempts.getAttemptBundle(attemptId);
        if (!active || !res) return;
        const assetIds = res.questions
          .map((q) => q.assetId)
          .filter((id): id is string => Boolean(id));
        const urls = await db.media.getManyAsDataUrls(assetIds);
        if (active) {
          setAssetUrls(urls);
          setBundle(res);
          setReviewLang(res.attempt.language ?? 'bilingual');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [db, attemptId]);

  const answerMap = useMemo(() => {
    const map = new Map<string, AttemptBundle['answers'][number]>();
    for (const ans of bundle?.answers ?? []) {
      map.set(ans.attemptQuestionId, ans);
    }
    return map;
  }, [bundle]);

  const scored = useMemo(() => {
    if (!bundle) return null;
    return scoreAttempt(
      bundle.questions,
      bundle.answers,
      bundle.attempt.marksCorrect,
      bundle.attempt.marksWrong
    );
  }, [bundle]);

  if (loading || !bundle || !scored) {
    return (
      <div className="pb-24">
        <PageHeader title="Test Results" onBack={onBack} />
        <div className="max-w-2xl mx-auto p-4 text-sm text-[var(--text-secondary)]">
          Loading results...
        </div>
      </div>
    );
  }

  const { attempt, questions, answers, focusEvents } = bundle;

  const wrongAndSkippedQuestions = buildWrongAndSkippedQuestions(questions, answers);

  const buildWholeReattemptQuestions = () =>
    questions.map((snap, idx) => ({
      id: snap.sourceQuestionId ?? snap.id,
      examId: attempt.examId ?? 'reattempt',
      sectionId: snap.sectionId,
      sortOrder: idx,
      questionText: snap.questionText,
      options: snap.options,
      correctOptionId: snap.correctOptionId,
      explanation: snap.explanation,
      topic: snap.topic,
      assetId: snap.assetId,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }));

  const buildSectionsFromSnapshots = () => {
    const seen = new Map<string, string>();
    for (const q of questions) {
      if (q.sectionId && !seen.has(q.sectionId)) {
        seen.set(q.sectionId, q.sectionTitle ?? 'Section');
      }
    }
    return Array.from(seen.entries()).map(([id, title], idx) => ({
      id,
      title,
      sortOrder: idx,
    }));
  };

  const filteredQuestions = questions.filter((q) => {
    const ans = answerMap.get(q.id);
    const sel = ans?.selectedOptionId ?? null;
    if (filter === 'all') return true;
    if (filter === 'wrong') return Boolean(sel && sel !== q.correctOptionId);
    if (filter === 'skipped') return !sel;
    if (filter === 'correct') return sel === q.correctOptionId;
    if (filter === 'marked') return Boolean(ans?.isMarkedForReview);
    return true;
  });

  return (
    <div className="pb-24 md:pb-12">
      <PageHeader
        title="Result & Review"
        subtitle={`${attempt.examTitleSnapshot} • ${
          attempt.status === 'auto_submitted' ? 'Auto-submitted' : 'Completed'
        }`}
        maxWidthClass="max-w-3xl"
        onBack={onBack}
      />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {/* Score Summary Card */}
        <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] card-elevated p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Net Score
              </p>
              <p className="font-editorial text-3xl sm:text-4xl font-bold tabular-nums mt-0.5">
                {formatScore(scored.score)}{' '}
                <span className="text-base sm:text-lg font-medium text-[var(--text-secondary)]">
                  / {formatScore(scored.maxScore)}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div className="relative w-16 h-16 flex items-center justify-center">
                <svg viewBox="0 0 64 64" className="w-16 h-16 -rotate-90">
                  <circle
                    cx="32"
                    cy="32"
                    r="26"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="6"
                    className="text-[var(--bg-subtle)]"
                  />
                  <circle
                    cx="32"
                    cy="32"
                    r="26"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={`${Math.round((Math.min(100, Math.max(0, scored.accuracyPct)) / 100) * 163.36)} 164`}
                    className="text-[var(--accent)]"
                  />
                </svg>
                <span className="absolute text-xs font-extrabold tabular-nums">
                  {Math.round(scored.accuracyPct)}%
                </span>
              </div>
              <div className="hidden sm:block text-right">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Accuracy
                </p>
                <p className="text-sm font-semibold text-[var(--accent)] tabular-nums">
                  {scored.accuracyPct}%
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 p-3">
              <p className="text-[var(--text-secondary)]">Correct</p>
              <p className="text-base font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                {scored.correctCount}
              </p>
            </div>
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 p-3">
              <p className="text-[var(--text-secondary)]">Wrong</p>
              <p className="text-base font-bold text-rose-700 dark:text-rose-300 tabular-nums">
                {scored.wrongCount} (−{formatScore(scored.negativeMarksLost)})
              </p>
            </div>
            <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
              <p className="text-[var(--text-secondary)]">Skipped</p>
              <p className="text-base font-bold tabular-nums">{scored.skippedCount}</p>
            </div>
            <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
              <p className="text-[var(--text-secondary)]">Avg Time / Q</p>
              <p className="text-base font-bold tabular-nums">
                {formatHumanDuration(scored.avgTimePerQuestionMs)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)] pt-1 border-t border-[var(--border-subtle)]">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              Total time: {formatHumanDuration(attempt.totalDurationMs ?? 0)}
            </span>
            <span>
              Marking: +{attempt.marksCorrect} / −{attempt.marksWrong}
            </span>
          </div>
        </section>

        {/* Proctored Focus Log */}
        {attempt.mode === 'exam' && (
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm inline-flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[var(--accent)]" />
                Focus Monitoring Log
              </h2>
              <span className="text-xs font-bold tabular-nums">
                {attempt.focusExitCount} {attempt.focusExitCount === 1 ? 'exit' : 'exits'}
              </span>
            </div>
            {focusEvents.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                No app exits were detected during this exam.
              </p>
            ) : (
              <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
                {focusEvents.map((ev) => (
                  <li key={ev.id} className="flex justify-between">
                    <span className="capitalize">
                      {ev.eventType === 'background'
                        ? 'Left exam screen'
                        : ev.eventType === 'return'
                        ? 'Returned to exam'
                        : 'Auto-submitted on exit limit'}
                    </span>
                    <span className="tabular-nums">
                      {new Date(ev.occurredAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                      {ev.durationAwayMs !== null
                        ? ` (${formatHumanDuration(ev.durationAwayMs)} away)`
                        : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* Reattempt Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() =>
              onNavigate({
                name: 'examSetup',
                examId: attempt.examId,
                examTitle: attempt.examTitleSnapshot,
                questions: buildWholeReattemptQuestions(),
                sections: buildSectionsFromSnapshots(),
                defaultCorrect: attempt.marksCorrect,
                defaultWrong: attempt.marksWrong,
                defaultTimeLimitSec: attempt.totalTimeLimitSec,
                parentAttemptId: attempt.id,
              })
            }
            className="min-h-12 px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-semibold text-sm inline-flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4 text-[var(--accent)]" />
            Reattempt Whole Test
          </button>

          <button
            type="button"
            disabled={wrongAndSkippedQuestions.length === 0}
            onClick={() =>
              onNavigate({
                name: 'examSetup',
                examId: attempt.examId,
                examTitle: `${attempt.examTitleSnapshot} (Wrong & Skipped)`,
                questions: wrongAndSkippedQuestions,
                sections: buildSectionsFromSnapshots(),
                defaultCorrect: attempt.marksCorrect,
                defaultWrong: attempt.marksWrong,
                parentAttemptId: attempt.id,
              })
            }
            className="min-h-12 px-4 rounded-xl bg-[var(--accent-strong)] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-40"
          >
            <RefreshCw className="w-4 h-4" />
            Reattempt Wrong & Skipped ({wrongAndSkippedQuestions.length})
          </button>
        </div>

        {/* Topic Breakdown */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <h2 className="font-bold text-sm">Topic Breakdown</h2>
          <div className="space-y-2.5">
            {scored.topicBreakdown.map((topic) => (
              <div
                key={topic.topic}
                className="rounded-xl bg-[var(--bg-subtle)]/70 p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold min-w-0 truncate">{topic.topic}</span>
                  <span className="font-bold tabular-nums whitespace-nowrap shrink-0">
                    {topic.accuracyPct}% acc • {formatScore(topic.netScore)}/{formatScore(topic.maxScore)}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--border-subtle)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--accent-strong)]"
                    style={{ width: `${Math.max(0, Math.min(100, topic.accuracyPct))}%` }}
                  />
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {topic.correct} correct • {topic.wrong} wrong • {topic.skipped} skipped • avg{' '}
                  {formatHumanDuration(topic.avgTimeMs)}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Full Answer Review */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-base">Answer Review</h2>
            {questions.some(
              (q) =>
                hasDevanagari(q.questionText) &&
                (hasLatinText(q.questionText) || q.options.some((o) => hasDevanagari(o.text)))
            ) && (
              <LanguageSelector compact value={reviewLang} onChange={setReviewLang} />
            )}
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {(
              [
                { id: 'all', label: `All (${questions.length})` },
                { id: 'wrong', label: `Wrong (${scored.wrongCount})` },
                { id: 'skipped', label: `Skipped (${scored.skippedCount})` },
                { id: 'correct', label: `Correct (${scored.correctCount})` },
                { id: 'marked', label: 'Marked' },
              ] as Array<{ id: ReviewFilter; label: string }>
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilter(pill.id)}
                className={`min-h-10 px-3.5 rounded-full text-xs font-semibold whitespace-nowrap border ${
                  filter === pill.id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {filteredQuestions.map((q) => {
              const ans = answerMap.get(q.id);
              const selected = ans?.selectedOptionId ?? null;
              const isCorrect = selected === q.correctOptionId;
              const isSkipped = !selected;
              const imgUrl = q.assetId ? assetUrls.get(q.assetId) : null;

              return (
                <div
                  key={q.id}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold">
                      Q{q.orderIndex + 1}
                      {q.topic ? ` • ${q.topic}` : ''}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[var(--text-secondary)] tabular-nums">
                        {formatHumanDuration(ans?.timeSpentMs ?? 0)}
                      </span>
                      {isSkipped ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)] font-semibold">
                          <MinusCircle className="w-3.5 h-3.5" />
                          Skipped (0)
                        </span>
                      ) : isCorrect ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" />+{attempt.marksCorrect}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 font-semibold">
                          <XCircle className="w-3.5 h-3.5" />−{attempt.marksWrong}
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-sm font-medium whitespace-pre-line">
                    {extractLanguageText(q.questionText, reviewLang)}
                  </p>

                  {imgUrl && (
                    <img
                      src={imgUrl}
                      alt="Question diagram"
                      className="max-h-48 rounded-lg border border-[var(--border-subtle)] bg-white p-1 mx-auto object-contain"
                    />
                  )}

                  <div className="space-y-1.5">
                    {q.options.map((opt) => {
                      const optCorrect = opt.id === q.correctOptionId;
                      const optChosen = opt.id === selected;
                      let rowClass =
                        'border-[var(--border-subtle)] bg-[var(--bg-page)]';
                      if (optCorrect) {
                        rowClass =
                          'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40';
                      } else if (optChosen) {
                        rowClass = 'border-rose-500 bg-rose-50 dark:bg-rose-950/40';
                      }
                      return (
                        <div
                          key={opt.id}
                          className={`rounded-xl border px-3 py-2 text-xs flex items-center gap-2.5 ${rowClass}`}
                        >
                          <span className="font-bold">{opt.label})</span>
                          <span className="flex-1">{extractLanguageText(opt.text, reviewLang)}</span>
                          {optCorrect && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          )}
                          {optChosen && !optCorrect && (
                            <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {q.explanation && (
                    <div className="rounded-xl bg-[var(--bg-subtle)]/70 p-3 text-xs space-y-0.5">
                      <p className="font-bold text-[var(--accent)]">Explanation</p>
                      <p className="whitespace-pre-line">{q.explanation}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
