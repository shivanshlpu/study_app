import React from 'react';
import { Languages } from 'lucide-react';
import type { ExamLanguage } from '../../types/domain';

interface LanguageSelectorProps {
  value: ExamLanguage;
  onChange: (lang: ExamLanguage) => void;
  compact?: boolean;
}

const LANGUAGE_OPTIONS: Array<{ id: ExamLanguage; label: string; shortLabel: string }> = [
  { id: 'bilingual', label: 'EN + हिं', shortLabel: 'Both' },
  { id: 'en', label: 'English', shortLabel: 'EN' },
  { id: 'hi', label: 'हिन्दी', shortLabel: 'हिं' },
];

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  value,
  onChange,
  compact = false,
}) => {
  if (compact) {
    return (
      <div
        className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5"
        role="group"
        aria-label="Exam display language"
      >
        {LANGUAGE_OPTIONS.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              className={`min-h-8 px-2.5 rounded-lg text-[11px] font-semibold transition-colors ${
                active
                  ? 'bg-[var(--accent-strong)] text-white shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {opt.shortLabel}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2">
        {LANGUAGE_OPTIONS.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              className={`min-h-12 px-2 rounded-xl border text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
              }`}
            >
              <Languages className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
