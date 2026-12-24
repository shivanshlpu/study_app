import React from 'react';
import { ClipboardPaste, FileText, PenLine } from 'lucide-react';
import type { AppRoute } from '../types/navigation';
import { PageHeader } from '../components/layout/PageHeader';
import { validateDraftQuestions } from '../engine/parser/textParser';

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
      <PageHeader title="Create Exam" maxWidthClass="max-w-3xl" />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-5 space-y-3">
        <button
          type="button"
          onClick={() => onNavigate({ name: 'createPaste' })}
          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] card-elevated p-4 text-left flex items-center gap-4 hover:border-[var(--accent)] transition-colors"
        >
          <div className="w-11 h-11 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <ClipboardPaste className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-bold text-base">Paste Questions Text</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Paste MCQs with or without answer keys
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate({ name: 'createPdf' })}
          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] card-elevated p-4 text-left flex items-center gap-4 hover:border-[var(--accent)] transition-colors"
        >
          <div className="w-11 h-11 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-bold text-base">Import from PDF</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Question PDF + optional separate Answer Key file
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={startBlank}
          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] card-elevated p-4 text-left flex items-center gap-4 hover:border-[var(--accent)] transition-colors"
        >
          <div className="w-11 h-11 rounded-2xl bg-[var(--bg-subtle)] text-[var(--text-primary)] flex items-center justify-center shrink-0">
            <PenLine className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-bold text-base">Build Manually</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Create questions one by one
            </p>
          </div>
        </button>
      </div>
    </div>
  );
};
