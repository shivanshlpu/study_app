import type { ExamLanguage, OptionItem } from '../types/domain';

const DEVANAGARI_RE = /[\u0900-\u097F]/;
const LATIN_WORD_RE = /[A-Za-z]{2,}/;

export function hasDevanagari(text: string): boolean {
  return DEVANAGARI_RE.test(text);
}

export function hasLatinText(text: string): boolean {
  return /[A-Za-z]/.test(text);
}

/**
 * Splits a single line of the form "English phrase / हिंदी वाक्यांश" when the left side
 * has no Devanagari characters and the right side contains Devanagari.
 */
function splitSlashPair(text: string): { en: string; hi: string } | null {
  const m = text.match(/^([\s\S]+?)\s+\/\s+([\s\S]*[\u0900-\u097F][\s\S]*)$/);
  if (!m) return null;
  const left = m[1].trim();
  const right = m[2].trim();
  if (!left || !right || DEVANAGARI_RE.test(left)) {
    return null;
  }
  return { en: left, hi: right };
}

/**
 * Splits trailing parenthetical Hindi glosses such as "Odum (ओडम)" or
 * "Aquarium (मछलीघर / एक्वेरियम)".
 */
function splitTrailingParenPair(text: string): { en: string; hi: string } | null {
  const m = text.match(/^(.+?)\s*\(([^()]*[\u0900-\u097F][^()]*)\)\s*$/);
  if (!m) return null;
  const left = m[1].trim();
  const right = m[2].trim();
  if (!left || !right || DEVANAGARI_RE.test(left) || !hasLatinText(left)) {
    return null;
  }
  return { en: left, hi: right };
}

function isBilingualInlineMatchLine(line: string): boolean {
  // e.g. "1. Primary Producer (प्राथमिक उत्पादक) — i. Wolf (भेड़िया)"
  // Must not contain Devanagari outside parentheses (avoids mistaking Hindi lines starting with "NCERT" / "DNA" for English).
  const outsideParens = line.replace(/\([^()]*[\u0900-\u097F][^()]*\)/g, '');
  return (
    DEVANAGARI_RE.test(line) &&
    !DEVANAGARI_RE.test(outsideParens) &&
    !/^\s*[\u0900-\u097F'"]/.test(line) &&
    /\([^()]*[\u0900-\u097F][^()]*\)/.test(line) &&
    LATIN_WORD_RE.test(outsideParens)
  );
}

function extractInlineEnglish(line: string): string {
  return line
    .replace(/\s*\([^()]*[\u0900-\u097F][^()]*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Returns the requested language view ('bilingual', 'en', or 'hi') for any question,
 * option, or explanation string. Monolingual texts or pure numbers/formulas fall back
 * unchanged so questions never become blank or unreadable.
 */
export function extractLanguageText(text: string, language: ExamLanguage): string {
  const trimmed = text.trim();
  if (!trimmed || language === 'bilingual') {
    return text;
  }

  // Fast path: pure slash-separated option or phrase
  if (!trimmed.includes('\n')) {
    const slash = splitSlashPair(trimmed);
    if (slash) {
      return language === 'en' ? slash.en : slash.hi;
    }
    const paren = splitTrailingParenPair(trimmed);
    if (paren) {
      return language === 'en' ? paren.en : paren.hi;
    }
    if (isBilingualInlineMatchLine(trimmed)) {
      return language === 'en' ? extractInlineEnglish(trimmed) : trimmed;
    }
    return trimmed;
  }

  // Multi-line text: try splitting block if some lines are non-Devanagari and some are Devanagari
  const rawLines = trimmed
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  // First check if every line independently splits via slash / parens
  const slashPerLine = rawLines.map((l) => splitSlashPair(l));
  if (slashPerLine.every((p) => p !== null)) {
    return slashPerLine
      .map((p) => (language === 'en' ? p!.en : p!.hi))
      .join('\n');
  }

  const pureEnLines: string[] = [];
  const hiLines: string[] = [];
  const mixedInlineLines: string[] = [];

  for (const line of rawLines) {
    const slash = splitSlashPair(line);
    if (slash) {
      pureEnLines.push(slash.en);
      hiLines.push(slash.hi);
      continue;
    }
    if (!DEVANAGARI_RE.test(line)) {
      pureEnLines.push(line);
    } else if (isBilingualInlineMatchLine(line)) {
      mixedInlineLines.push(line);
      hiLines.push(line);
    } else {
      hiLines.push(line);
    }
  }

  if (pureEnLines.length === 0 || hiLines.length === 0) {
    // Only inline bilingual match lines (unlikely alone) or purely monolingual text
    if (mixedInlineLines.length > 0 && language === 'en') {
      return rawLines
        .map((l) => (isBilingualInlineMatchLine(l) ? extractInlineEnglish(l) : l))
        .join('\n');
    }
    return trimmed;
  }

  if (language === 'en') {
    const out: string[] = [];
    for (const line of rawLines) {
      const slash = splitSlashPair(line);
      if (slash) {
        out.push(slash.en);
      } else if (!DEVANAGARI_RE.test(line)) {
        out.push(line);
      } else if (isBilingualInlineMatchLine(line)) {
        out.push(extractInlineEnglish(line));
      }
    }
    return out.length > 0 ? out.join('\n') : trimmed;
  }

  // language === 'hi'
  const out: string[] = [];
  for (const line of rawLines) {
    const slash = splitSlashPair(line);
    if (slash) {
      out.push(slash.hi);
    } else if (DEVANAGARI_RE.test(line)) {
      out.push(line);
    } else if (!LATIN_WORD_RE.test(line)) {
      // Preserve neutral numeric / formula lines
      out.push(line);
    }
  }
  return out.length > 0 ? out.join('\n') : trimmed;
}

export function detectPaperLanguageTag(
  questions: Array<{ questionText: string; options: OptionItem[] }>
): 'bilingual' | 'en' | 'hi' | 'hinglish' {
  let hasEnPair = 0;
  let hasHi = 0;
  let hasPureLatin = 0;

  for (const q of questions.slice(0, 20)) {
    const text = q.questionText;
    const hi = hasDevanagari(text);
    if (hi) hasHi += 1;
    const slash = q.options.some((o) => splitSlashPair(o.text) !== null || splitTrailingParenPair(o.text) !== null);
    const multiBilingual =
      hi &&
      text
        .split('\n')
        .some((l) => !hasDevanagari(l) && LATIN_WORD_RE.test(l));
    if (slash || multiBilingual) {
      hasEnPair += 1;
    } else if (!hi && LATIN_WORD_RE.test(text)) {
      hasPureLatin += 1;
    }
  }

  if (hasEnPair >= 2 || (hasHi > 0 && hasPureLatin > 0)) {
    return 'bilingual';
  }
  if (hasHi > 0) {
    return 'hi';
  }
  return 'en';
}
