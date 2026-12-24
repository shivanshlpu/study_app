import React, { useState } from 'react';
import { AlertCircle, FileKey2, FileText, Upload } from 'lucide-react';
import type { AppRoute } from '../types/navigation';
import { PageHeader } from '../components/layout/PageHeader';
import { extractPdfFromBuffer, type PdfColumnMode } from '../engine/parser/pdfExtractor';
import { parseExamText } from '../engine/parser/textParser';

interface PdfImportScreenProps {
  onNavigate: (route: AppRoute) => void;
  onBack: () => void;
}

export const PdfImportScreen: React.FC<PdfImportScreenProps> = ({ onNavigate, onBack }) => {
  const [title, setTitle] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [keyFile, setKeyFile] = useState<File | null>(null);
  const [columnMode, setColumnMode] = useState<PdfColumnMode>('auto');
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const readFileTextOrPdf = async (file: File): Promise<string> => {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.pdf')) {
      const buf = await file.arrayBuffer();
      const extracted = await extractPdfFromBuffer(buf, 'auto');
      return extracted.fullText;
    }
    return file.text();
  };

  const handleImportPdf = async () => {
    if (!pdfFile) {
      setError('Please select a PDF question paper first.');
      return;
    }
    setError(null);
    setProgress('Opening PDF offline...');

    try {
      const buffer = await pdfFile.arrayBuffer();
      const extracted = await extractPdfFromBuffer(buffer, columnMode, (page, total) => {
        setProgress(`Reading page ${page} of ${total}...`);
      });

      if (extracted.isScannedImageOnly) {
        setProgress(null);
        setError(
          `This PDF ("${pdfFile.name}") appears to be a scanned or image-only PDF with no selectable text. Text extraction cannot read photos of pages (OCR is planned for a future update). Please try a text-based PDF or paste the text instead.`
        );
        return;
      }

      let separateKeyText = '';
      if (keyFile) {
        setProgress('Reading separate answer key file...');
        separateKeyText = await readFileTextOrPdf(keyFile);
      }

      setProgress('Detecting questions, sections, and answer keys...');
      const parsed = parseExamText(extracted.fullText, { separateKeyText });

      if (parsed.questions.length === 0) {
        setProgress(null);
        setError(
          'Text was extracted from this PDF, but no numbered MCQs (like 1. / Q1. with A) B) C) D) options) were recognized automatically. Try switching the Column Layout setting above or pasting the text into Paste Import.'
        );
        return;
      }

      setProgress(null);
      onNavigate({
        name: 'importPreview',
        title: title.trim() || pdfFile.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '),
        sourceType: 'pdf',
        sourceFilename: pdfFile.name,
        drafts: parsed.questions,
        pdfFileData: buffer,
        garbledNotice: extracted.hasGarbledGlyphs,
      });
    } catch (err) {
      setProgress(null);
      setError(
        err instanceof Error
          ? `Could not read PDF: ${err.message}`
          : 'Could not read this PDF file.'
      );
    }
  };

  return (
    <div className="pb-24">
      <PageHeader title="Import PDF Paper" subtitle="Runs 100% offline with bundled pdf.js" onBack={onBack} />

      <div className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {error && (
          <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 p-4 flex items-start gap-3 text-sm text-rose-800 dark:text-rose-200">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <p>{error}</p>
          </div>
        )}

        <div>
          <label htmlFor="pdf-exam-title" className="block text-xs font-semibold mb-1">
            Exam Title (optional)
          </label>
          <input
            id="pdf-exam-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Uses PDF filename if left blank"
            className="w-full min-h-12 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
          />
        </div>

        {/* Question PDF picker */}
        <label className="block rounded-2xl border-2 border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-center cursor-pointer hover:border-[var(--accent)] transition-colors space-y-2">
          <Upload className="w-7 h-7 mx-auto text-[var(--accent)]" />
          <p className="font-bold text-sm">
            {pdfFile ? pdfFile.name : 'Choose Question Paper PDF'}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            {pdfFile
              ? `${Math.round(pdfFile.size / 1024)} KB • Tap to replace`
              : 'Supports single & two-column text PDFs'}
          </p>
          <input
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setPdfFile(f);
              setError(null);
            }}
          />
        </label>

        {/* Separate Answer Key file picker */}
        <label className="block rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 cursor-pointer hover:border-[var(--accent)] transition-colors">
          <div className="flex items-center gap-3">
            <FileKey2 className="w-5 h-5 text-[var(--accent)] shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-sm truncate">
                {keyFile ? `Key: ${keyFile.name}` : 'Optional: Attach Separate Answer Key File'}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                PDF, TXT, or Markdown file containing answers (e.g. 1-B, 2-D)
              </p>
            </div>
            {keyFile && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  setKeyFile(null);
                }}
                className="text-xs font-semibold text-rose-600 px-2 py-1"
              >
                Remove
              </button>
            )}
          </div>
          <input
            type="file"
            accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
            className="hidden"
            onChange={(e) => setKeyFile(e.target.files?.[0] ?? null)}
          />
        </label>

        {/* Column layout preference */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Page Layout Detection
          </p>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'auto', label: 'Auto' },
                { id: 'single', label: 'Single Column' },
                { id: 'two-column', label: 'Two Columns' },
              ] as Array<{ id: PdfColumnMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setColumnMode(opt.id)}
                className={`min-h-11 px-2 rounded-xl border text-xs font-semibold ${
                  columnMode === opt.id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-page)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={!pdfFile || Boolean(progress)}
          onClick={() => void handleImportPdf()}
          className="w-full min-h-14 rounded-2xl bg-[var(--accent-strong)] text-white font-bold text-base flex items-center justify-center gap-2 disabled:opacity-40"
        >
          <FileText className="w-5 h-5" />
          {progress ?? 'Extract & Open Preview Editor'}
        </button>
      </div>
    </div>
  );
};
