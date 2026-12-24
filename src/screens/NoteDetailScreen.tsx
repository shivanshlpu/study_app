import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Calculator, ChevronRight, Languages, Play, Search } from 'lucide-react';
import {
  getLocalizedNoteMeta,
  getNoteCategoryLabel,
  STUDY_NOTES,
  type StudyNotePoint,
  type StudyNoteSection,
} from '../data/studyNotes';
import { useApp } from '../state/AppContext';
import type { ExamLanguage } from '../types/domain';
import type { AppRoute } from '../types/navigation';
import { PageHeader } from '../components/layout/PageHeader';
import { LanguageSelector } from '../components/common/LanguageSelector';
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

type FormulaRow = { label: string; equation: string };
type NoteBlock =
  | { type: 'lead'; content: string }
  | { type: 'formulas'; rows: FormulaRow[] }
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

function renderSingleLanguagePoint(text: string, formulasOnly: boolean): React.ReactNode {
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

function renderBilingualPoint(
  enText: string,
  hiText: string,
  formulasOnly: boolean
): React.ReactNode {
  const enBlocks = parseNoteBlocks(enText);
  const hiBlocks = parseNoteBlocks(hiText);

  if (
    enBlocks.length === 1 &&
    hiBlocks.length === 1 &&
    enBlocks[0].type === 'lead' &&
    hiBlocks[0].type === 'lead'
  ) {
    return (
      <div className="space-y-1.5">
        <div className="leading-relaxed text-[var(--text-primary)]">
          {renderInlineMarkdown(enBlocks[0].content)}
        </div>
        <div className="text-[0.93em] leading-relaxed text-[var(--text-secondary)]">
          {renderInlineMarkdown(hiBlocks[0].content)}
        </div>
      </div>
    );
  }

  const hasExplicitFormulas = enBlocks.some((b) => b.type === 'formulas');
  const visibleIndices = enBlocks
    .map((b, i) => ({ b, i }))
    .filter(({ b }) => !(formulasOnly && hasExplicitFormulas && b.type === 'bullets'));

  return (
    <div className="space-y-2.5">
      {visibleIndices.map(({ b: enBlock, i: bIdx }) => {
        const hiBlock = hiBlocks[bIdx];

        if (enBlock.type === 'lead') {
          return (
            <div key={bIdx} className="space-y-1">
              <div className="leading-relaxed text-[var(--text-primary)]">
                {renderInlineMarkdown(enBlock.content)}
              </div>
              {hiBlock?.type === 'lead' && hiBlock.content !== enBlock.content && (
                <div className="text-[0.93em] leading-relaxed text-[var(--text-secondary)]">
                  {renderInlineMarkdown(hiBlock.content)}
                </div>
              )}
            </div>
          );
        }

        if (enBlock.type === 'formulas') {
          const hiRows = hiBlock?.type === 'formulas' ? hiBlock.rows : [];
          return (
            <div
              key={bIdx}
              className="rounded-2xl border border-[var(--accent)]/35 border-l-4 border-l-[var(--accent)] bg-[#F2F7F6] dark:bg-[#0D192B] overflow-hidden divide-y divide-[var(--border-subtle)]"
            >
              {enBlock.rows.map((rowEn, rIdx) => {
                const rowHi = hiRows[rIdx];
                const showHiLabel =
                  rowHi && rowHi.label && rowHi.label !== rowEn.label;
                const showHiEqNote =
                  rowHi &&
                  rowHi.equation !== rowEn.equation &&
                  /[\u0900-\u097F]/.test(rowHi.equation);
                return (
                  <div
                    key={rIdx}
                    className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-4"
                  >
                    {(rowEn.label || showHiLabel) && (
                      <div className="sm:min-w-[38%] space-y-0.5">
                        {rowEn.label && (
                          <div className="text-xs sm:text-[13px] font-semibold text-[var(--text-primary)]">
                            {renderInlineMarkdown(rowEn.label)}
                          </div>
                        )}
                        {showHiLabel && (
                          <div className="text-xs text-[var(--text-secondary)]">
                            {renderInlineMarkdown(rowHi.label)}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="sm:text-right space-y-0.5">
                      <code className="font-mono text-[13px] sm:text-sm font-bold text-[var(--accent)] tracking-tight break-words block">
                        {rowEn.equation}
                      </code>
                      {showHiEqNote && (
                        <code className="font-mono text-[11.5px] font-medium text-[var(--text-secondary)] break-words block">
                          {rowHi.equation}
                        </code>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        }

        const hiItems = hiBlock?.type === 'bullets' ? hiBlock.items : [];
        return (
          <ul key={bIdx} className="space-y-2 pl-1">
            {enBlock.items.map((itemEn, i) => {
              const itemHi = hiItems[i];
              return (
                <li
                  key={i}
                  className="flex items-start gap-2 text-[0.94em] leading-relaxed"
                >
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0 mt-2"
                  />
                  <div className="flex-1 space-y-0.5">
                    <div className="text-[var(--text-primary)]">{renderInlineMarkdown(itemEn)}</div>
                    {itemHi && itemHi !== itemEn && (
                      <div className="text-[0.94em] text-[var(--text-secondary)]">
                        {renderInlineMarkdown(itemHi)}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        );
      })}
    </div>
  );
}

interface PairedNotePoint {
  number: number;
  en: StudyNotePoint;
  hi: StudyNotePoint;
}

interface PairedNoteSection {
  id: string;
  enTitle: string;
  hiTitle: string;
  points: PairedNotePoint[];
}

function buildPairedSections(
  sectionsEn: StudyNoteSection[],
  sectionsHi: StudyNoteSection[]
): PairedNoteSection[] {
  return sectionsEn.map((secEn, sIdx) => {
    const secHi = sectionsHi[sIdx] ?? secEn;
    return {
      id: secEn.id,
      enTitle: secEn.title,
      hiTitle: secHi.title,
      points: secEn.points.map((ptEn, pIdx) => ({
        number: ptEn.number,
        en: ptEn,
        hi: secHi.points[pIdx] ?? ptEn,
      })),
    };
  });
}

export const NoteDetailScreen: React.FC<NoteDetailScreenProps> = ({
  noteId,
  onNavigate,
  onBack,
}) => {
  const { settings, updateSettings } = useApp();
  const note = useMemo(() => STUDY_NOTES.find((n) => n.id === noteId) ?? null, [noteId]);
  const [search, setSearch] = useState('');
  const [activeSectionId, setActiveSectionId] = useState<string>('all');
  const [formulasOnly, setFormulasOnly] = useState(false);
  const [activeLang, setActiveLang] = useState<ExamLanguage>(settings.preferredLanguage);

  useEffect(() => {
    setActiveLang(settings.preferredLanguage);
  }, [settings.preferredLanguage]);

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

  const handleLanguageChange = (nextLang: ExamLanguage) => {
    setActiveLang(nextLang);
    void updateSettings({ preferredLanguage: nextLang });
  };

  const style = getSubjectStyle(note.subject);
  const loc = getLocalizedNoteMeta(note, activeLang);
  const query = search.trim().toLowerCase();
  const formulaCount = countFormulasInNote(note.sections);

  const pairedSections = useMemo(
    () => buildPairedSections(note.sections, note.sectionsHi),
    [note.sections, note.sectionsHi]
  );

  const visibleSections = pairedSections
    .filter((sec) => activeSectionId === 'all' || sec.id === activeSectionId)
    .map((sec) => ({
      ...sec,
      points: sec.points.filter((pt) => {
        if (formulasOnly && !pointHasFormula(pt.en.text)) return false;
        if (
          query &&
          !pt.en.text.toLowerCase().includes(query) &&
          !pt.hi.text.toLowerCase().includes(query)
        ) {
          return false;
        }
        return true;
      }),
    }))
    .filter((sec) => sec.points.length > 0);

  return (
    <div className="pb-26 md:pb-14">
      <PageHeader
        title={loc.title}
        subtitle={`${note.totalPoints} ${activeLang === 'hi' ? 'महत्वपूर्ण बिंदु' : 'high-yield points'} • ${note.sourceLabel}`}
        maxWidthClass="max-w-3xl"
        onBack={onBack}
      />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {/* Note Info, Language Switch & Practice Shortcut Card */}
        <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] card-elevated p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`text-[11px] font-bold uppercase tracking-wide px-2.5 py-0.5 rounded-full border ${style.badgeClass}`}
            >
              {style.label}
            </span>
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-primary)]">
              {getNoteCategoryLabel(note.category, activeLang)}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
              <Languages className="w-3 h-3" />
              {note.medium}
            </span>
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] tabular-nums">
              {note.sections.length} {activeLang === 'hi' ? 'इकाइयाँ' : 'Units'} • {note.totalPoints}{' '}
              {activeLang === 'hi' ? 'बिंदु' : 'Points'}
            </span>
          </div>

          {activeLang === 'bilingual' && (
            <p className="font-semibold text-sm text-[var(--accent)] leading-snug">
              {note.titleHi}
            </p>
          )}

          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{loc.subtitle}</p>
          {activeLang === 'bilingual' && (
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{note.subtitleHi}</p>
          )}

          {/* Language Selector (Hindi / English / Bilingual) */}
          <div className="pt-1 space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-secondary)]">
              {activeLang === 'hi'
                ? 'नोट्स भाषा चुनें (Notes Medium)'
                : 'Notes Language / माध्यम चुनें'}
            </p>
            <LanguageSelector value={activeLang} onChange={handleLanguageChange} />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {note.relatedExamId && loc.relatedExamLabel && (
              <button
                type="button"
                onClick={() => onNavigate({ name: 'examDetail', examId: note.relatedExamId! })}
                className="w-full sm:w-auto min-h-11 px-4 rounded-xl bg-[var(--accent-strong)] text-white font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-xs"
              >
                <Play className="w-4 h-4" />
                {loc.relatedExamLabel}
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
                {formulasOnly
                  ? activeLang === 'hi'
                    ? `केवल सूत्र दिख रहे हैं (${formulaCount})`
                    : `Showing Formulas Only (${formulaCount})`
                  : activeLang === 'hi'
                    ? `केवल सूत्र व नियम फ़िल्टर (${formulaCount})`
                    : `Formulas & Laws Filter (${formulaCount})`}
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
              placeholder={
                activeLang === 'hi'
                  ? 'सूत्र, नियम, इकाई या शब्द (हिन्दी या English में) खोजें...'
                  : 'Search formulas, laws, units, or keywords in English or Hindi...'
              }
              className="w-full min-h-12 pl-10 pr-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
          </div>

          {pairedSections.length > 1 && (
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
                {activeLang === 'hi'
                  ? `सभी इकाइयाँ (${note.totalPoints})`
                  : `All Units (${note.totalPoints})`}
              </button>
              {pairedSections.map((sec) => {
                const pillTitle = activeLang === 'hi' ? sec.hiTitle : sec.enTitle;
                return (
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
                    {stripInlineMarkdown(pillTitle.split('(')[0].trim())}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Revision Sections */}
        {visibleSections.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center space-y-2">
            <BookOpen className="w-6 h-6 text-[var(--accent)] mx-auto" />
            <p className="font-semibold text-sm">
              {activeLang === 'hi' ? 'कोई मेल खाने वाला नोट नहीं मिला' : 'No matching notes found'}
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              {activeLang === 'hi'
                ? 'खोज शब्द साफ़ करें या सभी इकाइयाँ चुनें।'
                : 'Try clearing your search or disabling filters to view all units.'}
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
                  <div className="space-y-0.5">
                    <h2 className="font-editorial text-base sm:text-lg font-semibold leading-snug">
                      {renderInlineMarkdown(activeLang === 'hi' ? sec.hiTitle : sec.enTitle)}
                    </h2>
                    {activeLang === 'bilingual' && sec.hiTitle !== sec.enTitle && (
                      <p className="text-xs font-medium text-[var(--text-secondary)]">
                        {renderInlineMarkdown(sec.hiTitle)}
                      </p>
                    )}
                  </div>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)] tabular-nums shrink-0">
                    {sec.points.length}
                  </span>
                </div>

                <div className="divide-y divide-[var(--border-subtle)]">
                  {sec.points.map((pt) => (
                    <div
                      key={`${sec.id}_${pt.number}`}
                      className="px-4 sm:px-6 py-3.5 flex items-start gap-3"
                    >
                      <span className="w-7 h-7 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-bold tabular-nums flex items-center justify-center shrink-0 mt-0.5">
                        {pt.number}
                      </span>
                      <div className="question-prose flex-1 leading-relaxed text-[var(--text-primary)]">
                        {activeLang === 'bilingual'
                          ? renderBilingualPoint(pt.en.text, pt.hi.text, formulasOnly)
                          : activeLang === 'hi'
                            ? renderSingleLanguagePoint(pt.hi.text, formulasOnly)
                            : renderSingleLanguagePoint(pt.en.text, formulasOnly)}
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
