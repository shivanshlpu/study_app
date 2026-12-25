import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SqlJsMemoryDriver } from '../db/nodeSqlJsDriver';
import { runMigrations } from '../db/migrations';
import { createRepositories, type AppDatabase } from '../db/database';
import { parseExamText } from '../engine/parser/textParser';
import { matchAnswerKeyToQuestions } from '../engine/parser/keyParser';
import { buildWrongAndSkippedQuestions, selectQuestionsByTopics } from '../engine/testGenerator';

describe('SQLite repositories, snapshots, crash recovery, and backups', () => {
  let driver: SqlJsMemoryDriver;
  let db: AppDatabase;

  beforeEach(async () => {
    driver = await SqlJsMemoryDriver.create();
    await runMigrations(driver);
    db = createRepositories(driver);
  });

  afterEach(async () => {
    await driver.close();
  });

  it('preserves attempt snapshots immutably when source exam is edited or deleted', async () => {
    const parsed = parseExamText(`
Q1. Original Question?
A) Alpha
B) Beta
C) Gamma
D) Delta
Answer: B
Topic: Physics
`);

    const examId = await db.exams.saveImportedExam({
      title: 'Original Physics Test',
      sourceType: 'paste',
      draftQuestions: parsed.questions,
    });

    const details = await db.exams.getExamWithDetails(examId);
    expect(details).not.toBeNull();

    const started = await db.attempts.startAttempt({
      examId,
      examTitle: details!.exam.title,
      questions: details!.questions,
      sections: details!.sections,
      config: {
        mode: 'exam',
        instantFeedback: false,
        shuffleQuestions: false,
        shuffleOptions: false,
        marksCorrect: 4,
        marksWrong: 1,
        timingMode: 'total',
        totalTimeLimitSec: 600,
        sectionTimeLimits: {},
        maxFocusExits: 3,
      },
      nowMs: 1_000_000,
    });

    await db.attempts.saveAnswer({
      attemptId: started.attempt.id,
      attemptQuestionId: started.questions[0].id,
      selectedOptionId: 'B',
      isLocked: false,
      nowMs: 1_005_000,
    });
    await db.attempts.finalizeAttempt(started.attempt.id, 'completed', 1_010_000);

    // Now edit and then delete the source exam
    const editedQ = {
      ...details!.questions[0],
      questionText: 'Completely Changed Question?',
      correctOptionId: 'A',
    };
    await db.exams.updateQuestion(editedQ);
    await db.exams.deleteExam(examId);

    // Historical attempt snapshot must stay completely intact
    const historical = await db.attempts.getAttemptBundle(started.attempt.id);
    expect(historical).not.toBeNull();
    expect(historical!.attempt.score).toBe(4);
    expect(historical!.questions[0].questionText).toBe('Original Question?');
    expect(historical!.questions[0].correctOptionId).toBe('B');
  });

  it('recovers in-progress answers, marked questions, and timestamps after simulated crash', async () => {
    const parsed = parseExamText(`
Q1. First?
A) One
B) Two
Answer: A

Q2. Second?
A) Three
B) Four
Answer: B
`);

    const examId = await db.exams.saveImportedExam({
      title: 'Crash Test',
      sourceType: 'paste',
      draftQuestions: parsed.questions,
    });
    const details = await db.exams.getExamWithDetails(examId);

    const started = await db.attempts.startAttempt({
      examId,
      examTitle: details!.exam.title,
      questions: details!.questions,
      sections: details!.sections,
      config: {
        mode: 'exam',
        instantFeedback: false,
        shuffleQuestions: false,
        shuffleOptions: false,
        marksCorrect: 1,
        marksWrong: 0.25,
        timingMode: 'total',
        totalTimeLimitSec: 900,
        sectionTimeLimits: {},
        maxFocusExits: 2,
      },
      nowMs: 2_000_000,
    });

    await db.attempts.saveAnswer({
      attemptId: started.attempt.id,
      attemptQuestionId: started.questions[0].id,
      selectedOptionId: 'A',
      isLocked: false,
      nowMs: 2_010_000,
    });
    await db.attempts.toggleMarkForReview({
      attemptId: started.attempt.id,
      attemptQuestionId: started.questions[1].id,
      marked: true,
      nowMs: 2_015_000,
    });

    // Simulate app reload reading from SQLite
    const pending = await db.attempts.getInProgressAttempt();
    expect(pending).not.toBeNull();
    const bundle = await db.attempts.getAttemptBundle(pending!.id);
    expect(bundle!.attempt.startedAt).toBe(2_000_000);
    expect(bundle!.answers[0].selectedOptionId).toBe('A');
    expect(bundle!.answers[1].isMarkedForReview).toBe(true);
  });

  it('builds topic subsets, wrong/skipped reattempts, dashboard summaries, and backup round-trips', async () => {
    const parsed = parseExamText(`
Q1. Bio Q1?
A) X
B) Y
Answer: A
Topic: Biology

Q2. Phys Q1?
A) X
B) Y
Answer: B
Topic: Physics

Q3. Bio Q2?
A) X
B) Y
Answer: A
Topic: Biology
`);

    const examId = await db.exams.saveImportedExam({
      title: 'Mixed Bank',
      sourceType: 'paste',
      draftQuestions: parsed.questions,
    });
    const details = await db.exams.getExamWithDetails(examId);

    const bioOnly = selectQuestionsByTopics(
      details!.questions,
      ['Biology'],
      10,
      new Map()
    );
    expect(bioOnly).toHaveLength(2);

    const att = await db.attempts.startAttempt({
      examId,
      examTitle: details!.exam.title,
      questions: details!.questions,
      sections: details!.sections,
      config: {
        mode: 'practice',
        instantFeedback: true,
        shuffleQuestions: false,
        shuffleOptions: false,
        marksCorrect: 1,
        marksWrong: 0.25,
        timingMode: 'untimed',
        totalTimeLimitSec: null,
        sectionTimeLimits: {},
        maxFocusExits: null,
      },
      nowMs: 3_000_000,
    });

    // Q1 correct, Q2 wrong, Q3 skipped
    await db.attempts.saveAnswer({
      attemptId: att.attempt.id,
      attemptQuestionId: att.questions[0].id,
      selectedOptionId: 'A',
      isLocked: true,
      nowMs: 3_005_000,
    });
    await db.attempts.saveAnswer({
      attemptId: att.attempt.id,
      attemptQuestionId: att.questions[1].id,
      selectedOptionId: 'A',
      isLocked: true,
      nowMs: 3_010_000,
    });
    const finished = await db.attempts.finalizeAttempt(att.attempt.id, 'completed', 3_020_000);

    const retryQs = buildWrongAndSkippedQuestions(finished!.questions, finished!.answers);
    expect(retryQs.map((q) => q.questionText)).toEqual(['Phys Q1?', 'Bio Q2?']);

    const dash = await db.dashboard.getDashboardSummary();
    expect(dash.totalCompletedAttempts).toBe(1);
    expect(dash.weakTopics.some((t) => t.topic === 'Physics')).toBe(true);
    expect(dash.strongTopics.some((t) => t.topic === 'Biology')).toBe(true);

    const backup = await db.backup.exportBackup();
    const wipeRes = await db.backup.importBackup(backup, 'replace');
    expect(wipeRes.examsCount).toBe(1);
    expect(wipeRes.attemptsCount).toBe(1);

    const afterRestoreDash = await db.dashboard.getDashboardSummary();
    expect(afterRestoreDash.totalCompletedAttempts).toBe(1);
  });

  it('saves questions without answers first and applies a matching answer key later in SQLite', async () => {
    const questionsOnly = parseExamText(`
1. SI unit of Force?
A) Joule
B) Newton
C) Watt
D) Pascal

2. Chemical symbol of Sodium?
A) S
B) Na
C) So
D) K
`);
    expect(questionsOnly.summary.missingAnswerCount).toBe(2);

    const examId = await db.exams.saveImportedExam({
      title: 'Delayed Key Paper',
      sourceType: 'paste',
      draftQuestions: questionsOnly.questions,
    });

    const summariesBefore = await db.exams.listExamSummaries();
    expect(summariesBefore[0].incompleteCount).toBe(2);

    const savedBefore = await db.exams.getExamWithDetails(examId);
    const match = matchAnswerKeyToQuestions(savedBefore!.questions, '1-B\n2-B');
    expect(match.updates).toHaveLength(2);

    await db.exams.applyCorrectAnswers(
      examId,
      match.updates.map((u) => ({
        questionId: u.questionKey,
        correctOptionId: u.correctOptionId,
      }))
    );

    const summariesAfter = await db.exams.listExamSummaries();
    expect(summariesAfter[0].incompleteCount).toBe(0);

    const savedAfter = await db.exams.getExamWithDetails(examId);
    expect(savedAfter!.questions[0].correctOptionId).toBe('B');
    expect(savedAfter!.questions[1].correctOptionId).toBe('B');
  });

  it('batches inserts via executeSet and computes incompleteCount accurately in SQL', async () => {
    const executeSetCalls: number[] = [];
    const origExecuteSet = driver.executeSet.bind(driver);
    driver.executeSet = async (stmts) => {
      executeSetCalls.push(stmts.length);
      return origExecuteSet(stmts);
    };

    const parsed = parseExamText(`
Q1. Valid question?
A) Alpha
B) Beta
Answer: A
Topic: Physics

Q2. Missing answer?
A) One
B) Two
Topic: Physics

Q3. Only one option?
A) Solo
Answer: A
Topic: Chemistry
`);

    const examId = await db.exams.saveImportedExam({
      title: 'Completeness Check',
      sourceType: 'paste',
      draftQuestions: parsed.questions,
    });

    expect(executeSetCalls.length).toBeGreaterThanOrEqual(1);
    const summaries = await db.exams.listExamSummaries();
    const summary = summaries.find((s) => s.id === examId);
    expect(summary).toBeDefined();
    expect(summary!.questionCount).toBe(3);
    expect(summary!.incompleteCount).toBe(2);
    expect(summary!.topics.sort()).toEqual(['Chemistry', 'Physics']);
  });
});
