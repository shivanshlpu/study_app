import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crop,
  Image as ImageIcon,
  KeyRound,
  Plus,
  Save,
  Tag,
  Trash2,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import type { AppRoute } from '../types/navigation';
import type { ParsedDraftQuestion, SourceType } from '../types/domain';
import { PageHeader } from '../components/layout/PageHeader';
import { validateDraftQuestions } from '../engine/parser/textParser';
import { PdfCropModal } from '../components/import/PdfCropModal';
import { AnswerKeyModal } from '../components/import/AnswerKeyModal';
import { detectPaperLanguageTag } from '../utils/bilingual';

interface ImportPreviewScreenProps {
  initialTitle: string;
  sourceType: SourceType;
  sourceFilename?: string | null;
  initialDrafts: ParsedDraftQuestion[];
  editingExamId?: string;
  pdfFileData?: ArrayBuffer | null;
  garbledNotice?: boolean;
  onNavigate: (route: AppRoute) => void;
  onBack: () => void;
}

type FilterMode = 'all' | 'issues' | 'missing_answer' | 'duplicates' | 'untagged';

export const ImportPreviewScreen: React.FC<ImportPreviewScreenProps> = ({
  initialTitle,
  sourceType,
  sourceFilename,
  initialDrafts,
  editingExamId,
  pdfFileData,
  garbledNotice,
  onNavigate,
  onBack,
}) => {
  const { db } = useApp();
  const [title, setTitle] = useState(initialTitle);
  const [drafts, setDrafts] = useState<ParsedDraftQuestion[]>(() =>
    validateDraftQuestions(initialDrafts)
  );
  const [filter, setFilter] = useState<FilterMode>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkTopic, setBulkTopic] = useState('');
  const [bulkSection, setBulkSection] = useState('');
  const [cropTargetId, setCropTargetId] = useState<string | null>(null);
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stats = useMemo(() => {
    let missingAns = 0;
    let malformed = 0;
    let duplicates = 0;
    let untagged = 0;
    let issueCards = 0;
    for (const q of drafts) {
      if (q.issues.length > 0) issueCards += 1;
      if (!q.topic?.trim()) untagged += 1;
      for (const iss of q.issues) {
        if (iss.code === 'missing_answer' || iss.code === 'invalid_answer_letter') missingAns += 1;
        else if (iss.code === 'malformed_options' || iss.code === 'empty_question') malformed += 1;
        else if (iss.code === 'duplicate_question') duplicates += 1;
      }
    }
    return { missingAns, malformed, duplicates, untagged, issueCards };
  }, [drafts]);

  const updateDrafts = (updater: (prev: ParsedDraftQuestion[]) => ParsedDraftQuestion[]) => {
    setDrafts((prev) => validateDraftQuestions(updater(prev)));
  };

  const updateOne = (tempId: string, patch: Partial<ParsedDraftQuestion>) => {
    updateDrafts((prev) => prev.map((q) => (q.tempId === tempId ? { ...q, ...patch } : q)));
  };

  const deleteOne = (tempId: string) => {
    updateDrafts((prev) => prev.filter((q) => q.tempId !== tempId));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(tempId);
      return next;
    });
  };

  const addBlankQuestion = () => {
    const id = `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    updateDrafts((prev) => [
      ...prev,
      {
        tempId: id,
        sourceNumber: prev.length + 1,
        questionText: '',
        options: [
          { id: 'A', label: 'A', text: '' },
          { id: 'B', label: 'B', text: '' },
          { id: 'C', label: 'C', text: '' },
          { id: 'D', label: 'D', text: '' },
        ],
        correctOptionId: null,
        explanation: null,
        topic: null,
        sectionTitle: null,
        issues: [],
      },
    ]);
  };

  const filteredDrafts = drafts.filter((q) => {
    if (filter === 'all') return true;
    if (filter === 'issues') return q.issues.length > 0;
    if (filter === 'missing_answer') {
      return q.issues.some(
        (i) => i.code === 'missing_answer' || i.code === 'invalid_answer_letter'
      );
    }
    if (filter === 'duplicates') {
      return q.issues.some((i) => i.code === 'duplicate_question');
    }
    if (filter === 'untagged') return !q.topic?.trim();
    return true;
  });

  const handleBulkApply = () => {
    const targets =
      selectedIds.size > 0
        ? selectedIds
        : new Set(filteredDrafts.filter((q) => !q.topic?.trim()).map((q) => q.tempId));
    if (targets.size === 0) return;

    updateDrafts((prev) =>
      prev.map((q) => {
        if (!targets.has(q.tempId)) return q;
        return {
          ...q,
          topic: bulkTopic.trim() ? bulkTopic.trim() : q.topic,
          sectionTitle: bulkSection.trim() ? bulkSection.trim() : q.sectionTitle,
        };
      })
    );
    setSelectedIds(new Set());
  };

  const handleSave = async () => {
    if (!db) return;
    if (drafts.length === 0) {
      setError('Add at least one question before saving.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const savedId = await db.exams.saveImportedExam({
        existingExamId: editingExamId,
        title: title.trim() || 'Untitled Exam',
        sourceType,
        sourceFilename,
        languageTag: detectPaperLanguageTag(drafts),
        draftQuestions: drafts,
      });
      onNavigate({ name: 'examDetail', examId: savedId });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save exam to SQLite.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pb-28">
      <PageHeader
        title="Preview & Edit"
        subtitle={`${drafts.length} questions • ${stats.issueCards} flagged`}
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            disabled={saving || drafts.length === 0}
            onClick={() => void handleSave()}
            className="min-h-11 px-4 rounded-xl bg-[var(--accent-strong)] text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save'}
          </button>
        }
      />

      <div className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {error && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 p-3 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="preview-exam-title" className="block text-xs font-semibold mb-1">
            Exam Title
          </label>
          <input
            id="preview-exam-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full min-h-12 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-semibold text-sm"
          />
        </div>

        {/* Summary banner */}
        {stats.issueCards > 0 ? (
          <div className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-3.5 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-sm flex items-center gap-1.5 text-amber-800 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4" />
                Review Flagged Questions Before Testing
              </p>
              <button
                type="button"
                onClick={() => setShowKeyModal(true)}
                className="min-h-9 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs inline-flex items-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {stats.missingAns > 0 ? 'Match Answer Key' : 'Update Key'}
              </button>
            </div>
            <p className="text-[var(--text-secondary)]">
              Missing answers: <strong>{stats.missingAns}</strong> • Malformed options:{' '}
              <strong>{stats.malformed}</strong> • Duplicates: <strong>{stats.duplicates}</strong>
              . You can save questions now and match the Answer Key later anytime!
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-800 dark:text-emerald-200 font-semibold">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              All {drafts.length} questions look complete and ready to save!
            </span>
            <button
              type="button"
              onClick={() => setShowKeyModal(true)}
              className="min-h-9 px-3 rounded-xl border border-emerald-500/40 bg-white/70 dark:bg-slate-900/40 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Update Answer Key
            </button>
          </div>
        )}

        {garbledNotice && (
          <div className="rounded-2xl border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 p-3.5 text-xs text-sky-900 dark:text-sky-200">
            This PDF uses custom font encoding for some Hindi/non-Latin characters. Check any strange symbols below or use <strong>Crop PDF Image</strong> on affected questions.
          </div>
        )}

        {/* Filter pills */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {(
            [
              { id: 'all', label: `All (${drafts.length})` },
              { id: 'issues', label: `Flagged (${stats.issueCards})` },
              { id: 'missing_answer', label: `No Answer (${stats.missingAns})` },
              { id: 'duplicates', label: `Duplicates (${stats.duplicates})` },
              { id: 'untagged', label: `Untagged (${stats.untagged})` },
            ] as Array<{ id: FilterMode; label: string }>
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

        {/* Bulk Topic / Section Tagging Bar */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold inline-flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-[var(--accent)]" />
              Bulk Tag {selectedIds.size > 0 ? `(${selectedIds.size} selected)` : '(applies to untagged)'}
            </span>
            {selectedIds.size > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-[var(--accent)] font-semibold"
              >
                Clear selection
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={bulkTopic}
              onChange={(e) => setBulkTopic(e.target.value)}
              placeholder="Topic (e.g. Genetics)"
              className="flex-1 min-w-[130px] min-h-11 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-xs"
            />
            <input
              type="text"
              value={bulkSection}
              onChange={(e) => setBulkSection(e.target.value)}
              placeholder="Section (optional)"
              className="flex-1 min-w-[130px] min-h-11 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-xs"
            />
            <button
              type="button"
              onClick={handleBulkApply}
              className="min-h-11 px-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] font-semibold text-xs"
            >
              Apply
            </button>
          </div>
        </div>

        {/* Question Cards */}
        <div className="space-y-4">
          {filteredDrafts.map((q) => {
            const globalIndex = drafts.findIndex((d) => d.tempId === q.tempId);
            const isSelected = selectedIds.has(q.tempId);

            return (
              <div
                key={q.tempId}
                className={`rounded-2xl border bg-[var(--bg-surface)] p-4 space-y-3 ${
                  q.issues.some((i) => i.severity === 'error')
                    ? 'border-rose-400 dark:border-rose-700'
                    : q.issues.length > 0
                    ? 'border-amber-400 dark:border-amber-600'
                    : 'border-[var(--border-subtle)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer min-h-10">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() =>
                        setSelectedIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(q.tempId)) next.delete(q.tempId);
                          else next.add(q.tempId);
                          return next;
                        })
                      }
                      className="w-4 h-4 accent-teal-600"
                    />
                    Question #{globalIndex + 1}
                  </label>
                  <div className="flex items-center gap-1">
                    {pdfFileData && (
                      <button
                        type="button"
                        onClick={() => setCropTargetId(q.tempId)}
                        className="min-h-10 px-2.5 rounded-xl bg-[var(--bg-subtle)] text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Crop className="w-3.5 h-3.5 text-[var(--accent)]" />
                        Crop PDF
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteOne(q.tempId)}
                      aria-label={`Delete question ${globalIndex + 1}`}
                      className="min-h-10 min-w-10 flex items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {q.issues.length > 0 && (
                  <div className="space-y-1">
                    {q.issues.map((issue, idx) => (
                      <div
                        key={idx}
                        className={`rounded-xl px-3 py-2 text-xs font-medium flex items-start gap-2 ${
                          issue.severity === 'error'
                            ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                            : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{issue.message}</span>
                      </div>
                    ))}
                  </div>
                )}

                <textarea
                  rows={2}
                  value={q.questionText}
                  onChange={(e) => updateOne(q.tempId, { questionText: e.target.value })}
                  placeholder="Enter question text..."
                  className="w-full p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-sm"
                />

                {q.assetDataUrl && (
                  <div className="rounded-xl border border-[var(--border-subtle)] p-2 space-y-2 bg-[var(--bg-page)]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <ImageIcon className="w-3.5 h-3.5 text-[var(--accent)]" />
                        Attached Cropped Diagram
                      </span>
                      <button
                        type="button"
                        onClick={() => updateOne(q.tempId, { assetDataUrl: null })}
                        className="text-rose-600 font-semibold"
                      >
                        Remove image
                      </button>
                    </div>
                    <img
                      src={q.assetDataUrl}
                      alt="Attached cropped diagram"
                      className="max-h-44 rounded-lg object-contain mx-auto"
                    />
                  </div>
                )}

                {/* Options + Tap radio to mark correct */}
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    Tap letter circle to set the correct answer:
                  </p>
                  {q.options.map((opt, optIdx) => {
                    const isCorrect = q.correctOptionId === opt.id;
                    return (
                      <div key={`${opt.id}_${optIdx}`} className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => updateOne(q.tempId, { correctOptionId: opt.id })}
                          className={`min-h-11 min-w-11 rounded-xl font-bold text-xs flex items-center justify-center border transition-colors ${
                            isCorrect
                              ? 'bg-emerald-600 text-white border-emerald-700'
                              : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)]'
                          }`}
                          aria-label={`Mark ${opt.label} as correct answer`}
                        >
                          {opt.label}
                        </button>
                        <input
                          type="text"
                          value={opt.text}
                          onChange={(e) => {
                            const updatedOpts = q.options.map((o, idx2) =>
                              idx2 === optIdx ? { ...o, text: e.target.value } : o
                            );
                            updateOne(q.tempId, { options: updatedOpts });
                          }}
                          placeholder={`Option ${opt.label}`}
                          className="flex-1 min-h-11 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-sm"
                        />
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={q.topic ?? ''}
                    onChange={(e) => updateOne(q.tempId, { topic: e.target.value || null })}
                    placeholder="Topic (e.g. Biology)"
                    className="min-h-11 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-xs"
                  />
                  <input
                    type="text"
                    value={q.sectionTitle ?? ''}
                    onChange={(e) =>
                      updateOne(q.tempId, { sectionTitle: e.target.value || null })
                    }
                    placeholder="Section (optional)"
                    className="min-h-11 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-xs"
                  />
                </div>

                <input
                  type="text"
                  value={q.explanation ?? ''}
                  onChange={(e) =>
                    updateOne(q.tempId, { explanation: e.target.value || null })
                  }
                  placeholder="Explanation (optional)"
                  className="w-full min-h-11 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-xs"
                />
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={addBlankQuestion}
          className="w-full min-h-12 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm font-semibold inline-flex items-center justify-center gap-2"
        >
          <Plus className="w-4 h-4 text-[var(--accent)]" />
          Add Question Manually
        </button>
      </div>

      {pdfFileData && (
        <PdfCropModal
          open={Boolean(cropTargetId)}
          pdfBuffer={pdfFileData}
          onConfirmCrop={(dataUrl) => {
            if (cropTargetId) {
              updateOne(cropTargetId, { assetDataUrl: dataUrl });
            }
            setCropTargetId(null);
          }}
          onClose={() => setCropTargetId(null)}
        />
      )}

      <AnswerKeyModal
        open={showKeyModal}
        examTitle={title || 'Imported Questions'}
        questions={drafts}
        onApply={(updates) => {
          const updateMap = new Map(updates.map((u) => [u.questionKey, u.correctOptionId]));
          updateDrafts((prev) =>
            prev.map((q) => {
              const nextAns = updateMap.get(q.tempId);
              return nextAns ? { ...q, correctOptionId: nextAns } : q;
            })
          );
        }}
        onClose={() => setShowKeyModal(false)}
      />
    </div>
  );
};
