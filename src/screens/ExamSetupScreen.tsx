import React, { useMemo, useState } from 'react';
import { Languages, Shield, Sparkles, Play } from 'lucide-react';
import { useApp } from '../state/AppContext';
import type { AppRoute } from '../types/navigation';
import {
  MARKING_PRESETS,
  type AttemptMode,
  type ExamLanguage,
  type Question,
  type TimingMode,
} from '../types/domain';
import { PageHeader } from '../components/layout/PageHeader';
import { LanguageSelector } from '../components/common/LanguageSelector';
import { detectPaperLanguageTag } from '../utils/bilingual';

interface ExamSetupScreenProps {
  examId: string | null;
  examTitle: string;
  questions: Question[];
  sections: Array<{ id: string; title: string; sortOrder: number }>;
  defaultCorrect?: number;
  defaultWrong?: number;
  defaultTimeLimitSec?: number | null;
  parentAttemptId?: string | null;
  onNavigate: (route: AppRoute) => void;
  onBack: () => void;
}

export const ExamSetupScreen: React.FC<ExamSetupScreenProps> = ({
  examId,
  examTitle,
  questions,
  sections,
  defaultCorrect,
  defaultWrong,
  defaultTimeLimitSec,
  parentAttemptId,
  onNavigate,
  onBack,
}) => {
  const { db, settings, refreshPendingAttempt } = useApp();

  const paperLanguage = useMemo(() => detectPaperLanguageTag(questions), [questions]);

  const [mode, setMode] = useState<AttemptMode>('practice');
  const [instantFeedback, setInstantFeedback] = useState<boolean>(true);
  const [language, setLanguage] = useState<ExamLanguage>(() => settings.preferredLanguage);
  const [timingMode, setTimingMode] = useState<TimingMode>('total');
  const [totalMinutes, setTotalMinutes] = useState<number>(
    defaultTimeLimitSec ? Math.max(1, Math.round(defaultTimeLimitSec / 60)) : Math.max(5, questions.length)
  );

  // Determine active sections present in the selected questions
  const activeSections = useMemo(() => {
    const map = new Map<string, string>();
    const titleById = new Map(sections.map((s) => [s.id, s.title]));
    for (const q of questions) {
      const sid = q.sectionId ?? 'general';
      const stitle = q.sectionId ? (titleById.get(q.sectionId) ?? 'General') : 'General';
      if (!map.has(sid)) map.set(sid, stitle);
    }
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }));
  }, [questions, sections]);

  const [sectionMinutes, setSectionMinutes] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    for (const sec of activeSections) {
      init[sec.id] = 15;
    }
    return init;
  });

  const [marksCorrect, setMarksCorrect] = useState<number>(
    defaultCorrect ?? settings.defaultMarkingCorrect
  );
  const [marksWrong, setMarksWrong] = useState<number>(
    defaultWrong ?? settings.defaultMarkingWrong
  );
  const [shuffleQuestions, setShuffleQuestions] = useState<boolean>(false);
  const [shuffleOptions, setShuffleOptions] = useState<boolean>(false);
  const [maxFocusExits, setMaxFocusExits] = useState<number>(settings.defaultMaxFocusExits);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleModeChange = (nextMode: AttemptMode) => {
    setMode(nextMode);
    if (nextMode === 'exam') {
      setInstantFeedback(false);
      if (timingMode === 'untimed') {
        setTimingMode('total');
      }
    } else {
      setInstantFeedback(true);
    }
  };

  const handleStart = async () => {
    if (!db) return;
    setError(null);
    setStarting(true);
    try {
      const sectionTimeLimits: Record<string, number> = {};
      for (const sec of activeSections) {
        sectionTimeLimits[sec.id] = Math.max(1, sectionMinutes[sec.id] ?? 15) * 60;
      }

      const bundle = await db.attempts.startAttempt({
        examId,
        examTitle,
        questions,
        sections: sections.length > 0 ? sections : [{ id: 'general', title: 'General', sortOrder: 0 }],
        config: {
          mode,
          instantFeedback: mode === 'practice' ? instantFeedback : false,
          shuffleQuestions,
          shuffleOptions,
          language,
          marksCorrect: Math.max(0, marksCorrect),
          marksWrong: Math.max(0, marksWrong),
          timingMode,
          totalTimeLimitSec: timingMode === 'total' ? Math.max(1, totalMinutes) * 60 : null,
          sectionTimeLimits,
          maxFocusExits: mode === 'exam' ? maxFocusExits : null,
          parentAttemptId: parentAttemptId ?? null,
          titleOverride: examTitle,
        },
      });
      await refreshPendingAttempt();
      onNavigate({ name: 'testRunner', attemptId: bundle.attempt.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start test.');
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="pb-24 md:pb-12">
      <PageHeader
        title="Exam Setup"
        subtitle={`${examTitle} • ${questions.length} Qs`}
        maxWidthClass="max-w-3xl"
        onBack={onBack}
      />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {error && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 p-3 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* Mode selection */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <h2 className="font-bold text-sm uppercase tracking-wider text-[var(--text-secondary)]">
            Session Mode
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleModeChange('practice')}
              className={`min-h-14 rounded-xl border p-3 text-left transition-colors ${
                mode === 'practice'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-page)]'
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-sm">
                <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                Practice
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                Relaxed pace, optional instant feedback & explanations.
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleModeChange('exam')}
              className={`min-h-14 rounded-xl border p-3 text-left transition-colors ${
                mode === 'exam'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-page)]'
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-sm">
                <Shield className="w-4 h-4 text-[var(--accent)]" />
                Exam (Proctored)
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                Focus monitoring, full screen, no instant answers.
              </p>
            </button>
          </div>

          {mode === 'practice' ? (
            <label className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)] min-h-12 cursor-pointer">
              <div>
                <p className="font-semibold text-sm">Instant feedback</p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Lock answer on tap, show correct option & explanation
                </p>
              </div>
              <input
                type="checkbox"
                checked={instantFeedback}
                onChange={(e) => setInstantFeedback(e.target.checked)}
                className="w-5 h-5 accent-teal-600"
              />
            </label>
          ) : (
            <div className="rounded-xl bg-[var(--bg-subtle)] p-3 space-y-2.5 text-xs">
              <p className="text-[var(--text-secondary)]">
                <strong>Focus monitoring:</strong> Keeps screen awake, turns on full screen, blocks screenshots where Android allows, and records app exits. It cannot stop someone using a second device.
              </p>
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="max-exits-select" className="font-semibold text-sm">
                  Auto-submit after exits
                </label>
                <select
                  id="max-exits-select"
                  value={maxFocusExits}
                  onChange={(e) => setMaxFocusExits(Number.parseInt(e.target.value, 10))}
                  className="min-h-11 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-semibold text-sm"
                >
                  <option value={1}>1 exit</option>
                  <option value={2}>2 exits</option>
                  <option value={3}>3 exits</option>
                  <option value={5}>5 exits</option>
                  <option value={0}>Warn only (never auto-submit)</option>
                </select>
              </div>
            </div>
          )}
        </section>

        {/* Language Medium */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-sm uppercase tracking-wider text-[var(--text-secondary)] inline-flex items-center gap-1.5">
              <Languages className="w-4 h-4 text-[var(--accent)]" />
              Question Language
            </h2>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
              {paperLanguage === 'bilingual'
                ? 'EN + Hindi Available'
                : paperLanguage === 'hi'
                  ? 'Hindi Medium'
                  : 'English Medium'}
            </span>
          </div>
          <LanguageSelector value={language} onChange={setLanguage} />
          {paperLanguage !== 'bilingual' && (
            <p className="text-xs text-[var(--text-secondary)]">
              This question bank is authored in {paperLanguage === 'hi' ? 'Hindi' : 'English'}; questions remain readable even if you switch medium.
            </p>
          )}
        </section>

        {/* Timing */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <h2 className="font-bold text-sm uppercase tracking-wider text-[var(--text-secondary)]">
            Time Limit
          </h2>
          <div className="grid grid-cols-3 gap-2">
            {(['total', 'section', 'untimed'] as TimingMode[]).map((tm) => {
              const disabled = mode === 'exam' && tm === 'untimed';
              return (
                <button
                  key={tm}
                  type="button"
                  disabled={disabled}
                  onClick={() => setTimingMode(tm)}
                  className={`min-h-12 px-2 rounded-xl border text-xs font-semibold capitalize disabled:opacity-40 ${
                    timingMode === tm
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)]'
                  }`}
                >
                  {tm === 'total' ? 'Total Time' : tm === 'section' ? 'Per Section' : 'Untimed'}
                </button>
              );
            })}
          </div>

          {timingMode === 'total' && (
            <div className="flex items-center justify-between gap-3 pt-1">
              <label htmlFor="total-minutes" className="text-sm font-medium">
                Minutes for whole test
              </label>
              <input
                id="total-minutes"
                type="number"
                min={1}
                max={360}
                value={totalMinutes}
                onChange={(e) => setTotalMinutes(Math.max(1, Number.parseInt(e.target.value, 10) || 1))}
                className="w-24 min-h-12 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-center font-bold text-sm"
              />
            </div>
          )}

          {timingMode === 'section' && (
            <div className="space-y-2 pt-1">
              {activeSections.map((sec) => (
                <div key={sec.id} className="flex items-center justify-between gap-3">
                  <span className="text-sm truncate flex-1">{sec.title}</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={180}
                      value={sectionMinutes[sec.id] ?? 15}
                      onChange={(e) =>
                        setSectionMinutes((prev) => ({
                          ...prev,
                          [sec.id]: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                        }))
                      }
                      className="w-20 min-h-11 px-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-center font-bold text-sm"
                    />
                    <span className="text-xs text-[var(--text-secondary)]">min</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Marking */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <h2 className="font-bold text-sm uppercase tracking-wider text-[var(--text-secondary)]">
            Marking Scheme (Skipped = 0)
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {MARKING_PRESETS.map((preset) => {
              const selected =
                marksCorrect === preset.correct && marksWrong === preset.wrong;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setMarksCorrect(preset.correct);
                    setMarksWrong(preset.wrong);
                  }}
                  className={`min-h-12 px-2 rounded-xl border text-xs font-bold tabular-nums ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label htmlFor="marks-correct" className="block text-xs text-[var(--text-secondary)] mb-1">
                Correct (+ marks)
              </label>
              <input
                id="marks-correct"
                type="number"
                step="0.01"
                min={0}
                value={marksCorrect}
                onChange={(e) => setMarksCorrect(Math.max(0, Number.parseFloat(e.target.value) || 0))}
                className="w-full min-h-12 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] font-bold text-sm"
              />
            </div>
            <div>
              <label htmlFor="marks-wrong" className="block text-xs text-[var(--text-secondary)] mb-1">
                Wrong (− penalty)
              </label>
              <input
                id="marks-wrong"
                type="number"
                step="0.01"
                min={0}
                value={marksWrong}
                onChange={(e) => setMarksWrong(Math.max(0, Number.parseFloat(e.target.value) || 0))}
                className="w-full min-h-12 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] font-bold text-sm"
              />
            </div>
          </div>
        </section>

        {/* Shuffle */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
          <label className="flex items-center justify-between gap-3 min-h-12 cursor-pointer">
            <span className="font-semibold text-sm">Shuffle questions</span>
            <input
              type="checkbox"
              checked={shuffleQuestions}
              onChange={(e) => setShuffleQuestions(e.target.checked)}
              className="w-5 h-5 accent-teal-600"
            />
          </label>
          <label className="flex items-center justify-between gap-3 min-h-12 border-t border-[var(--border-subtle)] pt-2 cursor-pointer">
            <span className="font-semibold text-sm">Shuffle options inside each question</span>
            <input
              type="checkbox"
              checked={shuffleOptions}
              onChange={(e) => setShuffleOptions(e.target.checked)}
              className="w-5 h-5 accent-teal-600"
            />
          </label>
        </section>

        <button
          type="button"
          disabled={starting || questions.length === 0}
          onClick={() => void handleStart()}
          className="w-full min-h-14 rounded-2xl bg-[var(--accent-strong)] text-white font-bold text-base flex items-center justify-center gap-2 shadow-sm disabled:opacity-40"
        >
          <Play className="w-5 h-5" />
          {starting ? 'Preparing Session...' : `Start ${mode === 'exam' ? 'Exam' : 'Practice'}`}
        </button>
      </div>
    </div>
  );
};
