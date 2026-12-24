import type { OptionItem, ParsedDraftQuestion, ValidationIssue } from '../../types/domain';
import { parseAnswerKeyText, splitBodyAndTrailingKey } from './keyParser';

export interface ParseExamTextOptions {
  separateKeyText?: string;
  defaultTopic?: string | null;
  defaultSection?: string | null;
}

export interface ParseExamTextResult {
  questions: ParsedDraftQuestion[];
  detectedSections: string[];
  keyPairsMatched: number;
  summary: {
    total: number;
    validCount: number;
    issueCount: number;
    missingAnswerCount: number;
    malformedOptionsCount: number;
    duplicateCount: number;
  };
}

const QUESTION_START_RE =
  /^(?:#{1,4}\s*)?(?:\*{1,2})?(?:(Q\.?\s*|Question\s+|प्रश्न\s*)?)(\d{1,4})\s*[.)]\s*(.*)$/i;

const INLINE_ANSWER_RE =
  /^(?:\*{1,2})?(?:Correct\s*Answer|Answer|Ans\.?|उत्तर|सही\s*उत्तर)(?:\*{1,2})?\s*[:\-–.]?\s*(?:\*{1,2})?\(?([A-Ha-h])\)?(?:[\s.)\]\-–:*।]|$)/i;

const TOPIC_LINE_RE =
  /^(?:\*{1,2})?(?:Topic|Subject|Category|विषय|टॉपिक)(?:\*{1,2})?\s*[:\-–]\s*(.+)$/i;

const EXPLANATION_LINE_RE =
  /^(?:\*{1,2})?(?:Explanation|Solution|Sol\.?|Exp\.?|Rationale|व्याख्या|स्पष्टीकरण)(?:\*{1,2})?\s*[:\-–]\s*(.*)$/i;

const SECTION_HEADING_RE =
  /^(?:#{1,4}\s+.+|(?:\*{1,2})?(?:SECTION|PART|UNIT|CHAPTER|खंड|भाग)(?:\s*[-–—:]\s*\S+.*|\s+(?:\d+|[IVX]{1,5}|[A-Z])(?:\s*[:\-–—.]\s*.*|\s*$)))$/;

const SINGLE_OPTION_START_RE =
  /^\s*(?:\*{1,2})?(?:\(([A-Ha-h])\)\s*|\[([A-Ha-h])\]\s*|([A-Ha-h])[.)]\s+)(.+)$/;

// Detects unusual IPA/phonetic codepoints commonly produced by broken legacy Devanagari PDF font mappings
const GARBLED_PDF_GLYPH_RE = /[\uFFFDɟɠɤɡɢɮɥɝɞɜɧɫɬɭɯɰɱɲɳɴɵɶɷɸɹɺɻɼɽɾɿ]/;

function stripMarkdownEdge(s: string): string {
  return s
    .replace(/^\*{1,2}/, '')
    .replace(/\*{1,2}$/, '')
    .replace(/\\\s*$/, '')
    .trim();
}

function cleanText(s: string): string {
  return s
    .replace(/\u200B|\uFEFF/g, '')
    .replace(/\\\s*$/gm, '')
    .trim();
}

/**
 * Splits a single line containing multiple options (e.g. "(a) Green (b) Blue (c) Pink (d) Colourless"
 * or two-column "A. Population    B. Ecosystem") into individual option entries.
 */
export function splitInlineOptions(rawLine: string): Array<{ letter: string; text: string }> | null {
  const line = rawLine.trim();
  const firstMatch = line.match(SINGLE_OPTION_START_RE);
  if (!firstMatch) return null;

  const firstDelimiter =
    firstMatch[1] || firstMatch[2]
      ? 'paren_wrap'
      : line.trimStart().match(/^[A-Ha-h](\.)/)
        ? 'dot'
        : 'paren';

  // Look for subsequent option markers on the same line:
  // Either preceded by 2+ spaces, or sequential next option marker like " (b) " / " B) " / " B. "
  const markerRe =
    /(^|\s{2,}|\s+(?=\([A-Ha-h]\)\s|\([a-h]\)\s|\[[A-Ha-h]\]\s|[A-Ha-h]\)\s|[A-D]\.\s))(?:\(([A-Ha-h])\)|\[([A-Ha-h])\]|([A-Ha-h])([.)]))\s+/g;

  const matches: Array<{ index: number; endIndex: number; letter: string }> = [];
  let m: RegExpExecArray | null;
  while ((m = markerRe.exec(line)) !== null) {
    const prefix = m[1];
    const letter = (m[2] || m[3] || m[4]).toUpperCase();
    const punct = m[5]; // '.' or ')' when unbracketed
    // Skip false positive like "Reginald C. Punnett" or "Gregor J. Mendel" when option format wasn't "A. "
    if (matches.length > 0) {
      const prevCode = matches[matches.length - 1].letter.charCodeAt(0);
      const currCode = letter.charCodeAt(0);
      const hasWideGap = prefix === '' || prefix.length >= 2;
      if (currCode <= prevCode || currCode - prevCode > 2) {
        continue;
      }
      if (punct === '.' && firstDelimiter !== 'dot' && !hasWideGap) {
        continue;
      }
      if (!hasWideGap && currCode !== prevCode + 1) {
        continue;
      }
    }
    matches.push({ index: m.index, endIndex: markerRe.lastIndex, letter });
  }

  if (matches.length === 0) return null;

  const options: Array<{ letter: string; text: string }> = [];
  for (let i = 0; i < matches.length; i += 1) {
    const start = matches[i].endIndex;
    const end = i + 1 < matches.length ? matches[i + 1].index : line.length;
    const text = stripMarkdownEdge(line.slice(start, end));
    options.push({ letter: matches[i].letter, text });
  }
  return options;
}

function normalizeQuestionForDuplicateCheck(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function shouldSkipBoilerplateLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (/^[-_*]{3,}$/.test(trimmed)) return true;
  if (/^Page\s+\d+\s+of\s+\d+$/i.test(trimmed)) return true;
  if (/^SAJAL ACADEMY.*Page \d+ of \d+$/i.test(trimmed)) return true;
  if (/^(?:Student Name|Roll No|Date|Instructions|सामान्य निर्देश|Total Questions|Max Marks|Self-Evaluation Formula)\b/i.test(trimmed.replace(/\*/g, ''))) {
    return true;
  }
  return false;
}

function cleanSectionHeading(line: string): string | null {
  const trimmed = line.replace(/^#+\s*/, '').replace(/\*{1,2}/g, '').trim();
  if (!trimmed) return null;
  if (/^(?:ANSWER\s*KEY|उत्तरमाला|उत्तर\s*कुंजी|BIOLOGY PRACTICE PAPER|SAJAL ACADEMY|THE NURSING HUB)/i.test(trimmed)) {
    return null;
  }
  // Remove trailing "(Q.1 - Q.15)" or "(प्रश्न 1 - 25)"
  const withoutRange = trimmed
    .replace(/\(\s*(?:Q\.?|प्रश्न)?\s*\d+\s*[-–to]+\s*(?:Q\.?|प्रश्न)?\s*\d+\s*\)\s*$/i, '')
    .trim();
  return withoutRange || trimmed;
}

interface WorkingQuestion {
  tempId: string;
  sourceNumber: number | null;
  stemLines: string[];
  options: Array<{ letter: string; text: string }>;
  inlineAnswerLetter: string | null;
  explanationLines: string[];
  topic: string | null;
  sectionTitle: string | null;
  assetDataUrl?: string | null;
  mode: 'stem' | 'options' | 'explanation';
}

export function validateDraftQuestions(questions: ParsedDraftQuestion[]): ParsedDraftQuestion[] {
  const seenStems = new Map<string, number>();

  return questions.map((q, index) => {
    const issues: ValidationIssue[] = [];
    const stem = q.questionText.trim();

    if (!stem) {
      issues.push({
        code: 'empty_question',
        severity: 'error',
        message: 'Question text is empty. Add the question prompt or delete this item.',
      });
    } else {
      const normalized = normalizeQuestionForDuplicateCheck(stem);
      if (normalized.length >= 8) {
        const firstIdx = seenStems.get(normalized);
        if (firstIdx !== undefined) {
          issues.push({
            code: 'duplicate_question',
            severity: 'warning',
            message: `Possible duplicate of Question #${firstIdx + 1}.`,
          });
        } else {
          seenStems.set(normalized, index);
        }
      }
    }

    // Validate options
    const seenLabels = new Set<string>();
    let hasDuplicateLabel = false;
    let hasEmptyOption = false;
    for (const opt of q.options) {
      const upper = opt.label.trim().toUpperCase();
      if (seenLabels.has(upper)) hasDuplicateLabel = true;
      seenLabels.add(upper);
      if (!opt.text.trim()) hasEmptyOption = true;
    }

    if (q.options.length < 2 || hasDuplicateLabel || hasEmptyOption) {
      const reasons: string[] = [];
      if (q.options.length < 2) reasons.push('needs at least 2 options');
      if (hasDuplicateLabel) reasons.push('has duplicate option letters');
      if (hasEmptyOption) reasons.push('has an empty option');
      issues.push({
        code: 'malformed_options',
        severity: 'error',
        message: `Options look incomplete (${reasons.join(', ')}).`,
      });
    }

    // Preserve invalid_answer_letter if already recorded on this question
    const existingInvalid = q.issues.find((i) => i.code === 'invalid_answer_letter');
    if (existingInvalid && !q.correctOptionId) {
      issues.push(existingInvalid);
    } else if (!q.correctOptionId) {
      issues.push({
        code: 'missing_answer',
        severity: 'error',
        message: 'Missing correct answer. Tap the correct option below before starting a test.',
      });
    }

    const combinedText = `${stem} ${q.options.map((o) => o.text).join(' ')}`;
    if (GARBLED_PDF_GLYPH_RE.test(combinedText)) {
      issues.push({
        code: 'garbled_unicode',
        severity: 'warning',
        message:
          'Some non-English PDF characters may have extracted inaccurately. Review the text or attach a cropped PDF image.',
      });
    }

    return {
      ...q,
      issues,
    };
  });
}

export function parseExamText(
  rawText: string,
  options: ParseExamTextOptions = {}
): ParseExamTextResult {
  const normalizedRaw = rawText.replace(/\u200B|\uFEFF/g, '').replace(/\r\n/g, '\n');
  const { bodyText, trailingKeyText } = splitBodyAndTrailingKey(normalizedRaw);

  const keyMap = new Map<number, string>();
  let keyPairsMatched = 0;

  if (trailingKeyText) {
    const parsedTail = parseAnswerKeyText(trailingKeyText);
    keyPairsMatched += parsedTail.matchedPairsCount;
    for (const [k, v] of parsedTail.answers.entries()) {
      keyMap.set(k, v);
    }
  }
  if (options.separateKeyText?.trim()) {
    const parsedSeparate = parseAnswerKeyText(options.separateKeyText);
    keyPairsMatched += parsedSeparate.matchedPairsCount;
    for (const [k, v] of parsedSeparate.answers.entries()) {
      keyMap.set(k, v);
    }
  }

  const lines = bodyText.split('\n');
  const workingList: WorkingQuestion[] = [];
  const detectedSections: string[] = [];

  let currentSection: string | null = options.defaultSection?.trim() || null;
  let currentTopic: string | null = options.defaultTopic?.trim() || null;
  let current: WorkingQuestion | null = null;

  const pushCurrent = () => {
    if (current) {
      workingList.push(current);
      current = null;
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      continue;
    }
    if (shouldSkipBoilerplateLine(trimmed)) {
      continue;
    }

    // Check question start BEFORE section headings because "### 1. Question..." starts with ###
    const qMatch = trimmed.match(QUESTION_START_RE);
    if (qMatch && !trimmed.startsWith('|')) {
      const hasExplicitQPrefix = Boolean(qMatch[1]);
      const qNum = Number.parseInt(qMatch[2], 10);
      const restText = stripMarkdownEdge(qMatch[3] || '');

      const isLikelySubList =
        !hasExplicitQPrefix &&
        current !== null &&
        current.options.length === 0 &&
        current.mode === 'stem' &&
        (qNum >= 1000 ||
          (qNum <= 6 &&
            (qNum <= (current.sourceNumber ?? 0) ||
              /column|match|statement|list|स्तंभ|कथन|निम्नलिखित/i.test(
                current.stemLines.join(' ')
              ))));

      const isRestartingSectionNumbering =
        current !== null && qNum === 1 && current.options.length >= 2;

      if (!isLikelySubList && (hasExplicitQPrefix || current === null || qNum > (current.sourceNumber ?? 0) || isRestartingSectionNumbering)) {
        pushCurrent();
        current = {
          tempId: `q_${workingList.length + 1}_${qNum}`,
          sourceNumber: qNum,
          stemLines: restText ? [restText] : [],
          options: [],
          inlineAnswerLetter: null,
          explanationLines: [],
          topic: currentTopic ?? currentSection,
          sectionTitle: currentSection,
          mode: 'stem',
        };
        continue;
      }
    }

    // Check Section Heading (only when not mid-question or when explicitly marked as heading/SECTION)
    const sectionMatch = trimmed.match(SECTION_HEADING_RE);
    if (sectionMatch) {
      const heading = cleanSectionHeading(trimmed);
      if (heading) {
        currentSection = heading;
        if (!detectedSections.includes(heading)) {
          detectedSections.push(heading);
        }
        // If line is an explicit SECTION/खंड heading, close previous question
        if (/^(?:#{1,4}\s+|(?:\*{1,2})?(?:SECTION|PART|UNIT|CHAPTER|खंड|भाग)(?:\s*[-–—:]|\s+(?:\d+|[IVX]+|[A-Z])(?:\s*[:\-–—.]|$)))/i.test(trimmed)) {
          pushCurrent();
          continue;
        }
      }
    }

    if (!current) {
      continue;
    }

    // Check Topic line
    const topicMatch = trimmed.match(TOPIC_LINE_RE);
    if (topicMatch) {
      const parsedTopic = stripMarkdownEdge(topicMatch[1]);
      if (parsedTopic) {
        current.topic = parsedTopic;
      }
      continue;
    }

    // Check Answer line (only before explanation or if not yet captured)
    if (current.mode !== 'explanation' || current.inlineAnswerLetter === null) {
      const ansMatch = trimmed.match(INLINE_ANSWER_RE);
      if (ansMatch) {
        current.inlineAnswerLetter = ansMatch[1].toUpperCase();
        continue;
      }
    }

    // Check Explanation line
    const expMatch = trimmed.match(EXPLANATION_LINE_RE);
    if (expMatch) {
      const expBody = stripMarkdownEdge(expMatch[1]);
      if (expBody) {
        current.explanationLines.push(expBody);
      }
      current.mode = 'explanation';
      continue;
    }

    // Check Option(s) when not inside an explanation block
    if (current.mode !== 'explanation') {
      const splitOpts = splitInlineOptions(trimmed);
      if (
        splitOpts &&
        splitOpts.length > 0 &&
        // Avoid mis-parsing wrapped biological names like "E. coli..." before Option A has appeared
        !(current.options.length === 0 && splitOpts[0].letter !== 'A')
      ) {
        current.options.push(...splitOpts);
        current.mode = 'options';
        continue;
      }
    }

    // Continuation lines
    const cleanedLine = stripMarkdownEdge(trimmed);
    if (!cleanedLine) continue;

    if (current.mode === 'explanation') {
      current.explanationLines.push(cleanedLine);
    } else if (current.mode === 'options' && current.options.length > 0) {
      const lastOpt = current.options[current.options.length - 1];
      lastOpt.text = `${lastOpt.text} ${cleanedLine}`.trim();
    } else {
      current.stemLines.push(cleanedLine);
    }
  }

  pushCurrent();

  const rawDrafts: ParsedDraftQuestion[] = workingList.map((w, idx) => {
    const optionItems: OptionItem[] = w.options.map((opt, optIdx) => {
      const letter = opt.letter || String.fromCharCode(65 + optIdx);
      return {
        id: letter,
        label: letter,
        text: cleanText(opt.text),
      };
    });

    const resolvedAnswerLetter =
      w.inlineAnswerLetter ?? (w.sourceNumber !== null ? (keyMap.get(w.sourceNumber) ?? null) : null);

    let correctOptionId: string | null = null;
    const preIssues: ValidationIssue[] = [];

    if (resolvedAnswerLetter) {
      const matchingOption = optionItems.find(
        (opt) => opt.label.toUpperCase() === resolvedAnswerLetter.toUpperCase()
      );
      if (matchingOption) {
        correctOptionId = matchingOption.id;
      } else {
        preIssues.push({
          code: 'invalid_answer_letter',
          severity: 'error',
          message: `Answer key says "${resolvedAnswerLetter}", which does not match the parsed options.`,
        });
      }
    }

    const questionText = cleanText(w.stemLines.join('\n'));
    const explanation =
      w.explanationLines.length > 0 ? cleanText(w.explanationLines.join('\n')) : null;

    return {
      tempId: `${w.tempId}_${idx}`,
      sourceNumber: w.sourceNumber,
      questionText,
      options: optionItems,
      correctOptionId,
      explanation,
      topic: w.topic,
      sectionTitle: w.sectionTitle,
      assetDataUrl: w.assetDataUrl ?? null,
      issues: preIssues,
    };
  });

  const validated = validateDraftQuestions(rawDrafts);
  let validCount = 0;
  let missingAnswerCount = 0;
  let malformedOptionsCount = 0;
  let duplicateCount = 0;

  for (const q of validated) {
    if (q.issues.every((i) => i.severity !== 'error')) {
      validCount += 1;
    }
    for (const issue of q.issues) {
      if (issue.code === 'missing_answer' || issue.code === 'invalid_answer_letter') {
        missingAnswerCount += 1;
      } else if (issue.code === 'malformed_options' || issue.code === 'empty_question') {
        malformedOptionsCount += 1;
      } else if (issue.code === 'duplicate_question') {
        duplicateCount += 1;
      }
    }
  }

  return {
    questions: validated,
    detectedSections,
    keyPairsMatched,
    summary: {
      total: validated.length,
      validCount,
      issueCount: validated.filter((q) => q.issues.length > 0).length,
      missingAnswerCount,
      malformedOptionsCount,
      duplicateCount,
    },
  };
}
