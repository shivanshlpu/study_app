import React, { useState } from 'react';
import { Check, Copy, Eye } from 'lucide-react';
import type { AppRoute } from '../types/navigation';
import { PageHeader } from '../components/layout/PageHeader';
import { CHATGPT_FORMAT_INSTRUCTIONS } from '../engine/parser/formatInstructions';
import { parseExamText } from '../engine/parser/textParser';

interface PasteImportScreenProps {
  initialText?: string;
  initialKeyText?: string;
  initialTitle?: string;
  editingExamId?: string;
  onNavigate: (route: AppRoute) => void;
  onBack: () => void;
}

export const PasteImportScreen: React.FC<PasteImportScreenProps> = ({
  initialText = '',
  initialKeyText = '',
  initialTitle = '',
  editingExamId,
  onNavigate,
  onBack,
}) => {
  const [title, setTitle] = useState(initialTitle);
  const [defaultTopic, setDefaultTopic] = useState('');
  const [rawText, setRawText] = useState(initialText);
  const [separateKey, setSeparateKey] = useState(initialKeyText);
  const [showSeparateKey, setShowSeparateKey] = useState(Boolean(initialKeyText));
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(CHATGPT_FORMAT_INSTRUCTIONS);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      // Fallback for restricted webviews
      const ta = document.createElement('textarea');
      ta.value = CHATGPT_FORMAT_INSTRUCTIONS;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    }
  };

  const handleParseAndPreview = () => {
    setError(null);
    if (!rawText.trim()) {
      setError('Paste at least one question before opening the preview.');
      return;
    }

    const parsed = parseExamText(rawText, {
      separateKeyText: separateKey,
      defaultTopic: defaultTopic.trim() || null,
    });

    if (parsed.questions.length === 0) {
      setError(
        'No numbered questions were found. Make sure questions start like "1." or "Q1." and options start like "A)", "(a)", or "A.".'
      );
      return;
    }

    onNavigate({
      name: 'importPreview',
      title: title.trim() || 'Pasted Practice Test',
      sourceType: 'paste',
      drafts: parsed.questions,
      editingExamId,
    });
  };

  return (
    <div className="pb-24">
      <PageHeader
        title="Paste Questions"
        subtitle="Deterministic offline parser"
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            onClick={() => void handleCopyPrompt()}
            className="min-h-11 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-600" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-[var(--accent)]" />
                Copy format instructions
              </>
            )}
          </button>
        }
      />

      <div className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {error && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 p-3.5 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="paste-title" className="block text-xs font-semibold mb-1">
              Exam Title
            </label>
            <input
              id="paste-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. NEET Physics Kinematics"
              className="w-full min-h-12 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
            />
          </div>
          <div>
            <label htmlFor="paste-topic" className="block text-xs font-semibold mb-1">
              Default Topic (optional)
            </label>
            <input
              id="paste-topic"
              type="text"
              value={defaultTopic}
              onChange={(e) => setDefaultTopic(e.target.value)}
              placeholder="e.g. Mechanics"
              className="w-full min-h-12 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="paste-body" className="text-xs font-semibold">
              Paste Questions (supports 1., Q1., Q1), A), (a), A., Answer:, 1-B, Topic:, Explanation:)
            </label>
            {rawText.trim() && (
              <button
                type="button"
                onClick={() => setRawText('')}
                className="text-xs font-semibold text-rose-600 min-h-8 px-2"
              >
                Clear
              </button>
            )}
          </div>
          <textarea
            id="paste-body"
            rows={11}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={`Q1. What is the SI unit of force?\nA) Joule\nB) Newton\nC) Watt\nD) Pascal\nAnswer: B\nTopic: Physics`}
            className="w-full p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
        </div>

        <div>
          <button
            type="button"
            onClick={() => setShowSeparateKey((v) => !v)}
            className="text-xs font-semibold text-[var(--accent)] min-h-10 px-1"
          >
            {showSeparateKey
              ? '− Hide separate Answer Key box'
              : '+ Paste a separate Answer Key (e.g. 1-B, 2-D)'}
          </button>

          {showSeparateKey && (
            <textarea
              rows={4}
              value={separateKey}
              onChange={(e) => setSeparateKey(e.target.value)}
              placeholder="1-B, 2-D, 3-A, 4-C..."
              className="mt-2 w-full p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm font-mono"
            />
          )}
        </div>

        <button
          type="button"
          onClick={handleParseAndPreview}
          className="w-full min-h-14 rounded-2xl bg-[var(--accent-strong)] text-white font-bold text-base flex items-center justify-center gap-2"
        >
          <Eye className="w-5 h-5" />
          Parse & Preview Questions
        </button>
      </div>
    </div>
  );
};
