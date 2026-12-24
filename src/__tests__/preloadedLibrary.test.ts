import { describe, expect, it } from 'vitest';
import { PRELOADED_EXAMS } from '../data/preloadedExams';
import { STUDY_NOTES } from '../data/studyNotes';
import { parseExamText } from '../engine/parser/textParser';
import { SqlJsMemoryDriver } from '../db/nodeSqlJsDriver';
import { runMigrations } from '../db/migrations';
import { createRepositories } from '../db/database';
import { seedSampleExamIfNeeded } from '../services/sampleExam';

const EXPECTED_COUNTS = [
  50, 50, 100, 80, 80, 100, 51, 100, 100, 100, 50, 30, 10, 100, 100, 70, 40, 40,
];

describe('preloaded markdown banks and database library seeding', () => {
  it('parses all 18 preloaded markdown banks with exact counts and zero errors or garbled Hindi', () => {
    expect(PRELOADED_EXAMS).toHaveLength(18);

    let totalQuestions = 0;
    PRELOADED_EXAMS.forEach((bank, idx) => {
      const result = parseExamText(bank.rawMarkdown, {
        defaultTopic: bank.defaultTopic,
      });
      expect(
        result.questions.length,
        `${bank.sourceFilename} expected ${EXPECTED_COUNTS[idx]} questions`
      ).toBe(EXPECTED_COUNTS[idx]);
      const badMissing = result.questions.filter((q) =>
        q.issues.some((i) => i.code === 'missing_answer' || i.code === 'invalid_answer_letter')
      );
      expect(
        result.summary.missingAnswerCount,
        `${bank.sourceFilename} missing answers: ${badMissing
          .map((q) => `Q${q.sourceNumber}`)
          .join(', ')}`
      ).toBe(0);
      expect(
        result.summary.malformedOptionsCount,
        `${bank.sourceFilename} malformed options`
      ).toBe(0);

      const garbled = result.questions.filter((q) =>
        q.issues.some((iss) => iss.code === 'garbled_unicode')
      );
      expect(garbled, `${bank.sourceFilename} garbled unicode`).toHaveLength(0);

      totalQuestions += result.questions.length;
    });

    expect(totalQuestions).toBe(1251);
  });

  it('seeds all 18 topic banks plus starter mock cleanly in SQLite and persists attempt language', async () => {
    const driver = await SqlJsMemoryDriver.create();
    try {
      await runMigrations(driver);
      const db = createRepositories(driver);

      await seedSampleExamIfNeeded(db.exams, db.settings);
      const summaries = await db.exams.listExamSummaries();
      expect(summaries).toHaveLength(19);

      const totalLoadedQs = summaries.reduce((sum, s) => sum + s.questionCount, 0);
      expect(totalLoadedQs).toBe(1261);

      const eco = await db.exams.getExamWithDetails('lib_01_ecosystem_mock_1');
      expect(eco).not.toBeNull();
      expect(eco!.exam.subject).toBe('Biology');
      expect(eco!.exam.languageTag).toBe('bilingual');
      expect(eco!.questions).toHaveLength(50);

      const eng = await db.exams.getExamWithDetails('lib_18_english_degrees_of_comparison');
      expect(eng).not.toBeNull();
      expect(eng!.exam.subject).toBe('English');
      expect(eng!.sections).toHaveLength(3);
      expect(eng!.questions).toHaveLength(40);

      // Start attempt with Hindi selected and toggle to English mid-test
      const attempt = await db.attempts.startAttempt({
        examId: eco!.exam.id,
        examTitle: eco!.exam.title,
        questions: eco!.questions,
        sections: eco!.sections,
        config: {
          mode: 'practice',
          instantFeedback: true,
          shuffleQuestions: false,
          shuffleOptions: false,
          language: 'hi',
          marksCorrect: 1,
          marksWrong: 0.25,
          timingMode: 'total',
          totalTimeLimitSec: 2700,
          sectionTimeLimits: {},
          maxFocusExits: null,
        },
        nowMs: 1_000_000,
      });

      expect(attempt.attempt.language).toBe('hi');
      await db.attempts.updateLanguage(attempt.attempt.id, 'en');
      const reloaded = await db.attempts.getAttemptBundle(attempt.attempt.id);
      expect(reloaded!.attempt.language).toBe('en');

      // Re-running seed should remain idempotent (still 19 exams)
      await seedSampleExamIfNeeded(db.exams, db.settings);
      const afterSecondBoot = await db.exams.listExamSummaries();
      expect(afterSecondBoot).toHaveLength(19);
    } finally {
      await driver.close();
    }
  });

  it('parses all 9 MP BSc Nursing & NCERT study notes guides cleanly', () => {
    expect(STUDY_NOTES).toHaveLength(9);

    const byId = new Map(STUDY_NOTES.map((n) => [n.id, n]));
    expect(byId.get('note_04_mp_bsc_nursing_syllabus')?.sections).toHaveLength(6);
    expect(byId.get('note_05_physics_unit_notes_and_formulas')?.sections).toHaveLength(14);
    expect(byId.get('note_06_chemistry_unit_notes_and_formulas')?.sections).toHaveLength(10);
    expect(byId.get('note_07_biology_unit_short_notes')?.sections).toHaveLength(10);
    expect(byId.get('note_08_english_unit_short_notes')?.sections).toHaveLength(7);
    expect(byId.get('note_09_gk_and_mp_nursing_notes')?.sections).toHaveLength(6);

    const physicsPoints = byId
      .get('note_05_physics_unit_notes_and_formulas')!
      .sections.flatMap((s) => s.points.map((p) => p.text));
    const physicsFormulaRows = physicsPoints
      .flatMap((t) => t.split('\n'))
      .filter((l) => l.startsWith('= '));
    expect(physicsFormulaRows.length).toBeGreaterThanOrEqual(175);

    const physicsText = physicsPoints.join('\n');
    expect(physicsText).toContain('v_e = √(2 G M / R)');
    expect(physicsText).toContain('1 / f = 1 / v + 1 / u');
    expect(physicsText).toContain('f₀ = 1 / [ 2π √(L C) ]');

    const chemPoints = byId
      .get('note_06_chemistry_unit_notes_and_formulas')!
      .sections.flatMap((s) => s.points.map((p) => p.text));
    const chemFormulaRows = chemPoints
      .flatMap((t) => t.split('\n'))
      .filter((l) => l.startsWith('= '));
    expect(chemFormulaRows.length).toBeGreaterThanOrEqual(90);

    const chemText = chemPoints.join('\n');
    expect(chemText).toContain('E_cell = E°_cell − (0.0591 / n) log₁₀ Q');
    expect(chemText).toContain('t₁/₂ = 0.693 / k');
    expect(chemText).toContain('P V = n R T');

    const examIds = new Set(PRELOADED_EXAMS.map((e) => e.id));
    for (const note of STUDY_NOTES) {
      expect(note.sections.length).toBeGreaterThan(0);
      expect(note.totalPoints).toBeGreaterThan(0);
      if (note.relatedExamId) {
        expect(examIds.has(note.relatedExamId)).toBe(true);
      }
      for (const sec of note.sections) {
        for (const pt of sec.points) {
          expect(pt.text.length).toBeGreaterThan(5);
          expect(pt.text).not.toMatch(/[\uFFFDɟɠɤɡɢɮ]/);
          expect(pt.text).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
          const codeTokens = pt.text.match(/`[^`]+`/g) ?? [];
          for (const tok of codeTokens) {
            expect(tok).not.toContain('**');
          }
          for (const line of pt.text.split('\n')) {
            if (line.startsWith('= ')) {
              expect(line).not.toContain('**');
              expect(line).not.toContain('`');
            }
          }
        }
      }
    }
  });
});
