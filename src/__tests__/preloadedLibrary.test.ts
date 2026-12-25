import { describe, expect, it } from 'vitest';
import { PRELOADED_EXAMS } from '../data/preloadedExams';
import { STUDY_NOTES } from '../data/studyNotes';
import { parseExamText } from '../engine/parser/textParser';
import { SqlJsMemoryDriver } from '../db/nodeSqlJsDriver';
import { runMigrations } from '../db/migrations';
import { createRepositories } from '../db/database';
import { seedSampleExamIfNeeded } from '../services/sampleExam';

import { extractLanguageText } from '../utils/bilingual';

const EXPECTED_COUNT_BY_FILE: Record<string, number> = {
  '01_biology_ecosystem_mock_1_50mcq.md': 50,
  '02_biology_ecosystem_mock_2_50mcq.md': 50,
  '03_biology_ecosystem_complete_100mcq.md': 100,
  '04_biology_principles_of_inheritance_80mcq.md': 80,
  '05_biology_genetics_sajal_80mcq.md': 80,
  '06_biology_molecular_basis_inheritance_100mcq.md': 100,
  '07_biology_human_health_disease_50mcq.md': 51,
  '08_chemistry_d_f_block_hindi_set1_100mcq.md': 100,
  '09_chemistry_d_f_block_hindi_set2_100mcq.md': 100,
  '10_chemistry_d_f_block_yash_sir_100mcq.md': 100,
  '11_chemistry_d_block_worksheet_50mcq.md': 50,
  '12_chemistry_coordination_isomerism_30mcq.md': 30,
  '13_chemistry_inductive_electromeric_10mcq.md': 10,
  '14_chemistry_aldehydes_ketones_acids_100mcq.md': 100,
  '15_chemistry_amines_ncert_100mcq.md': 100,
  '16_history_modern_india_70mcq.md': 70,
  '17_biology_human_health_diseases_ncert_40mcq.md': 40,
  '18_english_degrees_of_comparison_40mcq.md': 40,
  '19_chemistry_alcohols_phenols_ethers_100mcq.md': 100,
  '20_biology_genetics_ncert_50mcq.md': 50,
  '21_chemistry_solutions_ncert_100mcq.md': 100,
  '22_chemistry_polymers_100mcq.md': 100,
  '23_chemistry_biomolecules_100mcq.md': 100,
  '24_chemistry_coordination_compounds_100mcq.md': 100,
  '25_chemistry_d_f_block_50mcq.md': 50,
  '26_chemistry_haloalkanes_haloarenes_50mcq.md': 50,
  '27_chemistry_coordination_isomerism_20mcq.md': 20,
  '28_biology_molecular_basis_inheritance_60mcq.md': 60,
  '29_biology_molecular_basis_competitive_41mcq.md': 41,
  '30_chemistry_haloalkanes_haloarenes_set2_49mcq.md': 49,
  '31_lucent_01_advent_of_europeans_94mcq.md': 94,
  '32_lucent_02_medieval_india_misc_30mcq.md': 30,
  '33_lucent_03_expansion_of_british_power_171mcq.md': 171,
  '34_lucent_04_economic_impact_british_rule_90mcq.md': 90,
  '35_lucent_05_socio_religious_movements_109mcq.md': 109,
  '36_lucent_06_caste_tribal_peasant_labour_100mcq.md': 100,
  '37_lucent_07_revolt_of_1857_76mcq.md': 76,
  '38_lucent_08_moderate_phase_1885_1905_71mcq.md': 71,
  '39_lucent_09_extremist_phase_1905_1917_91mcq.md': 91,
  '40_lucent_10_gandhian_era_1917_1947_172mcq.md': 172,
  '41_lucent_11_modern_india_misc_108mcq.md': 108,
  '42_pnst_2025_24jun_s1_100mcq.md': 100,
  '43_pnst_2025_24jun_s2_100mcq.md': 100,
  '44_pnst_2025_25jun_s1_100mcq.md': 100,
  '45_pnst_2025_25jun_s2_100mcq.md': 100,
  '46_pnst_2025_26jun_s1_100mcq.md': 100,
  '47_pnst_2025_26jun_s2_100mcq.md': 100,
  '48_pnst_2025_27jun_s1_100mcq.md': 100,
  '49_pnst_2025_27jun_s2_100mcq.md': 100,
};

describe('preloaded markdown banks and database library seeding', () => {
  it('parses all 49 preloaded markdown banks with exact counts and zero errors or garbled Hindi', () => {
    expect(PRELOADED_EXAMS).toHaveLength(49);

    let totalQuestions = 0;
    PRELOADED_EXAMS.forEach((bank) => {
      const expected = EXPECTED_COUNT_BY_FILE[bank.sourceFilename];
      expect(expected, `missing expected count for ${bank.sourceFilename}`).toBeDefined();

      const result = parseExamText(bank.rawMarkdown, {
        defaultTopic: bank.defaultTopic,
      });
      expect(
        result.questions.length,
        `${bank.sourceFilename} expected ${expected} questions`
      ).toBe(expected);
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

      // Verify EN/HI separation and no Science exam is English-only
      if (bank.subject !== 'English') {
        expect(bank.languageTag).not.toBe('en');
        expect(bank.languageTag).not.toBe('hinglish');
      }
      if (bank.languageTag === 'bilingual') {
        for (const q of result.questions) {
          const enQ = extractLanguageText(q.questionText, 'en');
          expect(enQ, `${bank.sourceFilename} Q${q.sourceNumber} EN stem`).not.toMatch(/[\u0900-\u097F]/);
          if (!(bank.subject === 'PYQ' && q.topic === 'General English')) {
            const hiQ = extractLanguageText(q.questionText, 'hi');
            expect(hiQ, `${bank.sourceFilename} Q${q.sourceNumber} HI stem`).toMatch(/[\u0900-\u097F]/);
          }
        }
      }
      if (bank.subject === 'PYQ') {
        expect(result.detectedSections, `${bank.sourceFilename} sections`).toHaveLength(5);
      }

      totalQuestions += result.questions.length;
    });

    expect(totalQuestions).toBe(3983);
  });

  it('seeds all 49 topic banks plus starter mock cleanly in SQLite and persists attempt language', async () => {
    const driver = await SqlJsMemoryDriver.create();
    try {
      await runMigrations(driver);
      const db = createRepositories(driver);

      await seedSampleExamIfNeeded(db.exams, db.settings);
      const summaries = await db.exams.listExamSummaries();
      expect(summaries).toHaveLength(50);

      const totalLoadedQs = summaries.reduce((sum, s) => sum + s.questionCount, 0);
      expect(totalLoadedQs).toBe(3993);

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

      const sol = await db.exams.getExamWithDetails('lib_21_solutions_ncert');
      expect(sol).not.toBeNull();
      expect(sol!.exam.subject).toBe('Chemistry');
      expect(sol!.questions).toHaveLength(100);

      const molBilingual = await db.exams.getExamWithDetails('lib_29_molecular_basis_competitive');
      expect(molBilingual).not.toBeNull();
      expect(molBilingual!.exam.subject).toBe('Biology');
      expect(molBilingual!.exam.languageTag).toBe('bilingual');
      expect(molBilingual!.questions).toHaveLength(41);

      const starter = await db.exams.getExamWithDetails('lib_00_quick_starter_10mcq');
      expect(starter).not.toBeNull();
      expect(starter!.exam.languageTag).toBe('bilingual');
      expect(starter!.questions).toHaveLength(10);
      expect(extractLanguageText(starter!.questions[0].questionText, 'hi')).toMatch(/[\u0900-\u097F]/);

      const dBlockWorksheet = await db.exams.getExamWithDetails('lib_11_d_block_worksheet');
      expect(dBlockWorksheet!.exam.languageTag).toBe('bilingual');
      expect(extractLanguageText(dBlockWorksheet!.questions[0].questionText, 'hi')).toMatch(/[\u0900-\u097F]/);

      const healthMock = await db.exams.getExamWithDetails('lib_17_human_health_diseases_ncert');
      expect(healthMock!.exam.languageTag).toBe('bilingual');
      expect(extractLanguageText(healthMock!.questions[0].questionText, 'hi')).toMatch(/[\u0900-\u097F]/);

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

      // Re-running seed should remain idempotent (still 50 exams)
      await seedSampleExamIfNeeded(db.exams, db.settings);
      const afterSecondBoot = await db.exams.listExamSummaries();
      expect(afterSecondBoot).toHaveLength(50);

      // Incremental upgrade from v1.1 ('6') skips already-present exams and inserts only missing ones
      await db.exams.deleteExam('lib_49_pnst_2025_27jun_s2');
      await db.settings.set('preloaded_library_version', '6');
      const saveSpy = db.exams.saveImportedBatch.bind(db.exams);
      let batchLen = 0;
      db.exams.saveImportedBatch = async (inputs) => {
        batchLen = inputs.length;
        return saveSpy(inputs);
      };
      await seedSampleExamIfNeeded(db.exams, db.settings);
      expect(batchLen).toBe(1);
      expect(await db.exams.listExamSummaries()).toHaveLength(50);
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
    expect(byId.get('note_09_gk_and_mp_nursing_notes')?.sections).toHaveLength(8);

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
      expect(note.medium).toBe('Bilingual');
      expect(note.titleHi.length).toBeGreaterThan(5);
      expect(note.subtitleHi.length).toBeGreaterThan(5);
      expect(/[\u0900-\u097F]/.test(note.titleHi)).toBe(true);

      expect(note.sections.length).toBeGreaterThan(0);
      expect(note.sectionsHi).toHaveLength(note.sections.length);
      expect(note.totalPoints).toBeGreaterThan(0);
      if (note.relatedExamId) {
        expect(examIds.has(note.relatedExamId)).toBe(true);
      }

      note.sections.forEach((sec, sIdx) => {
        const secHi = note.sectionsHi[sIdx];
        expect(secHi.points).toHaveLength(sec.points.length);
        expect(/[\u0900-\u097F]/.test(secHi.title)).toBe(true);

        sec.points.forEach((pt, pIdx) => {
          const ptHi = secHi.points[pIdx];
          for (const checkPt of [pt, ptHi]) {
            expect(checkPt.text.length).toBeGreaterThan(5);
            expect(checkPt.text).not.toMatch(/[\uFFFDɟɠɤɡɢɮ]/);
            expect(checkPt.text).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
            const codeTokens = checkPt.text.match(/`[^`]+`/g) ?? [];
            for (const tok of codeTokens) {
              expect(tok).not.toContain('**');
            }
            for (const line of checkPt.text.split('\n')) {
              if (line.startsWith('= ')) {
                expect(line).not.toContain('**');
                expect(line).not.toContain('`');
              }
            }
          }
          expect(/[\u0900-\u097F]/.test(ptHi.text)).toBe(true);
        });
      });
    }
  });
});
