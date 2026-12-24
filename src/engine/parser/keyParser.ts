export interface ParsedAnswerKeyResult {
  answers: Map<number, string>;
  conflicts: Array<{ questionNumber: number; first: string; second: string }>;
  matchedPairsCount: number;
}

const KEY_SECTION_HEADER_RE =
  /^(?:#{1,4}\s*)?(?:\*{1,2})?(?:ANSWER\s*KEY|ANSWERS|KEY|SOLUTION\s*KEY|उत्तरमाला|उत्तर\s*कुंजी|त्वरित\s*उत्तर[\s-]*सूची)(?:\s*\/.*)?(?:\*{1,2})?:?\s*$/i;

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
      .replace(/(?:Q\.?\s*)?\d+\s*[-:.)\s]\s*\(?[A-Ha-h]\)?/g, '')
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

  // 2. Explicit separator patterns: "1-B", "1: B", "1. B", "1) B", "Q1-B", "Q1. B", "Q1 (B)"
  const sepRe = /(?:^|[\s,;])(?:Q\.?\s*)?(\d{1,4})\s*(?:[-:=.)]|\s)\s*\(?([A-Ha-h])\)?(?=$|[\s,;.)\-—])/gi;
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
 * Parses standalone answer key text (comma-separated, tabular, or multi-column).
 */
export function parseAnswerKeyText(text: string): ParsedAnswerKeyResult {
  const answers = new Map<number, string>();
  const conflicts: Array<{ questionNumber: number; first: string; second: string }> = [];
  let matchedPairsCount = 0;

  const lines = text.replace(/\r\n/g, '\n').split('\n');
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (KEY_SECTION_HEADER_RE.test(line)) continue;
    if (/^\|[\s:-]+\|/.test(line)) continue;
    if (/^(?:Q\.?\s*(?:No\.?)?|Ans\.?|प्रश्न|उत्तर)\s+(?:Q\.?\s*(?:No\.?)?|Ans\.?|प्रश्न|उत्तर)/i.test(line)) {
      continue;
    }

    const pairs = extractPairsFromLine(line);
    for (const { num, letter } of pairs) {
      matchedPairsCount += 1;
      const existing = answers.get(num);
      if (existing && existing !== letter) {
        conflicts.push({ questionNumber: num, first: existing, second: letter });
      } else {
        answers.set(num, letter);
      }
    }
  }

  return { answers, conflicts, matchedPairsCount };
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
