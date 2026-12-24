import type { OptionItem } from '../../types/domain';

export interface ParsedAnswerKeyResult {
  answers: Map<number, string>;
  conflicts: Array<{ questionNumber: number; first: string; second: string }>;
  matchedPairsCount: number;
}

export interface KeyMatchableQuestion {
  id?: string;
  tempId?: string;
  sourceNumber?: number | null;
  questionText: string;
  options: OptionItem[];
  correctOptionId: string | null;
}

export type KeyMatchStatus =
  | 'filled'
  | 'updated'
  | 'unchanged'
  | 'kept_existing'
  | 'invalid_option'
  | 'still_missing';

export interface AnswerKeyMatchItem {
  questionKey: string;
  questionIndex: number;
  questionNumber: number;
  questionPreview: string;
  previousOptionId: string | null;
  nextOptionId: string | null;
  keyLetter: string | null;
  status: KeyMatchStatus;
}

export interface AnswerKeyMatchResult {
  parsedKey: ParsedAnswerKeyResult;
  items: AnswerKeyMatchItem[];
  updates: Array<{ questionKey: string; questionNumber: number; correctOptionId: string }>;
  matchedCount: number;
  filledNewCount: number;
  updatedCount: number;
  unchangedCount: number;
  keptExistingCount: number;
  invalidOptionCount: number;
  remainingMissingCount: number;
  unmatchedKeyNumbers: number[];
}

const KEY_SECTION_HEADER_RE =
  /^(?:#{1,4}\s*)?(?:\*{1,2})?(?:ANSWER\s*KEY|ANSWERS|KEY|SOLUTION\s*KEY|उत्तरमाला|उत्तर\s*कुंजी|त्वरित\s*उत्तर[\s-]*सूची)(?:\s*\/.*)?(?:\*{1,2})?:?\s*$/i;

const VERTICAL_QNUM_LINE_RE =
  /^\(?\s*(?:Q\.?\s*(?:No\.?)?|Question\s*|प्रश्न\s*)?(\d{1,4})\s*[.)\]:]?\s*$/i;

const VERTICAL_LETTER_LINE_RE =
  /^(?:(?:Ans(?:wer)?\.?|उत्तर)\s*[:\-–.]?\s*)?\(?([A-Ha-h])\)?[.)]?\s*$/i;

/**
 * Checks whether a line looks primarily like answer-key pairs (e.g. "1-B, 2-D", "Q1 B Q2 A").
 */
export function isAnswerKeyLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (KEY_SECTION_HEADER_RE.test(trimmed)) return true;

  // Markdown table header or divider inside an answer key
  if (/^\|[\s:-]+\|/.test(trimmed)) return true;
  if (/^\|.*(?:Q\.?|Ans|प्रश्न|उत्तर).*\|$/i.test(trimmed)) return true;

  // Check if line contains pairs like "1-B", "Q1 B", "| 1 | B |"
  const pairs = extractPairsFromLine(trimmed);
  if (pairs.length >= 2) return true;
  if (pairs.length === 1) {
    // Only treat single pair as a key line if the line is short (no full question sentence)
    const stripped = trimmed
      .replace(/\|/g, ' ')
      .replace(/\(?(?:Q\.?\s*)?\d+\)?\s*(?:->|=>|[-:.)\s→])\s*\(?[A-Ha-h]\)?/gi, '')
      .trim();
    return stripped.length <= 24;
  }
  return false;
}

/**
 * Extracts (questionNumber, optionLetter) pairs from a single line of an answer key.
 */
export function extractPairsFromLine(line: string): Array<{ num: number; letter: string }> {
  const trimmed = line.trim();
  if (!trimmed) return [];

  const results: Array<{ num: number; letter: string }> = [];

  // 1. Markdown table row: | 1 | B — ... | 36 | B — ... |
  if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
    const cells = trimmed
      .slice(1, -1)
      .split('|')
      .map((c) => c.trim());
    for (let i = 0; i + 1 < cells.length; i += 2) {
      const qMatch = cells[i].match(/^(?:Q\.?\s*)?(\d+)$/i);
      const aMatch = cells[i + 1].match(/^\(?([A-Ha-h])\)?(?:\s*[-—–.):]|\s|$)/);
      if (qMatch && aMatch) {
        results.push({
          num: Number.parseInt(qMatch[1], 10),
          letter: aMatch[1].toUpperCase(),
        });
      }
    }
    if (results.length > 0) return results;
  }

  // 2. Explicit separator patterns: "1-B", "1: B", "1. B", "1) B", "(1) B", "1->B", "Q1-B", "Q1. B", "Q1 (B)"
  const sepRe =
    /(?:^|[\s,;])\(?(?:Q\.?\s*)?(\d{1,4})\)?\s*(?:->|=>|[-:=.)→]|\s)\s*\(?([A-Ha-h])\)?(?=$|[\s,;.)\-—])/gi;
  let match: RegExpExecArray | null;
  while ((match = sepRe.exec(trimmed)) !== null) {
    const num = Number.parseInt(match[1], 10);
    const letter = match[2].toUpperCase();
    if (num >= 1 && num <= 2000) {
      results.push({ num, letter });
    }
  }

  return results;
}

/**
 * Parses standalone answer key text (comma-separated, tabular, multi-column, or vertical table lines).
 */
export function parseAnswerKeyText(text: string): ParsedAnswerKeyResult {
  const answers = new Map<number, string>();
  const conflicts: Array<{ questionNumber: number; first: string; second: string }> = [];
  let matchedPairsCount = 0;
  let pendingVerticalNum: number | null = null;

  const recordPair = (num: number, letter: string) => {
    matchedPairsCount += 1;
    const existing = answers.get(num);
    if (existing && existing !== letter) {
      conflicts.push({ questionNumber: num, first: existing, second: letter });
    } else {
      answers.set(num, letter);
    }
  };

  const lines = text.replace(/\r\n/g, '\n').split('\n');
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (KEY_SECTION_HEADER_RE.test(line)) {
      pendingVerticalNum = null;
      continue;
    }
    if (/^\|[\s:-]+\|/.test(line)) {
      pendingVerticalNum = null;
      continue;
    }
    if (
      /^(?:Q\.?\s*(?:No\.?)?|Ans(?:wer)?\.?|प्रश्न|उत्तर)\s*(?:Q\.?\s*(?:No\.?)?|Ans(?:wer)?\.?|प्रश्न|उत्तर)?\.?$/i.test(
        line
      )
    ) {
      pendingVerticalNum = null;
      continue;
    }

    const pairs = extractPairsFromLine(line);
    if (pairs.length > 0) {
      pendingVerticalNum = null;
      for (const { num, letter } of pairs) {
        recordPair(num, letter);
      }
      continue;
    }

    // Handle copy-pasted vertical PDF/Word table cells: "1\nB\n2\nC"
    if (pendingVerticalNum !== null) {
      const letterMatch = line.match(VERTICAL_LETTER_LINE_RE);
      if (letterMatch) {
        recordPair(pendingVerticalNum, letterMatch[1].toUpperCase());
        pendingVerticalNum = null;
        continue;
      }
    }

    const qNumMatch = line.match(VERTICAL_QNUM_LINE_RE);
    if (qNumMatch) {
      const num = Number.parseInt(qNumMatch[1], 10);
      if (num >= 1 && num <= 2000) {
        pendingVerticalNum = num;
        continue;
      }
    }

    pendingVerticalNum = null;
  }

  return { answers, conflicts, matchedPairsCount };
}

/**
 * Matches parsed answer keys against a list of questions (saved exam questions or import drafts)
 * without automatically overwriting existing answers unless explicitly requested.
 */
export function matchAnswerKeyToQuestions(
  questions: KeyMatchableQuestion[],
  keyText: string,
  options: { overwriteExisting?: boolean } = {}
): AnswerKeyMatchResult {
  const { overwriteExisting = false } = options;
  const parsedKey = parseAnswerKeyText(keyText);
  const usedKeyNumbers = new Set<number>();

  const items: AnswerKeyMatchItem[] = [];
  const updates: Array<{ questionKey: string; questionNumber: number; correctOptionId: string }> = [];

  let matchedCount = 0;
  let filledNewCount = 0;
  let updatedCount = 0;
  let unchangedCount = 0;
  let keptExistingCount = 0;
  let invalidOptionCount = 0;
  let remainingMissingCount = 0;

  questions.forEach((q, idx) => {
    const questionKey = q.id ?? q.tempId ?? `q_${idx}`;
    const questionNumber = q.sourceNumber ?? idx + 1;
    const keyLetter = parsedKey.answers.get(questionNumber) ?? null;
    if (keyLetter !== null) {
      usedKeyNumbers.add(questionNumber);
    }

    const preview =
      q.questionText.replace(/\s+/g, ' ').trim().slice(0, 72) || `Question #${questionNumber}`;

    if (keyLetter === null) {
      const status: KeyMatchStatus = q.correctOptionId ? 'unchanged' : 'still_missing';
      if (status === 'unchanged') unchangedCount += 1;
      else remainingMissingCount += 1;

      items.push({
        questionKey,
        questionIndex: idx,
        questionNumber,
        questionPreview: preview,
        previousOptionId: q.correctOptionId,
        nextOptionId: q.correctOptionId,
        keyLetter: null,
        status,
      });
      return;
    }

    const matchingOption = q.options.find(
      (opt) =>
        opt.label.toUpperCase() === keyLetter || opt.id.toUpperCase() === keyLetter
    );

    if (!matchingOption) {
      invalidOptionCount += 1;
      if (!q.correctOptionId) remainingMissingCount += 1;
      items.push({
        questionKey,
        questionIndex: idx,
        questionNumber,
        questionPreview: preview,
        previousOptionId: q.correctOptionId,
        nextOptionId: q.correctOptionId,
        keyLetter,
        status: 'invalid_option',
      });
      return;
    }

    matchedCount += 1;

    if (q.correctOptionId && !overwriteExisting) {
      const isSame = q.correctOptionId === matchingOption.id;
      const status: KeyMatchStatus = isSame ? 'unchanged' : 'kept_existing';
      if (isSame) unchangedCount += 1;
      else keptExistingCount += 1;

      items.push({
        questionKey,
        questionIndex: idx,
        questionNumber,
        questionPreview: preview,
        previousOptionId: q.correctOptionId,
        nextOptionId: q.correctOptionId,
        keyLetter,
        status,
      });
      return;
    }

    let status: KeyMatchStatus;
    if (!q.correctOptionId) {
      status = 'filled';
      filledNewCount += 1;
      updates.push({ questionKey, questionNumber, correctOptionId: matchingOption.id });
    } else if (q.correctOptionId === matchingOption.id) {
      status = 'unchanged';
      unchangedCount += 1;
    } else {
      status = 'updated';
      updatedCount += 1;
      updates.push({ questionKey, questionNumber, correctOptionId: matchingOption.id });
    }

    items.push({
      questionKey,
      questionIndex: idx,
      questionNumber,
      questionPreview: preview,
      previousOptionId: q.correctOptionId,
      nextOptionId: matchingOption.id,
      keyLetter,
      status,
    });
  });

  const unmatchedKeyNumbers = Array.from(parsedKey.answers.keys())
    .filter((num) => !usedKeyNumbers.has(num))
    .sort((a, b) => a - b);

  return {
    parsedKey,
    items,
    updates,
    matchedCount,
    filledNewCount,
    updatedCount,
    unchangedCount,
    keptExistingCount,
    invalidOptionCount,
    remainingMissingCount,
    unmatchedKeyNumbers,
  };
}

/**
 * Splits a full pasted document into question body + trailing answer key section if present.
 */
export function splitBodyAndTrailingKey(rawText: string): {
  bodyText: string;
  trailingKeyText: string;
} {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');

  // Pass 1: explicit Answer Key heading in the second half (or anywhere with key pairs below)
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    const cleaned = trimmed.replace(/\*/g, '').replace(/^#+\s*/, '').trim();
    if (
      KEY_SECTION_HEADER_RE.test(trimmed) ||
      /^(?:ANSWER\s*KEY|उत्तरमाला|उत्तर\s*कुंजी|त्वरित\s*उत्तर[\s-]*सूची)/i.test(cleaned)
    ) {
      const below = lines.slice(i + 1).join('\n');
      const parsed = parseAnswerKeyText(below);
      if (parsed.matchedPairsCount >= 2) {
        return {
          bodyText: lines.slice(0, i).join('\n'),
          trailingKeyText: lines.slice(i).join('\n'),
        };
      }
    }
  }

  // Pass 2: trailing block of 2+ consecutive answer-key lines at the end (no explicit heading)
  let nonEmptySeen = 0;
  let keyStartIdx = -1;
  let consecutiveKeyLines = 0;

  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    nonEmptySeen += 1;
    if (isAnswerKeyLine(trimmed)) {
      consecutiveKeyLines += 1;
      keyStartIdx = i;
    } else {
      break;
    }
  }

  if (nonEmptySeen >= 2 && consecutiveKeyLines >= 2 && keyStartIdx > 0) {
    const candidate = lines.slice(keyStartIdx).join('\n');
    const parsed = parseAnswerKeyText(candidate);
    if (parsed.matchedPairsCount >= 2) {
      return {
        bodyText: lines.slice(0, keyStartIdx).join('\n'),
        trailingKeyText: candidate,
      };
    }
  }

  return { bodyText: rawText, trailingKeyText: '' };
}
