import React from 'react';
import { ClipboardPaste, FileSpreadsheet, FileText, PenLine } from 'lucide-react';
import type { AppRoute } from '../types/navigation';
import { PageHeader } from '../components/layout/PageHeader';
import { validateDraftQuestions } from '../engine/parser/textParser';
import studySubjectsImg from '../assets/images/study-subjects.jpg';

interface CreateHubScreenProps {
  onNavigate: (route: AppRoute) => void;
}

export const CreateHubScreen: React.FC<CreateHubScreenProps> = ({ onNavigate }) => {
  const startBlank = () => {
    const emptyDraft = validateDraftQuestions([
      {
        tempId: 'blank_1',
        sourceNumber: 1,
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

    onNavigate({
      name: 'importPreview',
      title: 'New Custom Exam',
      sourceType: 'manual',
      drafts: emptyDraft,
    });
  };

  return (
    <div className="pb-24 md:pb-12">
      <PageHeader
        title="Create Exam"
        subtitle="Everything imports offline on your device"
        maxWidthClass="max-w-3xl"
      />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-5 space-y-3.5">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] card-elevated overflow-hidden flex items-center gap-4 p-3.5">
          <div className="w-16 h-16 rounded-xl bg-[#FAF6EC] p-1 border border-[#E6DFD0] dark:border-slate-700 shrink-0">
            <img
              src={studySubjectsImg}
              alt="Microscope, chemistry flask, and textbook"
              className="w-full h-full rounded-lg object-cover"
            />
          </div>
          <div className="min-w-0">
            <p className="font-editorial font-semibold text-base">Add More Study Material</p>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Import custom MCQs from pasted text or PDF papers alongside your preloaded library.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate({ name: 'createPaste' })}
          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left flex items-start gap-4 hover:border-[var(--accent)] transition-colors"
        >
          <div className="w-12 h-12 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <ClipboardPaste className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="font-bold text-base">Paste Questions Text</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Paste MCQs from ChatGPT, notes, or markdown. Supports Q1./1., A)/(a)/A., Answer: lines, and end answer keys.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate({ name: 'createPdf' })}
          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left flex items-start gap-4 hover:border-[var(--accent)] transition-colors"
        >
          <div className="w-12 h-12 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <FileText className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="font-bold text-base">Import from PDF Paper</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Extract text offline, pair with a separate answer key file, auto-group sections, and crop diagrams.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={startBlank}
          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left flex items-start gap-4 hover:border-[var(--accent)] transition-colors"
        >
          <div className="w-12 h-12 rounded-2xl bg-[var(--bg-subtle)] text-[var(--text-primary)] flex items-center justify-center shrink-0">
            <PenLine className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="font-bold text-base">Build Manually</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Add questions, options, topics, and explanations one by one in the editor.
            </p>
          </div>
        </button>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 p-4 flex items-start gap-3 text-xs text-[var(--text-secondary)]">
          <FileSpreadsheet className="w-4 h-4 shrink-0 mt-0.5 text-[var(--accent)]" />
          <p>
            No AI or internet is required to import tests. Every detected question goes into an editable preview first so you can inspect and fix flagged items before saving.
          </p>
        </div>
      </div>
    </div>
  );
};
