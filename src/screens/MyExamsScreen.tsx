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
import { PRELOADED_EXAMS, getExamChapterTopic } from '../data/preloadedExams';
import { getLocalizedNoteMeta, getNoteCategoryLabel, STUDY_NOTES } from '../data/studyNotes';
import { LanguageSelector } from '../components/common/LanguageSelector';
import studyEmptyImg from '../assets/images/study-empty.jpg';

interface MyExamsScreenProps {
  initialSubject?: string;
  initialSection?: 'tests' | 'notes';
  onNavigate: (route: AppRoute) => void;
}

const SUBJECT_TABS = ['All', 'PYQ', 'Biology', 'Chemistry', 'English', 'History', 'Custom'] as const;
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
  const { db, settings, updateSettings } = useApp();
  const [exams, setExams] = useState<ExamSummary[]>([]);
  const [activeSection, setActiveSection] = useState<'tests' | 'notes'>(initialSection);
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>(initialSubject ?? 'All');
  const [topicFilter, setTopicFilter] = useState<string>('All Topics');
  const [notesFilter, setNotesFilter] = useState<string>('All');
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<ExamSummary | null>(null);

  useEffect(() => {
    if (initialSubject) {
      setSubjectFilter(initialSubject);
      setTopicFilter('All Topics');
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

  const subjectMatchedExams = useMemo(() => {
    return exams.filter((exam) => {
      if (subjectFilter === 'Custom') {
        return !exam.isSample;
      }
      if (subjectFilter !== 'All') {
        return (exam.subject ?? 'General') === subjectFilter;
      }
      return true;
    });
  }, [exams, subjectFilter]);

  const availableTopics = useMemo(() => {
    const counts = new Map<string, number>();
    for (const exam of subjectMatchedExams) {
      const ch = getExamChapterTopic(exam.id, exam.topics);
      counts.set(ch, (counts.get(ch) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([topic, count]) => ({ topic, count }));
  }, [subjectMatchedExams]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subjectMatchedExams.filter((exam) => {
      const ch = getExamChapterTopic(exam.id, exam.topics);
      if (topicFilter !== 'All Topics' && ch !== topicFilter) {
        return false;
      }
      if (!q) return true;
      return (
        exam.title.toLowerCase().includes(q) ||
        (exam.subject ?? '').toLowerCase().includes(q) ||
        ch.toLowerCase().includes(q) ||
        exam.topics.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [subjectMatchedExams, topicFilter, search]);

  const groupedByTopic = useMemo(() => {
    const groups = new Map<string, { topic: string; subject: string; items: ExamSummary[]; totalQs: number }>();
    for (const exam of filtered) {
      const ch = getExamChapterTopic(exam.id, exam.topics);
      const key = subjectFilter === 'All' ? `${exam.subject ?? 'General'}::${ch}` : ch;
      let group = groups.get(key);
      if (!group) {
        group = {
          topic: ch,
          subject: exam.subject ?? 'General',
          items: [],
          totalQs: 0,
        };
        groups.set(key, group);
      }
      group.items.push(exam);
      group.totalQs += exam.questionCount;
    }
    return Array.from(groups.values());
  }, [filtered, subjectFilter]);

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
        n.titleHi.toLowerCase().includes(q) ||
        n.subtitle.toLowerCase().includes(q) ||
        n.subtitleHi.toLowerCase().includes(q) ||
        n.subject.toLowerCase().includes(q) ||
        n.sections.some(
          (sec) =>
            sec.title.toLowerCase().includes(q) ||
            sec.points.some((p) => p.text.toLowerCase().includes(q))
        ) ||
        n.sectionsHi.some(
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
        title="Library"
        subtitle={
          activeSection === 'notes'
            ? `${filteredNotes.length} guides • ${filteredNotes.reduce((s, n) => s + n.totalPoints, 0)} points`
            : `${filtered.length} sets • ${totalQs.toLocaleString()} Qs`
        }
        rightSlot={
          <button
            type="button"
            onClick={() => onNavigate({ name: 'create' })}
            className="min-h-10 px-3.5 rounded-xl bg-[var(--accent-strong)] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            New Test
          </button>
        }
      />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 space-y-3.5">
        {/* Segmented Switch + Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <div
              className="grid grid-cols-2 gap-1 p-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] w-full sm:w-auto"
              role="tablist"
              aria-label="Study library sections"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeSection === 'tests'}
                onClick={() => setActiveSection('tests')}
                className={`min-h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                  activeSection === 'tests'
                    ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                Tests ({exams.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeSection === 'notes'}
                onClick={() => setActiveSection('notes')}
                className={`min-h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                  activeSection === 'notes'
                    ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <NotebookText className="w-3.5 h-3.5" />
                Notes ({STUDY_NOTES.length})
              </button>
            </div>

            {activeSection === 'notes' && (
              <LanguageSelector
                compact
                value={settings.preferredLanguage}
                onChange={(lang) => void updateSettings({ preferredLanguage: lang })}
              />
            )}
          </div>

          <div className="relative sm:w-72">
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={activeSection === 'notes' ? 'Search notes & formulas...' : 'Search topic or test...'}
              className="w-full min-h-10 pl-9 pr-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
          </div>
        </div>

        {/* Filters */}
        <div>

            {activeSection === 'tests' ? (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  {SUBJECT_TABS.map((subj) => {
                    const active = subjectFilter === subj;
                    return (
                      <button
                        key={subj}
                        type="button"
                        onClick={() => {
                          setSubjectFilter(subj);
                          setTopicFilter('All Topics');
                        }}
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

                {subjectFilter !== 'All' && availableTopics.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setTopicFilter('All Topics')}
                      className={`min-h-8 px-3 rounded-lg text-[11px] font-semibold shrink-0 border transition-colors ${
                        topicFilter === 'All Topics'
                          ? 'border-[var(--accent)] bg-[var(--accent-strong)] text-white'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent)]/50'
                      }`}
                    >
                      All Topics ({subjectMatchedExams.length})
                    </button>
                    {availableTopics.map(({ topic, count }) => {
                      const active = topicFilter === topic;
                      return (
                        <button
                          key={topic}
                          type="button"
                          onClick={() => setTopicFilter(topic)}
                          className={`min-h-8 px-3 rounded-lg text-[11px] font-semibold shrink-0 border transition-colors ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent-strong)] text-white'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent)]/50'
                          }`}
                        >
                          {topic} ({count})
                        </button>
                      );
                    })}
                  </div>
                )}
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
                const lang = settings.preferredLanguage;
                const loc = getLocalizedNoteMeta(note, lang);
                const displaySecs = lang === 'hi' ? note.sectionsHi : note.sections;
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
                          {style.label} • {getNoteCategoryLabel(note.category, lang)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                          <Languages className="w-3 h-3" />
                          EN + हिं
                        </span>
                      </div>

                      <div className="space-y-1">
                        <h3 className="font-bold text-base leading-snug">{loc.title}</h3>
                        {lang === 'bilingual' && (
                          <p className="text-xs font-semibold text-[var(--accent)] line-clamp-1">
                            {note.titleHi}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {displaySecs.slice(0, 3).map((sec) => (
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
                        {note.sections.length} {lang === 'hi' ? 'इकाइयाँ' : 'units'} • {note.totalPoints}{' '}
                        {lang === 'hi' ? 'बिंदु' : 'points'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onNavigate({ name: 'noteDetail', noteId: note.id })}
                          className="min-h-10 px-3.5 rounded-xl bg-[var(--accent-strong)] text-white font-semibold text-xs inline-flex items-center gap-1"
                        >
                          {lang === 'hi'
                            ? note.category === 'syllabus'
                              ? 'पाठ्यक्रम देखें'
                              : 'नोट्स पढ़ें'
                            : note.category === 'syllabus'
                              ? 'View Syllabus'
                              : 'Read Notes'}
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
            actionLabel={subjectFilter !== 'All' || topicFilter !== 'All Topics' || search ? 'Show All Tests' : 'Create an Exam'}
            onAction={() => {
              if (subjectFilter !== 'All' || topicFilter !== 'All Topics' || search) {
                setSearch('');
                setSubjectFilter('All');
                setTopicFilter('All Topics');
              } else {
                onNavigate({ name: 'create' });
              }
            }}
            secondaryLabel="Restore Preloaded Banks"
            onSecondaryAction={handleRestoreLibrary}
          />
        ) : (
          <div className="space-y-6">
            {groupedByTopic.map((group) => (
              <section key={`${group.subject}-${group.topic}`} className="space-y-3">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <h2 className="font-editorial font-semibold text-base sm:text-lg truncate">
                      {group.topic}
                    </h2>
                    {subjectFilter === 'All' && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)] shrink-0">
                        {group.subject}
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-medium text-[var(--text-secondary)] tabular-nums shrink-0">
                    {group.items.length} {group.items.length === 1 ? 'set' : 'sets'} •{' '}
                    {group.totalQs.toLocaleString()} Qs
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {group.items.map((exam) => {
                    const style = getSubjectStyle(exam.subject);
                    const Icon = style.icon;
                    const chapterLabel = getExamChapterTopic(exam.id, exam.topics);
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
                            <h3 className="font-bold text-sm sm:text-base leading-snug">{exam.title}</h3>
                            <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
                              {chapterLabel}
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
              </section>
            ))}

            {exams.length < PRELOADED_EXAMS.length && (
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
