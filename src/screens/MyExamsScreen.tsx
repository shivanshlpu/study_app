import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronRight,
  Languages,
  NotebookText,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import type { AppRoute } from '../types/navigation';
import type { ExamSummary } from '../types/domain';
import { PageHeader } from '../components/layout/PageHeader';
import { EmptyState } from '../components/common/EmptyState';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { seedSampleExamIfNeeded } from '../services/sampleExam';
import { formatLanguageLabel, getSubjectStyle } from '../utils/subjectTheme';
import { getNoteCategoryLabel, STUDY_NOTES } from '../data/studyNotes';
import studySubjectsImg from '../assets/images/study-subjects.jpg';
import studyEmptyImg from '../assets/images/study-empty.jpg';

interface MyExamsScreenProps {
  initialSubject?: string;
  initialSection?: 'tests' | 'notes';
  onNavigate: (route: AppRoute) => void;
}

const SUBJECT_TABS = ['All', 'Biology', 'Chemistry', 'English', 'History', 'Custom'] as const;
const NOTES_FILTER_TABS = [
  'All',
  'Syllabus',
  'Formulas',
  'Physics',
  'Chemistry',
  'Biology',
  'English',
  'GK',
] as const;

export const MyExamsScreen: React.FC<MyExamsScreenProps> = ({
  initialSubject,
  initialSection = 'tests',
  onNavigate,
}) => {
  const { db } = useApp();
  const [exams, setExams] = useState<ExamSummary[]>([]);
  const [activeSection, setActiveSection] = useState<'tests' | 'notes'>(initialSection);
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>(initialSubject ?? 'All');
  const [notesFilter, setNotesFilter] = useState<string>('All');
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<ExamSummary | null>(null);

  useEffect(() => {
    if (initialSubject) {
      setSubjectFilter(initialSubject);
    }
  }, [initialSubject]);

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection]);

  const loadExams = useCallback(async () => {
    if (!db) return;
    setLoading(true);
    try {
      const list = await db.exams.listExamSummaries();
      setExams(list);
    } finally {
      setLoading(false);
    }
  }, [db]);

  useEffect(() => {
    void loadExams();
  }, [loadExams]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exams.filter((exam) => {
      if (subjectFilter === 'Custom') {
        if (exam.isSample) return false;
      } else if (subjectFilter !== 'All') {
        if ((exam.subject ?? 'General') !== subjectFilter) return false;
      }
      if (!q) return true;
      return (
        exam.title.toLowerCase().includes(q) ||
        (exam.subject ?? '').toLowerCase().includes(q) ||
        exam.topics.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [exams, search, subjectFilter]);

  const totalQs = useMemo(
    () => filtered.reduce((sum, e) => sum + e.questionCount, 0),
    [filtered]
  );

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return STUDY_NOTES.filter((n) => {
      if (notesFilter === 'Formulas') {
        if (n.category !== 'formulas') return false;
      } else if (notesFilter !== 'All') {
        if (n.subject !== notesFilter) return false;
      }
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.subtitle.toLowerCase().includes(q) ||
        n.subject.toLowerCase().includes(q) ||
        n.sections.some(
          (sec) =>
            sec.title.toLowerCase().includes(q) ||
            sec.points.some((p) => p.text.toLowerCase().includes(q))
        )
      );
    });
  }, [search, notesFilter]);

  const handleConfirmDelete = async () => {
    if (!db || !deleteTarget) return;
    await db.exams.deleteExam(deleteTarget.id);
    setDeleteTarget(null);
    await loadExams();
  };

  const handleRestoreLibrary = async () => {
    if (!db) return;
    await seedSampleExamIfNeeded(db.exams, db.settings, true);
    await loadExams();
  };

  return (
    <div className="pb-26 md:pb-12">
      <PageHeader
        title="Study Library"
        subtitle={`${exams.length} practice tests • ${STUDY_NOTES.length} study note guides`}
        rightSlot={
          <button
            type="button"
            onClick={() => onNavigate({ name: 'create' })}
            className="min-h-11 px-3.5 rounded-xl bg-[var(--accent-strong)] text-white text-sm font-semibold inline-flex items-center gap-1.5 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            New Test
          </button>
        }
      />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 space-y-4">
        {/* Segmented Library Mode Switch: Practice Tests | Study Notes */}
        <div
          className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] max-w-md"
          role="tablist"
          aria-label="Study library sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === 'tests'}
            onClick={() => setActiveSection('tests')}
            className={`min-h-10 px-3 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all ${
              activeSection === 'tests'
                ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Practice Tests ({exams.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === 'notes'}
            onClick={() => setActiveSection('notes')}
            className={`min-h-10 px-3 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all ${
              activeSection === 'notes'
                ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <NotebookText className="w-4 h-4" />
            Study Notes ({STUDY_NOTES.length})
          </button>
        </div>

        {/* Top Control Row: Banner + Search */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-stretch">
          <div className="md:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] card-elevated flex items-center gap-3.5 p-3">
            <div className="w-16 h-16 rounded-xl bg-[#FAF6EC] dark:bg-[#1B2436] p-1 border border-[#E6DFD0] dark:border-slate-700 shrink-0">
              <img
                src={studySubjectsImg}
                alt="Science and humanities study supplies"
                className="w-full h-full rounded-lg object-cover dark:brightness-90"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="font-editorial font-semibold text-base leading-tight">
                {activeSection === 'notes' ? 'Revision Notes & Guides' : 'Topic Question Banks'}
              </p>
              <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                {activeSection === 'notes'
                  ? `${filteredNotes.length} curated guides • ${filteredNotes.reduce((s, n) => s + n.totalPoints, 0)} revision points`
                  : `${filtered.length} ${filtered.length === 1 ? 'set' : 'sets'} • ${totalQs.toLocaleString()} ready questions`}
              </p>
            </div>
          </div>

          <div className="md:col-span-7 flex flex-col justify-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  activeSection === 'notes'
                    ? 'Search syllabus, formulas, laws, reagents, or units...'
                    : 'Search by topic, chapter, or test title...'
                }
                className="w-full min-h-12 pl-10 pr-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>

            {activeSection === 'tests' ? (
              <div className="flex flex-wrap gap-2">
                {SUBJECT_TABS.map((subj) => {
                  const active = subjectFilter === subj;
                  return (
                    <button
                      key={subj}
                      type="button"
                      onClick={() => setSubjectFilter(subj)}
                      className={`min-h-9 px-3.5 rounded-full text-xs font-semibold border transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent)]/50'
                      }`}
                    >
                      {subj}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {NOTES_FILTER_TABS.map((tab) => {
                  const active = notesFilter === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setNotesFilter(tab)}
                      className={`min-h-9 px-3.5 rounded-full text-xs font-semibold border transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent)]/50'
                      }`}
                    >
                      {tab}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {activeSection === 'notes' ? (
          filteredNotes.length === 0 ? (
            <EmptyState
              imageSrc={studyEmptyImg}
              imageAlt="Open study notebook"
              title="No matching study notes"
              description="Try clearing your search or switching subject filters to view all syllabus, formula sheets, and unit notes."
              actionLabel="Show All Guides"
              onAction={() => {
                setSearch('');
                setNotesFilter('All');
              }}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredNotes.map((note) => {
                const style = getSubjectStyle(note.subject);
                const NoteIcon = style.icon;
                return (
                  <div
                    key={note.id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] card-elevated p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-[var(--accent)] transition-colors"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${style.iconBgClass}`}
                        >
                          <NoteIcon className="w-4 h-4" />
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full border ${style.badgeClass}`}
                        >
                          {style.label} • {getNoteCategoryLabel(note.category)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                          <Languages className="w-3 h-3" />
                          {note.medium}
                        </span>
                      </div>

                      <h3 className="font-bold text-base leading-snug">{note.title}</h3>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {note.subtitle}
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {note.sections.slice(0, 3).map((sec) => (
                          <span
                            key={sec.id}
                            className="text-[11px] px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                          >
                            {sec.title.split('(')[0].replace(/`([^`]+)`/g, '$1').trim()}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
                      <span className="text-xs font-medium text-[var(--text-secondary)] tabular-nums">
                        {note.sections.length} units • {note.totalPoints} points
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onNavigate({ name: 'noteDetail', noteId: note.id })}
                          className="min-h-10 px-3.5 rounded-xl bg-[var(--accent-strong)] text-white font-semibold text-xs inline-flex items-center gap-1"
                        >
                          {note.category === 'syllabus' ? 'View Syllabus' : 'Read Notes'}
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : loading ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-sm text-[var(--text-secondary)]">
            Loading exams from offline SQLite...
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            imageSrc={studyEmptyImg}
            imageAlt="Open notebook and study mug"
            title={search || subjectFilter !== 'All' ? 'No matching tests' : 'Your library is empty'}
            description={
              search || subjectFilter !== 'All'
                ? 'Try clearing your search or switching to All subjects.'
                : 'Restore the preloaded NCERT, English, and History topic banks or create a custom test.'
            }
            actionLabel={subjectFilter !== 'All' || search ? 'Show All Tests' : 'Create an Exam'}
            onAction={() => {
              if (subjectFilter !== 'All' || search) {
                setSearch('');
                setSubjectFilter('All');
              } else {
                onNavigate({ name: 'create' });
              }
            }}
            secondaryLabel="Restore Preloaded Banks"
            onSecondaryAction={handleRestoreLibrary}
          />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filtered.map((exam) => {
                const style = getSubjectStyle(exam.subject);
                const Icon = style.icon;
                return (
                  <div
                    key={exam.id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] card-elevated p-4 flex flex-col justify-between gap-3.5 hover:border-[var(--accent)] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onNavigate({ name: 'examDetail', examId: exam.id })}
                      className="text-left space-y-2.5 flex-1"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${style.iconBgClass}`}
                          >
                            <Icon className="w-4 h-4" />
                          </span>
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
                        {exam.incompleteCount > 0 && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--warm-ochre-soft)] text-[var(--warm-ochre)] shrink-0">
                            <AlertTriangle className="w-3 h-3" />
                            {exam.incompleteCount} review
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="font-bold text-base leading-snug">{exam.title}</h3>
                        <p className="text-xs text-[var(--text-secondary)] mt-1 line-clamp-2">
                          {exam.description ||
                            (exam.topics.length > 0 ? exam.topics.join(', ') : 'Practice set')}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-subtle)]">
                      <span className="text-xs text-[var(--text-secondary)] tabular-nums font-medium">
                        {exam.questionCount} Qs
                        {exam.defaultTimeLimitSec
                          ? ` • ${Math.round(exam.defaultTimeLimitSec / 60)}m`
                          : ''}
                        {` • +${exam.defaultMarkingCorrect}/−${exam.defaultMarkingWrong}`}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(exam)}
                          aria-label={`Delete ${exam.title}`}
                          className="min-h-10 min-w-10 flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate({ name: 'examDetail', examId: exam.id })}
                          className="min-h-10 px-3.5 rounded-xl bg-[var(--accent-soft)] hover:bg-[var(--accent-strong)] text-[var(--accent)] hover:text-white font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Practice
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {exams.length < 18 && (
              <button
                type="button"
                onClick={handleRestoreLibrary}
                className="w-full min-h-12 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm font-semibold inline-flex items-center justify-center gap-2 text-[var(--text-secondary)]"
              >
                <RotateCcw className="w-4 h-4" />
                Restore Preloaded Topic Banks
              </button>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Exam?"
        message={`Delete "${deleteTarget?.title ?? ''}" from your library?\n\nPast attempt results and score history remain safely preserved as snapshots.`}
        confirmLabel="Delete Exam"
        destructive
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
