import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ChevronRight,
  Clock,
  FileText,
  Flame,
  Languages,
  Play,
  PlusCircle,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import type { AppRoute } from '../types/navigation';
import type { ExamSummary } from '../types/domain';
import type { DashboardSummary } from '../db/repositories/dashboardRepository';
import { formatHumanDuration } from '../engine/timer';
import { formatLanguageLabel, getSubjectStyle } from '../utils/subjectTheme';
import { getExamChapterTopic } from '../data/preloadedExams';
import { getLocalizedNoteMeta, STUDY_NOTES } from '../data/studyNotes';
import { LanguageSelector } from '../components/common/LanguageSelector';
import studyHeroImg from '../assets/images/study-hero.jpg';

interface HomeScreenProps {
  onNavigate: (route: AppRoute) => void;
}

const CORE_SUBJECTS = ['Biology', 'Chemistry', 'English', 'History', 'PYQ'] as const;

export const HomeScreen: React.FC<HomeScreenProps> = ({ onNavigate }) => {
  const { db, settings, updateSettings, pendingAttempt, refreshPendingAttempt } = useApp();
  const [exams, setExams] = useState<ExamSummary[]>([]);
  const [dash, setDash] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!db) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [ex, summary] = await Promise.all([
          db.exams.listExamSummaries(),
          db.dashboard.getDashboardSummary(),
          refreshPendingAttempt(),
        ]);
        if (active) {
          setExams(ex);
          setDash(summary);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [db, refreshPendingAttempt]);

  const totalQuestionsCount = useMemo(
    () => exams.reduce((sum, e) => sum + e.questionCount, 0),
    [exams]
  );

  const subjectStats = useMemo(() => {
    return CORE_SUBJECTS.map((subj) => {
      const matches = exams.filter((e) => e.subject === subj);
      const qTotal = matches.reduce((s, e) => s + e.questionCount, 0);
      return {
        id: subj,
        style: getSubjectStyle(subj),
        count: matches.length,
        questions: qTotal,
      };
    });
  }, [exams]);

  const featuredSets = useMemo(() => {
    const picks: ExamSummary[] = [];
    for (const exam of exams) {
      if (exam.id.startsWith('lib_2') || exam.id.startsWith('lib_3')) {
        if (!picks.some((p) => p.subject === exam.subject && getExamChapterTopic(p.id, p.topics) === getExamChapterTopic(exam.id, exam.topics))) {
          picks.push(exam);
        }
      }
      if (picks.length >= 4) break;
    }
    for (const subj of CORE_SUBJECTS) {
      if (!picks.some((p) => p.subject === subj)) {
        const match = exams.find((e) => e.subject === subj);
        if (match) picks.push(match);
      }
    }
    for (const e of exams) {
      if (picks.length >= 6) break;
      if (!picks.some((p) => p.id === e.id)) picks.push(e);
    }
    return picks;
  }, [exams]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 safe-pt md:pt-7 pb-26 md:pb-12 space-y-6">
      {/* Compact Study Banner */}
      <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] card-elevated p-4 sm:p-6">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-7 space-y-3">
            {!loading && (
              <span className="inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] tabular-nums">
                {exams.length} Tests • {totalQuestionsCount.toLocaleString()} MCQs • {STUDY_NOTES.length} Notes
              </span>
            )}

            <h1 className="font-editorial text-xl sm:text-2xl font-bold tracking-tight leading-snug">
              Study Notes &amp; Practice Tests
            </h1>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate({ name: 'exams' })}
                className="min-h-11 px-4 rounded-xl bg-[var(--accent-strong)] hover:opacity-95 text-white font-semibold text-xs sm:text-sm inline-flex items-center gap-1.5 shadow-xs transition-opacity"
              >
                <Play className="w-4 h-4" />
                Start Practice
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'create' })}
                className="min-h-11 px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:border-[var(--accent)] font-semibold text-xs sm:text-sm inline-flex items-center gap-1.5 transition-colors"
              >
                <PlusCircle className="w-4 h-4 text-[var(--accent)]" />
                Import Paper
              </button>
            </div>
          </div>

          <div className="md:col-span-5">
            <div className="rounded-2xl overflow-hidden bg-[#FAF6EC] dark:bg-[#1B2436] p-1 border border-[#E6DFD0] dark:border-slate-700/80 shadow-inner">
              <img
                src={studyHeroImg}
                alt="Study desk with textbooks and notes"
                className="w-full h-24 sm:h-36 object-cover rounded-xl dark:brightness-[0.86] dark:contrast-[1.06]"
              />
            </div>
          </div>
        </div>
      </section>

      {pendingAttempt && (
        <div className="rounded-2xl border-2 border-[var(--warm-ochre)] bg-[var(--warm-ochre-soft)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <AlertCircle className="w-5 h-5 text-[var(--warm-ochre)] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="font-bold text-sm">Unfinished Session Ready to Resume</p>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                {pendingAttempt.examTitleSnapshot} •{' '}
                {pendingAttempt.mode === 'exam' ? 'Proctored Exam Mode' : 'Practice Mode'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'testRunner', attemptId: pendingAttempt.id })}
            className="min-h-11 px-5 rounded-xl bg-[var(--warm-ochre)] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 shrink-0 shadow-xs"
          >
            <Play className="w-4 h-4" />
            Resume Session
          </button>
        </div>
      )}

      {/* Compact Study Metrics Strip */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] card-elevated grid grid-cols-3 divide-x divide-[var(--border-subtle)]">
        <div className="p-3 sm:p-4 flex items-center gap-2.5 sm:gap-3">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[var(--warm-ochre-soft)] text-[var(--warm-ochre)] flex items-center justify-center shrink-0">
            <Flame className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[var(--text-secondary)]">Streak</p>
            <p className="text-sm sm:text-lg font-bold tabular-nums leading-tight">
              {dash ? `${dash.currentStreakDays}d` : '0d'}
            </p>
          </div>
        </div>

        <div className="p-3 sm:p-4 flex items-center gap-2.5 sm:gap-3">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[var(--text-secondary)]">Accuracy</p>
            <p className="text-sm sm:text-lg font-bold tabular-nums leading-tight">
              {dash && dash.totalCompletedAttempts > 0
                ? `${Math.round(dash.overallAccuracyPct)}%`
                : '--'}
            </p>
          </div>
        </div>

        <div className="p-3 sm:p-4 flex items-center gap-2.5 sm:gap-3">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[var(--text-secondary)]">Studied</p>
            <p className="text-sm sm:text-lg font-bold tabular-nums leading-tight">
              {dash && dash.totalStudyTimeMs > 0
                ? formatHumanDuration(dash.totalStudyTimeMs)
                : '0m'}
            </p>
          </div>
        </div>
      </section>

      {/* Subject Shelf (2x2 mobile, 4-col desktop — clean single-line stats) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-editorial text-xl font-semibold">Study by Subject</h2>
          {exams.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate({ name: 'exams' })}
              className="min-h-9 px-2.5 text-xs font-semibold text-[var(--accent)] inline-flex items-center gap-0.5 hover:underline"
            >
              View all {exams.length}
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {subjectStats.map((subj) => {
            const Icon = subj.style.icon;
            return (
              <button
                key={subj.id}
                type="button"
                onClick={() => onNavigate({ name: 'exams', subject: subj.id })}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] card-elevated p-4 text-left hover:border-[var(--accent)] transition-all space-y-3 group"
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center ${subj.style.iconBgClass}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <ChevronRight className="w-4 h-4 text-[var(--text-secondary)] group-hover:text-[var(--accent)] transition-colors" />
                </div>
                <div>
                  <p className="font-bold text-sm">{subj.style.label}</p>
                  <p className="text-xs text-[var(--text-secondary)] tabular-nums mt-0.5">
                    {subj.count} {subj.count === 1 ? 'set' : 'sets'} • {subj.questions} Qs
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

        {/* Syllabus & Notes Shelf */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-editorial text-lg sm:text-xl font-semibold">
              {settings.preferredLanguage === 'hi'
                ? 'नर्सिंग सिलेबस व नोट्स'
                : 'Syllabus & Notes'}
            </h2>
            <div className="flex items-center gap-2">
              <LanguageSelector
                compact
                value={settings.preferredLanguage}
                onChange={(lang) => void updateSettings({ preferredLanguage: lang })}
              />
              <button
                type="button"
                onClick={() => onNavigate({ name: 'exams', section: 'notes' })}
                className="min-h-9 px-2.5 text-xs font-semibold text-[var(--accent)] inline-flex items-center gap-0.5 hover:underline shrink-0"
              >
                All {STUDY_NOTES.length}
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {STUDY_NOTES.slice(0, 6).map((note) => {
              const style = getSubjectStyle(note.subject);
              const Icon = style.icon;
              const loc = getLocalizedNoteMeta(note, settings.preferredLanguage);
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => onNavigate({ name: 'noteDetail', noteId: note.id })}
                  className="text-left rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] card-elevated p-3.5 hover:border-[var(--accent)] transition-colors space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${style.iconBgClass}`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full border truncate ${style.badgeClass}`}
                      >
                        {note.category === 'formulas' ? `${style.label} • Formulas` : style.label}
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold text-[var(--accent)] tabular-nums shrink-0">
                      {note.sections.length}U • {note.totalPoints} pts
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    <h3 className="font-bold text-sm leading-snug line-clamp-2">{loc.title}</h3>
                    {settings.preferredLanguage === 'bilingual' && (
                      <p className="text-[11px] font-semibold text-[var(--accent)] line-clamp-1">
                        {note.titleHi}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

      {/* Topic Practice Sets */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-editorial text-lg sm:text-xl font-semibold">Practice Tests</h2>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'exams' })}
            className="min-h-9 px-2 text-xs font-semibold text-[var(--accent)] inline-flex items-center gap-0.5 hover:underline"
          >
            All {exams.length}
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-sm text-[var(--text-secondary)]">
            Loading topic banks from offline storage...
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {featuredSets.map((exam) => {
              const style = getSubjectStyle(exam.subject);
              const Icon = style.icon;
              return (
                <button
                  key={exam.id}
                  type="button"
                  onClick={() => onNavigate({ name: 'examDetail', examId: exam.id })}
                  className="w-full text-left rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] card-elevated p-4 flex items-center gap-3.5 hover:border-[var(--accent)] transition-colors group"
                >
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${style.iconBgClass}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {exam.subject && (
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full border ${style.badgeClass}`}
                        >
                          {exam.subject}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                        <Languages className="w-3 h-3" />
                        {formatLanguageLabel(exam.languageTag)}
                      </span>
                    </div>
                    <h3 className="font-bold text-sm truncate group-hover:text-[var(--accent)] transition-colors">
                      {exam.title}
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)] truncate tabular-nums">
                      {exam.questionCount} Qs
                      {exam.defaultTimeLimitSec
                        ? ` • ${Math.round(exam.defaultTimeLimitSec / 60)} min`
                        : ''}
                      {` • ${getExamChapterTopic(exam.id, exam.topics)}`}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[var(--text-secondary)] shrink-0 group-hover:text-[var(--accent)]" />
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Bottom Row: Custom Import + Recent Attempt */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="space-y-2.5">
          <h2 className="font-editorial text-lg font-semibold">Add Custom Questions</h2>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onNavigate({ name: 'createPaste' })}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] card-elevated p-4 text-left hover:border-[var(--accent)] transition-colors space-y-1.5"
            >
              <PlusCircle className="w-5 h-5 text-[var(--accent)]" />
              <p className="font-bold text-sm">Paste Text</p>
              <p className="text-xs text-[var(--text-secondary)]">Markdown or plain MCQs</p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'createPdf' })}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] card-elevated p-4 text-left hover:border-[var(--accent)] transition-colors space-y-1.5"
            >
              <FileText className="w-5 h-5 text-[var(--warm-ochre)]" />
              <p className="font-bold text-sm">Import PDF</p>
              <p className="text-xs text-[var(--text-secondary)]">Offline text & crop tool</p>
            </button>
          </div>
        </section>

        {dash && dash.history.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="font-editorial text-lg font-semibold">Last Completed Test</h2>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'results', attemptId: dash.history[0].id })}
              className="w-full h-[calc(100%-2.25rem)] text-left rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] card-elevated p-4 flex items-center justify-between gap-3 hover:border-[var(--accent)]"
            >
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                  {dash.history[0].mode}
                </span>
                <p className="font-bold text-sm truncate mt-1.5">
                  {dash.history[0].examTitleSnapshot}
                </p>
                <p className="text-xs text-[var(--text-secondary)] tabular-nums mt-0.5">
                  Score: {dash.history[0].score} / {dash.history[0].maxScore} • Accuracy:{' '}
                  {dash.history[0].accuracyPct}%
                </p>
              </div>
              <span className="text-xs font-semibold text-[var(--accent)] shrink-0 inline-flex items-center gap-0.5">
                Review
                <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </section>
        )}
      </div>
    </div>
  );
};
