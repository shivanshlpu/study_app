import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseExamText } from '../engine/parser/textParser';
import { matchAnswerKeyToQuestions, parseAnswerKeyText } from '../engine/parser/keyParser';

describe('keyParser', () => {
  it('parses dash, dot, colon, and multi-column keys', () => {
    const res = parseAnswerKeyText(`
      1-B, 2-D, 3: A
      Q4. C  Q5 (b)
      6    D      7    A
    `);
    expect(res.answers.get(1)).toBe('B');
    expect(res.answers.get(2)).toBe('D');
    expect(res.answers.get(3)).toBe('A');
    expect(res.answers.get(4)).toBe('C');
    expect(res.answers.get(5)).toBe('B');
    expect(res.answers.get(6)).toBe('D');
    expect(res.answers.get(7)).toBe('A');
  });

  it('parses markdown table answer keys', () => {
    const res = parseAnswerKeyText(`
      | प्रश्न | उत्तर | प्रश्न | उत्तर |
      |---:|---|---:|---|
      | 1 | B — पुर्तगाली | 36 | B — 1853 |
      | 2 | B — 1498 | 37 | C — 1854 |
    `);
    expect(res.answers.get(1)).toBe('B');
    expect(res.answers.get(2)).toBe('B');
    expect(res.answers.get(36)).toBe('B');
    expect(res.answers.get(37)).toBe('C');
  });

  it('parses vertical two-line table keys and arrow formats', () => {
    const res = parseAnswerKeyText(`
      ANSWER KEY – उत्तरमाला
      Q. No.
      Ans.
      1
      B
      2
      (C)
      (3) -> A
      Q4=>D
    `);
    expect(res.answers.get(1)).toBe('B');
    expect(res.answers.get(2)).toBe('C');
    expect(res.answers.get(3)).toBe('A');
    expect(res.answers.get(4)).toBe('D');
  });

  it('matches answer key to existing unanswered questions while protecting already answered ones by default', () => {
    const parsed = parseExamText(`
1. First?
A) One
B) Two
Answer: A

2. Second?
A) Alpha
B) Beta
C) Gamma

3. Third?
A) Red
B) Green
`);
    expect(parsed.summary.missingAnswerCount).toBe(2);

    const safeMatch = matchAnswerKeyToQuestions(
      parsed.questions,
      '1-B, 2-C, 3-A, 99-D',
      { overwriteExisting: false }
    );
    expect(safeMatch.filledNewCount).toBe(2);
    expect(safeMatch.updatedCount).toBe(0);
    expect(safeMatch.keptExistingCount).toBe(1);
    expect(safeMatch.unmatchedKeyNumbers).toEqual([99]);
    expect(safeMatch.updates.map((u) => [u.questionNumber, u.correctOptionId])).toEqual([
      [2, 'C'],
      [3, 'A'],
    ]);

    const overwriteMatch = matchAnswerKeyToQuestions(
      parsed.questions,
      '1-B, 2-E, 3-A',
      { overwriteExisting: true }
    );
    expect(overwriteMatch.updatedCount).toBe(1);
    expect(overwriteMatch.filledNewCount).toBe(1);
    expect(overwriteMatch.invalidOptionCount).toBe(1);
    expect(overwriteMatch.remainingMissingCount).toBe(1);
  });
});

describe('textParser', () => {
  it('parses Q1., 1., Q1), A), (a), A., Answer:, Topic:, and Explanation:', () => {
    const input = `
Q1. What is the SI unit of force?
A) Joule
B) Newton
C) Watt
D) Pascal
Answer: B
Topic: Physics
Explanation: 1 N = 1 kg·m/s^2.
It is named after Isaac Newton.

2. Which planet is closest to the Sun?
(a) Venus
(b) Earth
(c) Mercury
(d) Mars
Answer: C
Topic: Astronomy

Q3) Chemical symbol of Gold is:
A. Ag
B. Au
C. Fe
D. Cu
Ans: B
`;
    const parsed = parseExamText(input);
    expect(parsed.questions).toHaveLength(3);
    expect(parsed.summary.issueCount).toBe(0);

    expect(parsed.questions[0].correctOptionId).toBe('B');
    expect(parsed.questions[0].topic).toBe('Physics');
    expect(parsed.questions[0].explanation).toContain('Isaac Newton');

    expect(parsed.questions[1].options.map((o) => o.label)).toEqual(['A', 'B', 'C', 'D']);
    expect(parsed.questions[1].correctOptionId).toBe('C');
    expect(parsed.questions[2].correctOptionId).toBe('B');
  });

  it('parses single-line multi-option blocks and trailing key without guessing missing answers', () => {
    const input = `
SECTION A – Colour of Ions
1. Cu2+ ion aqueous colour is:
(a) Green (b) Blue (c) Pink (d) Colourless

2. Zn2+ ion is colourless because:
(a) d10 configuration (b) radioactive (c) heavy (d) gas

3. Question with missing key:
(a) One (b) Two (c) Three (d) Four

Answer Key:
1-B, 2-A
`;
    const parsed = parseExamText(input);
    expect(parsed.questions).toHaveLength(3);
    expect(parsed.questions[0].options).toHaveLength(4);
    expect(parsed.questions[0].options[1].text).toBe('Blue');
    expect(parsed.questions[0].correctOptionId).toBe('B');
    expect(parsed.questions[0].topic).toBe('SECTION A – Colour of Ions');
    expect(parsed.questions[1].correctOptionId).toBe('A');

    // Never guesses Q3's answer
    expect(parsed.questions[2].correctOptionId).toBeNull();
    expect(parsed.questions[2].issues.some((i) => i.code === 'missing_answer')).toBe(true);
  });

  it('imports a 100-question batch and flags missing answers, duplicates, and malformed options', () => {
    const lines: string[] = [];
    for (let i = 1; i <= 100; i += 1) {
      if (i === 17) {
        // Missing answer
        lines.push(`Q17. Unique question number seventeen?`);
        lines.push(`A) Alpha\nB) Beta\nC) Gamma\nD) Delta\n`);
      } else if (i === 42) {
        // Duplicate of Q1
        lines.push(`Q42. Unique question number 1?`);
        lines.push(`A) Opt1\nB) Opt2\nC) Opt3\nD) Opt4\nAnswer: A\n`);
      } else if (i === 75) {
        // Malformed options (only 1 option)
        lines.push(`Q75. Unique question number seventy-five?`);
        lines.push(`A) Only one option\nAnswer: A\n`);
      } else if (i === 88) {
        // Invalid answer letter
        lines.push(`Q88. Unique question number eighty-eight?`);
        lines.push(`A) One\nB) Two\nC) Three\nD) Four\nAnswer: E\n`);
      } else {
        lines.push(`Q${i}. Unique question number ${i}?`);
        lines.push(`A) Option 1 for ${i}\nB) Option 2 for ${i}\nC) Option 3 for ${i}\nD) Option 4 for ${i}\nAnswer: B\nTopic: General\n`);
      }
    }

    const parsed = parseExamText(lines.join('\n'));
    expect(parsed.questions).toHaveLength(100);
    expect(parsed.questions[16].issues.some((x) => x.code === 'missing_answer')).toBe(true);
    expect(parsed.questions[16].correctOptionId).toBeNull();
    expect(parsed.questions[41].issues.some((x) => x.code === 'duplicate_question')).toBe(true);
    expect(parsed.questions[74].issues.some((x) => x.code === 'malformed_options')).toBe(true);
    expect(parsed.questions[87].issues.some((x) => x.code === 'invalid_answer_letter')).toBe(true);
    expect(parsed.summary.issueCount).toBe(4);
    expect(parsed.summary.validCount).toBe(97); // duplicate is a warning, the other 3 are blocking errors
  });

  it('parses real sample bilingual markdown papers in the workspace if present', () => {
    const geneticsPath = path.resolve(process.cwd(), 'sajal_academy_genetics_80_mcq.md');
    if (fs.existsSync(geneticsPath)) {
      const content = fs.readFileSync(geneticsPath, 'utf8');
      const parsed = parseExamText(content);
      expect(parsed.questions).toHaveLength(80);
      expect(parsed.summary.missingAnswerCount).toBe(0);
    }

    const historyPath = path.resolve(
      process.cwd(),
      'modern_indian_history_70_questions_answers.md'
    );
    if (fs.existsSync(historyPath)) {
      const content = fs.readFileSync(historyPath, 'utf8');
      const parsed = parseExamText(content);
      expect(parsed.questions).toHaveLength(70);
      expect(parsed.summary.missingAnswerCount).toBe(0);
    }
  });
});
