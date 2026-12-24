import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  KeyRound,
  Layers,
  Play,
  SlidersHorizontal,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import type { AppRoute } from '../types/navigation';
import type { ExamWithDetails, ParsedDraftQuestion } from '../types/domain';
import { PageHeader } from '../components/layout/PageHeader';
import { selectQuestionsByTopics } from '../engine/testGenerator';
import { validateDraftQuestions } from '../engine/parser/textParser';
import { AnswerKeyModal } from '../components/import/AnswerKeyModal';

interface ExamDetailScreenProps {
  examId: string;
  onNavigate: (route: AppRoute) => void;
  onBack: () => void;
}

export const ExamDetailScreen: React.FC<ExamDetailScreenProps> = ({
  examId,
  onNavigate,
  onBack,
}) => {
  const { db } = useApp();
  const [data, setData] = useState<ExamWithDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [topicCount, setTopicCount] = useState<number>(10);
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [keyAppliedNotice, setKeyAppliedNotice] = useState<string | null>(null);

  const loadExam = useCallback(async () => {
    if (!db) return;
    setLoading(true);
    try {
      const res = await db.exams.getExamWithDetails(examId);
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [db, examId]);

  useEffect(() => {
    void loadExam();
  }, [loadExam]);

  const sectionTitleMap = useMemo(
    () => new Map((data?.sections ?? []).map((s) => [s.id, s.title])),
    [data]
  );

  const topicCounts = useMemo(() => {
    const counts = new Map<string, number>();
    if (!data) return counts;
    for (const q of data.questions) {
      if (!q.correctOptionId || q.options.length < 2) continue;
      const t =
        q.topic?.trim() ||
        (q.sectionId ? sectionTitleMap.get(q.sectionId)?.trim() : '') ||
        'General';
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    return counts;
  }, [data, sectionTitleMap]);

  if (loading) {
    return (
      <div className="pb-24">
        <PageHeader title="Exam Details" onBack={onBack} />
        <div className="max-w-2xl mx-auto p-4 text-sm text-[var(--text-secondary)]">
          Loading exam...
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="pb-24">
        <PageHeader title="Exam Not Found" onBack={onBack} />
        <div className="max-w-2xl mx-auto p-4 text-sm text-[var(--text-secondary)]">
          This exam may have been deleted.
        </div>
      </div>
    );
  }

  const readyQuestions = data.questions.filter(
    (q) => q.correctOptionId && q.options.length >= 2
  );
  const incompleteCount = data.questions.length - readyQuestions.length;

  const toggleTopic = (topic: string) => {
    setSelectedTopics((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic]
    );
  };

  const availableForTopics = Array.from(topicCounts.entries())
    .filter(([t]) => selectedTopics.length === 0 || selectedTopics.includes(t))
    .reduce((sum, [, c]) => sum + c, 0);

  const handleOpenEditor = async () => {
    if (!db) return;
    const assetIds = data.questions
      .map((q) => q.assetId)
      .filter((id): id is string => Boolean(id));
    const assetUrls = await db.media.getManyAsDataUrls(assetIds);

    const drafts: ParsedDraftQuestion[] = validateDraftQuestions(
      data.questions.map((q, idx) => ({
        tempId: q.id,
        sourceNumber: idx + 1,
        questionText: q.questionText,
        options: q.options,
        correctOptionId: q.correctOptionId,
        explanation: q.explanation,
        topic: q.topic,
        sectionTitle: q.sectionId ? (sectionTitleMap.get(q.sectionId) ?? null) : null,
        assetDataUrl: q.assetId ? (assetUrls.get(q.assetId) ?? null) : null,
        issues: [],
      }))
    );

    onNavigate({
      name: 'importPreview',
      title: data.exam.title,
      sourceType: data.exam.sourceType,
      sourceFilename: data.exam.sourceFilename,
      drafts,
      editingExamId: data.exam.id,
    });
  };

  const handleStartTopicSubset = () => {
    const subset = selectQuestionsByTopics(
      readyQuestions,
      selectedTopics,
      topicCount,
      sectionTitleMap
    );
    if (subset.length === 0) return;

    const label =
      selectedTopics.length > 0
        ? `${data.exam.title} (${selectedTopics.slice(0, 2).join(', ')})`
        : `${data.exam.title} (${subset.length} Q Subset)`;

    onNavigate({
      name: 'examSetup',
      examId: data.exam.id,
      examTitle: label,
      questions: subset,
      sections: data.sections,
      defaultCorrect: data.exam.defaultMarkingCorrect,
      defaultWrong: data.exam.defaultMarkingWrong,
      defaultTimeLimitSec: data.exam.defaultTimeLimitSec,
    });
  };

  return (
    <div className="pb-24 md:pb-12">
      <PageHeader
        title={data.exam.title}
        subtitle={`${data.questions.length} questions • ${topicCounts.size} topics`}
        maxWidthClass="max-w-3xl"
        onBack={onBack}
        rightSlot={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowKeyModal(true)}
              className="min-h-11 px-3 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)] text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <KeyRound className="w-4 h-4" />
              Match Key
            </button>
            <button
              type="button"
              onClick={() => void handleOpenEditor()}
              className="min-h-11 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <Edit3 className="w-4 h-4" />
              Edit
            </button>
          </div>
        }
      />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-5 space-y-4">
        {keyAppliedNotice && (
          <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-3.5 flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{keyAppliedNotice}</span>
          </div>
        )}

        {incompleteCount > 0 && (
          <div className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-2.5 text-sm flex-1">
              <p className="font-semibold">
                {incompleteCount} {incompleteCount === 1 ? 'question needs' : 'questions need'} an answer ({readyQuestions.length} ready).
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowKeyModal(true)}
                  className="min-h-10 px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs inline-flex items-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Add / Match Answer Key
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenEditor()}
                  className="min-h-10 px-3.5 rounded-xl border border-amber-400/70 bg-white/70 dark:bg-slate-900/50 font-semibold text-xs inline-flex items-center gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Questions
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Primary launch card */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-base">Full Test</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {readyQuestions.length} ready questions
                {data.sections.length > 0
                  ? ` across ${data.sections.length} ${data.sections.length === 1 ? 'section' : 'sections'}`
                  : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={readyQuestions.length === 0}
            onClick={() =>
              onNavigate({
                name: 'examSetup',
                examId: data.exam.id,
                examTitle: data.exam.title,
                questions: readyQuestions,
                sections: data.sections,
                defaultCorrect: data.exam.defaultMarkingCorrect,
                defaultWrong: data.exam.defaultMarkingWrong,
                defaultTimeLimitSec: data.exam.defaultTimeLimitSec,
              })
            }
            className="w-full min-h-12 rounded-xl bg-[var(--accent-strong)] text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-40"
          >
            <Play className="w-4 h-4" />
            Configure & Start Full Test
          </button>
        </div>

        {/* Topic & Question Count Generator */}
        {topicCounts.size > 0 && (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[var(--accent)]" />
              <h2 className="font-bold text-base">Custom Topic Test</h2>
            </div>

            <div className="flex flex-wrap gap-2">
              {Array.from(topicCounts.entries()).map(([topic, count]) => {
                const active = selectedTopics.includes(topic);
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => toggleTopic(topic)}
                    className={`min-h-11 px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                    }`}
                  >
                    {topic} ({count})
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="text-sm font-medium" htmlFor="topic-count-input">
                Question count (max {availableForTopics})
              </label>
              <input
                id="topic-count-input"
                type="number"
                min={1}
                max={Math.max(1, availableForTopics)}
                value={Math.min(topicCount, Math.max(1, availableForTopics))}
                onChange={(e) => setTopicCount(Math.max(1, Number.parseInt(e.target.value, 10) || 1))}
                className="w-24 min-h-12 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-center font-bold text-sm"
              />
            </div>

            <button
              type="button"
              disabled={availableForTopics === 0}
              onClick={handleStartTopicSubset}
              className="w-full min-h-12 rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-40"
            >
              <Layers className="w-4 h-4" />
              Practice {Math.min(topicCount, availableForTopics)} Selected Questions
            </button>
          </div>
        )}
      </div>
      <AnswerKeyModal
        open={showKeyModal}
        examTitle={data.exam.title}
        questions={data.questions}
        onApply={async (updates) => {
          if (!db) return;
          await db.exams.applyCorrectAnswers(
            data.exam.id,
            updates.map((u) => ({
              questionId: u.questionKey,
              correctOptionId: u.correctOptionId,
            }))
          );
          await loadExam();
          setKeyAppliedNotice(
            `Applied ${updates.length} ${updates.length === 1 ? 'answer' : 'answers'} successfully.`
          );
        }}
        onClose={() => setShowKeyModal(false)}
      />
    </div>
  );
};
