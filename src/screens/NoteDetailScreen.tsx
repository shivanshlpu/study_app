import React, { useMemo, useState } from 'react';
import { BookOpen, Calculator, ChevronRight, Languages, Play, Search } from 'lucide-react';
import { getNoteCategoryLabel, STUDY_NOTES } from '../data/studyNotes';
import type { AppRoute } from '../types/navigation';
import { PageHeader } from '../components/layout/PageHeader';
import { getSubjectStyle } from '../utils/subjectTheme';

interface NoteDetailScreenProps {
  noteId: string;
  onNavigate: (route: AppRoute) => void;
  onBack: () => void;
}

function pointHasFormula(text: string): boolean {
  return text.includes('\n= ') || /`[^`]*[=∝→/×√ΔλμσΦεΩ][^`]*`/.test(text);
}

function countFormulasInNote(sections: { points: { text: string }[] }[]): number {
  let count = 0;
  for (const sec of sections) {
    for (const pt of sec.points) {
      const eqLines = pt.text.split('\n').filter((l) => l.startsWith('= ')).length;
      if (eqLines > 0) {
        count += eqLines;
      } else if (pointHasFormula(pt.text)) {
        count += 1;
      }
    }
  }
  return count;
}

function renderInnerInline(text: string): React.ReactNode {
  const parts = text.split(/(`[^`]+`|\*[^*\n]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] font-mono text-[0.88em] font-semibold text-[var(--accent)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {renderCodeSpansOnly(part.slice(1, -1))}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderCodeSpansOnly(text: string): React.ReactNode {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] font-mono text-[0.88em] font-semibold text-[var(--accent)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\*\*((?:(?!\*\*).)+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1');
}

function renderInlineMarkdown(text: string): React.ReactNode {
  // Format **bold** (allowing nested *italic* / `code`), `code`, and *italic* cleanly
  const parts = text.split(/(\*\*(?:(?!\*\*).)+\*\*|`[^`]+`|\*[^*\n]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-bold text-[var(--text-primary)]">
          {renderInnerInline(part.slice(2, -2))}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] font-mono text-[0.88em] font-semibold text-[var(--accent)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {renderCodeSpansOnly(part.slice(1, -1))}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

type NoteBlock =
  | { type: 'lead'; content: string }
  | { type: 'formulas'; rows: { label: string; equation: string }[] }
  | { type: 'bullets'; items: string[] };

function parseNoteBlocks(text: string): NoteBlock[] {
  const lines = text.split('\n');
  const blocks: NoteBlock[] = [];

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) return;

    if (index === 0 && !line.startsWith('= ') && !line.startsWith('- ')) {
      blocks.push({ type: 'lead', content: line });
      return;
    }

    if (line.startsWith('= ')) {
      const body = line.slice(2).trim();
      const sepIdx = body.indexOf('::');
      const row =
        sepIdx >= 0
          ? { label: body.slice(0, sepIdx).trim(), equation: body.slice(sepIdx + 2).trim() }
          : { label: '', equation: body };

      const last = blocks[blocks.length - 1];
      if (last && last.type === 'formulas') {
        last.rows.push(row);
      } else {
        blocks.push({ type: 'formulas', rows: [row] });
      }
      return;
    }

    const bulletText = line.startsWith('- ') ? line.slice(2).trim() : line;
    const last = blocks[blocks.length - 1];
    if (last && last.type === 'bullets') {
      last.items.push(bulletText);
    } else {
      blocks.push({ type: 'bullets', items: [bulletText] });
    }
  });

  return blocks;
}

function renderFormattedNoteText(text: string, formulasOnly = false): React.ReactNode {
  const lines = text.split('\n');
  if (lines.length === 1 && !lines[0].startsWith('= ')) {
    return renderInlineMarkdown(text);
  }

  const blocks = parseNoteBlocks(text);
  const hasExplicitFormulas = blocks.some((b) => b.type === 'formulas');
  const visibleBlocks =
    formulasOnly && hasExplicitFormulas ? blocks.filter((b) => b.type !== 'bullets') : blocks;

  return (
    <div className="space-y-2.5">
      {visibleBlocks.map((block, bIdx) => {
        if (block.type === 'lead') {
          return (
            <div key={bIdx} className="leading-relaxed text-[var(--text-primary)]">
              {renderInlineMarkdown(block.content)}
            </div>
          );
        }

        if (block.type === 'formulas') {
          return (
            <div
              key={bIdx}
              className="rounded-2xl border border-[var(--accent)]/35 border-l-4 border-l-[var(--accent)] bg-[#F2F7F6] dark:bg-[#0D192B] overflow-hidden divide-y divide-[var(--border-subtle)]"
            >
              {block.rows.map((row, rIdx) => (
                <div
                  key={rIdx}
                  className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-4"
                >
                  {row.label && (
                    <span className="text-xs sm:text-[13px] font-semibold text-[var(--text-primary)] sm:min-w-[38%]">
                      {renderInlineMarkdown(row.label)}
                    </span>
                  )}
                  <code className="font-mono text-[13px] sm:text-sm font-bold text-[var(--accent)] tracking-tight break-words sm:text-right">
                    {row.equation}
                  </code>
                </div>
              ))}
            </div>
          );
        }

        return (
          <ul key={bIdx} className="space-y-1.5 pl-1">
            {block.items.map((item, i) => (
              <li
                key={i}
                className="flex items-start gap-2 text-[0.94em] text-[var(--text-secondary)] leading-relaxed"
              >
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0 mt-2"
                />
                <span className="flex-1">{renderInlineMarkdown(item)}</span>
              </li>
            ))}
          </ul>
        );
      })}
    </div>
  );
}

export const NoteDetailScreen: React.FC<NoteDetailScreenProps> = ({
  noteId,
  onNavigate,
  onBack,
}) => {
  const note = useMemo(() => STUDY_NOTES.find((n) => n.id === noteId) ?? null, [noteId]);
  const [search, setSearch] = useState('');
  const [activeSectionId, setActiveSectionId] = useState<string>('all');
  const [formulasOnly, setFormulasOnly] = useState(false);

  if (!note) {
    return (
      <div className="pb-24 md:pb-12">
        <PageHeader title="Study Note Not Found" maxWidthClass="max-w-3xl" onBack={onBack} />
        <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 text-sm text-[var(--text-secondary)]">
          This study note could not be loaded.
        </div>
      </div>
    );
  }

  const style = getSubjectStyle(note.subject);
  const query = search.trim().toLowerCase();
  const formulaCount = countFormulasInNote(note.sections);

  const visibleSections = note.sections
    .filter((sec) => activeSectionId === 'all' || sec.id === activeSectionId)
    .map((sec) => ({
      ...sec,
      points: sec.points.filter((pt) => {
        if (formulasOnly && !pointHasFormula(pt.text)) return false;
        if (query && !pt.text.toLowerCase().includes(query)) return false;
        return true;
      }),
    }))
    .filter((sec) => sec.points.length > 0);

  return (
    <div className="pb-26 md:pb-14">
      <PageHeader
        title={note.title}
        subtitle={`${note.totalPoints} high-yield points • ${note.sourceLabel}`}
        maxWidthClass="max-w-3xl"
        onBack={onBack}
      />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {/* Note Info & Practice Shortcut Card */}
        <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] card-elevated p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`text-[11px] font-bold uppercase tracking-wide px-2.5 py-0.5 rounded-full border ${style.badgeClass}`}
            >
              {style.label}
            </span>
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-primary)]">
              {getNoteCategoryLabel(note.category)}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
              <Languages className="w-3 h-3" />
              {note.medium}
            </span>
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] tabular-nums">
              {note.sections.length} Units • {note.totalPoints} Points
            </span>
          </div>

          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            {note.subtitle}
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            {note.relatedExamId && note.relatedExamLabel && (
              <button
                type="button"
                onClick={() => onNavigate({ name: 'examDetail', examId: note.relatedExamId! })}
                className="w-full sm:w-auto min-h-11 px-4 rounded-xl bg-[var(--accent-strong)] text-white font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-xs"
              >
                <Play className="w-4 h-4" />
                {note.relatedExamLabel}
                <ChevronRight className="w-4 h-4" />
              </button>
            )}

            {(note.category === 'formulas' || formulaCount >= 5) && (
              <button
                type="button"
                onClick={() => setFormulasOnly((prev) => !prev)}
                aria-pressed={formulasOnly}
                className={`w-full sm:w-auto min-h-11 px-4 rounded-xl border font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors ${
                  formulasOnly
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)]'
                }`}
              >
                <Calculator className="w-4 h-4" />
                {formulasOnly ? `Showing Formulas Only (${formulaCount})` : `Formulas & Laws Filter (${formulaCount})`}
              </button>
            )}
          </div>
        </section>

        {/* Search & Unit Filter Pills */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search formulas, laws, units, reactions, or keywords..."
              className="w-full min-h-12 pl-10 pr-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
          </div>

          {note.sections.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setActiveSectionId('all')}
                className={`min-h-9 px-3 rounded-full text-xs font-semibold border transition-colors ${
                  activeSectionId === 'all'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                All Units ({note.totalPoints})
              </button>
              {note.sections.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSectionId(sec.id)}
                  className={`min-h-9 px-3 rounded-full text-xs font-semibold border transition-colors ${
                    activeSectionId === sec.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  {stripInlineMarkdown(sec.title.split('(')[0].trim())}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Revision Sections */}
        {visibleSections.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center space-y-2">
            <BookOpen className="w-6 h-6 text-[var(--accent)] mx-auto" />
            <p className="font-semibold text-sm">No matching notes found</p>
            <p className="text-xs text-[var(--text-secondary)]">
              Try clearing your search or disabling filters to view all units.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {visibleSections.map((sec) => (
              <section
                key={sec.id}
                className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] card-elevated overflow-hidden"
              >
                <div className="px-4 sm:px-6 py-3.5 bg-[var(--bg-subtle)]/70 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
                  <h2 className="font-editorial text-base sm:text-lg font-semibold leading-snug">
                    {renderInlineMarkdown(sec.title)}
                  </h2>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)] tabular-nums shrink-0">
                    {sec.points.length}
                  </span>
                </div>

                <div className="divide-y divide-[var(--border-subtle)]">
                  {sec.points.map((pt) => (
                    <div key={`${sec.id}_${pt.number}`} className="px-4 sm:px-6 py-3.5 flex items-start gap-3">
                      <span className="w-7 h-7 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-bold tabular-nums flex items-center justify-center shrink-0 mt-0.5">
                        {pt.number}
                      </span>
                      <div className="question-prose flex-1 leading-relaxed text-[var(--text-primary)]">
                        {renderFormattedNoteText(pt.text, formulasOnly)}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
