import type { SqlDriver } from '../sqlDriver';
import type {
  Attempt,
  AttemptAnswer,
  AttemptBundle,
  AttemptQuestionSnapshot,
  AttemptStatus,
  ExamLanguage,
  ExamStartConfig,
  OptionItem,
  Question,
  SectionTimerState,
} from '../../types/domain';
import { createId } from '../../utils/id';
import { buildQuestionSnapshots } from '../../engine/testGenerator';
import { scoreAttempt } from '../../engine/scoring';
import { computeQuestionTimeDelta } from '../../engine/timer';

interface AttemptRow {
  id: string;
  exam_id: string | null;
  exam_title_snapshot: string;
  mode: 'exam' | 'practice';
  instant_feedback: number;
  shuffle_questions: number;
  shuffle_options: number;
  marks_correct: number;
  marks_wrong: number;
  timing_mode: 'total' | 'section' | 'untimed';
  total_time_limit_sec: number | null;
  language?: ExamLanguage;
  section_timer_state_json: string | null;
  current_section_index: number;
  max_focus_exits: number | null;
  status: AttemptStatus;
  started_at: number;
  last_active_at: number;
  ended_at: number | null;
  elapsed_paused_ms: number;
  pause_started_at: number | null;
  current_question_index: number;
  active_question_id: string | null;
  question_entered_at: number | null;
  focus_exit_count: number;
  score: number | null;
  max_score: number | null;
  negative_marks_lost: number | null;
  correct_count: number | null;
  wrong_count: number | null;
  skipped_count: number | null;
  accuracy_pct: number | null;
  total_duration_ms: number | null;
  parent_attempt_id: string | null;
}

interface AttemptQuestionRow {
  id: string;
  attempt_id: string;
  source_question_id: string | null;
  order_index: number;
  section_id: string | null;
  section_title: string | null;
  topic: string | null;
  question_text: string;
  options_json: string;
  correct_option_id: string;
  explanation: string | null;
  asset_id: string | null;
}

interface AttemptAnswerRow {
  attempt_id: string;
  attempt_question_id: string;
  selected_option_id: string | null;
  is_marked_for_review: number;
  is_visited: number;
  is_locked: number;
  time_spent_ms: number;
  answered_at: number | null;
}

interface FocusEventRow {
  id: string;
  attempt_id: string;
  event_type: 'background' | 'return' | 'auto_submit';
  occurred_at: number;
  duration_away_ms: number | null;
}

function mapAttempt(r: AttemptRow): Attempt {
  let sectionTimers: SectionTimerState[] = [];
  if (r.section_timer_state_json) {
    try {
      sectionTimers = JSON.parse(r.section_timer_state_json) as SectionTimerState[];
    } catch {
      sectionTimers = [];
    }
  }
  return {
    id: r.id,
    examId: r.exam_id,
    examTitleSnapshot: r.exam_title_snapshot,
    mode: r.mode,
    instantFeedback: r.instant_feedback === 1,
    shuffleQuestions: r.shuffle_questions === 1,
    shuffleOptions: r.shuffle_options === 1,
    marksCorrect: r.marks_correct,
    marksWrong: r.marks_wrong,
    timingMode: r.timing_mode,
    totalTimeLimitSec: r.total_time_limit_sec,
    language: r.language ?? 'bilingual',
    sectionTimers,
    currentSectionIndex: r.current_section_index,
    maxFocusExits: r.max_focus_exits,
    status: r.status,
    startedAt: r.started_at,
    lastActiveAt: r.last_active_at,
    endedAt: r.ended_at,
    elapsedPausedMs: r.elapsed_paused_ms,
    pauseStartedAt: r.pause_started_at,
    currentQuestionIndex: r.current_question_index,
    activeQuestionId: r.active_question_id,
    questionEnteredAt: r.question_entered_at,
    focusExitCount: r.focus_exit_count,
    score: r.score,
    maxScore: r.max_score,
    negativeMarksLost: r.negative_marks_lost,
    correctCount: r.correct_count,
    wrongCount: r.wrong_count,
    skippedCount: r.skipped_count,
    accuracyPct: r.accuracy_pct,
    totalDurationMs: r.total_duration_ms,
    parentAttemptId: r.parent_attempt_id,
  };
}

function mapAttemptQuestion(r: AttemptQuestionRow): AttemptQuestionSnapshot {
  let options: OptionItem[] = [];
  try {
    options = JSON.parse(r.options_json) as OptionItem[];
  } catch {
    options = [];
  }
  return {
    id: r.id,
    attemptId: r.attempt_id,
    sourceQuestionId: r.source_question_id,
    orderIndex: r.order_index,
    sectionId: r.section_id,
    sectionTitle: r.section_title,
    topic: r.topic,
    questionText: r.question_text,
    options,
    correctOptionId: r.correct_option_id,
    explanation: r.explanation,
    assetId: r.asset_id,
  };
}

function mapAnswer(r: AttemptAnswerRow): AttemptAnswer {
  return {
    attemptId: r.attempt_id,
    attemptQuestionId: r.attempt_question_id,
    selectedOptionId: r.selected_option_id,
    isMarkedForReview: r.is_marked_for_review === 1,
    isVisited: r.is_visited === 1,
    isLocked: r.is_locked === 1,
    timeSpentMs: r.time_spent_ms,
    answeredAt: r.answered_at,
  };
}

export class AttemptRepository {
  constructor(private readonly driver: SqlDriver) {}

  async startAttempt(params: {
    examId: string | null;
    examTitle: string;
    questions: Question[];
    sections: Array<{ id: string; title: string; sortOrder: number }>;
    config: ExamStartConfig;
    nowMs?: number;
    rng?: () => number;
  }): Promise<AttemptBundle> {
    const now = params.nowMs ?? Date.now();
    const attemptId = createId('att');

    const validQuestions = params.questions.filter(
      (q) => q.correctOptionId && q.options.length >= 2
    );
    if (validQuestions.length === 0) {
      throw new Error('No complete questions with valid answers are available to start.');
    }

    const filteredQuestions = params.config.questionIdsFilter?.length
      ? validQuestions.filter((q) => params.config.questionIdsFilter?.includes(q.id))
      : validQuestions;

    const sectionTitlesById = new Map(params.sections.map((s) => [s.id, s.title]));

    const snapshots = buildQuestionSnapshots({
      attemptId,
      questions: filteredQuestions,
      sectionTitlesById,
      shuffleQuestions: params.config.shuffleQuestions,
      shuffleOptions: params.config.shuffleOptions,
      rng: params.rng,
    });

    // Build section timers if timingMode === 'section'
    let sectionTimers: SectionTimerState[] = [];
    if (params.config.timingMode === 'section') {
      const seenSections = new Map<string, string>();
      for (const snap of snapshots) {
        const sid = snap.sectionId ?? 'general';
        const stitle = snap.sectionTitle ?? 'General';
        if (!seenSections.has(sid)) {
          seenSections.set(sid, stitle);
        }
      }
      sectionTimers = Array.from(seenSections.entries()).map(([sid, title], idx) => ({
        sectionId: sid,
        title,
        timeLimitSec: Math.max(60, params.config.sectionTimeLimits[sid] ?? 900),
        startedAtMs: idx === 0 ? now : null,
        elapsedBeforePauseMs: 0,
        locked: false,
      }));
    }

    const instantFeedback =
      params.config.mode === 'practice' ? params.config.instantFeedback : false;
    const maxFocusExits =
      params.config.mode === 'exam' ? params.config.maxFocusExits : null;
    const firstQId = snapshots[0]?.id ?? null;

    const attempt: Attempt = {
      id: attemptId,
      examId: params.examId,
      examTitleSnapshot: params.config.titleOverride?.trim() || params.examTitle,
      mode: params.config.mode,
      instantFeedback,
      shuffleQuestions: params.config.shuffleQuestions,
      shuffleOptions: params.config.shuffleOptions,
      marksCorrect: params.config.marksCorrect,
      marksWrong: params.config.marksWrong,
      timingMode: params.config.timingMode,
      totalTimeLimitSec:
        params.config.timingMode === 'total' ? params.config.totalTimeLimitSec : null,
      language: params.config.language ?? 'bilingual',
      sectionTimers,
      currentSectionIndex: 0,
      maxFocusExits,
      status: 'in_progress',
      startedAt: now,
      lastActiveAt: now,
      endedAt: null,
      elapsedPausedMs: 0,
      pauseStartedAt: null,
      currentQuestionIndex: 0,
      activeQuestionId: firstQId,
      questionEnteredAt: firstQId ? now : null,
      focusExitCount: 0,
      score: null,
      maxScore: null,
      negativeMarksLost: null,
      correctCount: null,
      wrongCount: null,
      skippedCount: null,
      accuracyPct: null,
      totalDurationMs: null,
      parentAttemptId: params.config.parentAttemptId ?? null,
    };

    const answers: AttemptAnswer[] = snapshots.map((snap, idx) => ({
      attemptId,
      attemptQuestionId: snap.id,
      selectedOptionId: null,
      isMarkedForReview: false,
      isVisited: idx === 0,
      isLocked: false,
      timeSpentMs: 0,
      answeredAt: null,
    }));

    await this.driver.transaction(async () => {
      await this.driver.run(
        `INSERT INTO attempts (
          id, exam_id, exam_title_snapshot, mode, instant_feedback,
          shuffle_questions, shuffle_options, marks_correct, marks_wrong,
          timing_mode, total_time_limit_sec, language, section_timer_state_json,
          current_section_index, max_focus_exits, status, started_at,
          last_active_at, ended_at, elapsed_paused_ms, pause_started_at,
          current_question_index, active_question_id, question_entered_at,
          focus_exit_count, parent_attempt_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          attempt.id,
          attempt.examId,
          attempt.examTitleSnapshot,
          attempt.mode,
          attempt.instantFeedback ? 1 : 0,
          attempt.shuffleQuestions ? 1 : 0,
          attempt.shuffleOptions ? 1 : 0,
          attempt.marksCorrect,
          attempt.marksWrong,
          attempt.timingMode,
          attempt.totalTimeLimitSec,
          attempt.language,
          JSON.stringify(attempt.sectionTimers),
          attempt.currentSectionIndex,
          attempt.maxFocusExits,
          attempt.status,
          attempt.startedAt,
          attempt.lastActiveAt,
          attempt.endedAt,
          attempt.elapsedPausedMs,
          attempt.pauseStartedAt,
          attempt.currentQuestionIndex,
          attempt.activeQuestionId,
          attempt.questionEnteredAt,
          attempt.focusExitCount,
          attempt.parentAttemptId,
        ]
      );

      for (const snap of snapshots) {
        await this.driver.run(
          `INSERT INTO attempt_questions (
            id, attempt_id, source_question_id, order_index, section_id,
            section_title, topic, question_text, options_json, correct_option_id,
            explanation, asset_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            snap.id,
            snap.attemptId,
            snap.sourceQuestionId,
            snap.orderIndex,
            snap.sectionId,
            snap.sectionTitle,
            snap.topic,
            snap.questionText,
            JSON.stringify(snap.options),
            snap.correctOptionId,
            snap.explanation,
            snap.assetId,
          ]
        );
      }

      for (const ans of answers) {
        await this.driver.run(
          `INSERT INTO attempt_answers (
            attempt_id, attempt_question_id, selected_option_id,
            is_marked_for_review, is_visited, is_locked, time_spent_ms, answered_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            ans.attemptId,
            ans.attemptQuestionId,
            ans.selectedOptionId,
            ans.isMarkedForReview ? 1 : 0,
            ans.isVisited ? 1 : 0,
            ans.isLocked ? 1 : 0,
            ans.timeSpentMs,
            ans.answeredAt,
          ]
        );
      }
    });

    return { attempt, questions: snapshots, answers, focusEvents: [] };
  }

  async getInProgressAttempt(): Promise<Attempt | null> {
    const rows = await this.driver.query<AttemptRow>(
      `SELECT * FROM attempts WHERE status = 'in_progress' ORDER BY last_active_at DESC LIMIT 1`
    );
    return rows.length > 0 ? mapAttempt(rows[0]) : null;
  }

  async getAttemptBundle(attemptId: string): Promise<AttemptBundle | null> {
    const attemptRows = await this.driver.query<AttemptRow>(
      `SELECT * FROM attempts WHERE id = ?`,
      [attemptId]
    );
    if (attemptRows.length === 0) return null;

    const qRows = await this.driver.query<AttemptQuestionRow>(
      `SELECT * FROM attempt_questions WHERE attempt_id = ? ORDER BY order_index ASC`,
      [attemptId]
    );
    const aRows = await this.driver.query<AttemptAnswerRow>(
      `SELECT * FROM attempt_answers WHERE attempt_id = ?`,
      [attemptId]
    );
    const fRows = await this.driver.query<FocusEventRow>(
      `SELECT * FROM focus_events WHERE attempt_id = ? ORDER BY occurred_at ASC`,
      [attemptId]
    );

    return {
      attempt: mapAttempt(attemptRows[0]),
      questions: qRows.map(mapAttemptQuestion),
      answers: aRows.map(mapAnswer),
      focusEvents: fRows.map((r) => ({
        id: r.id,
        attemptId: r.attempt_id,
        eventType: r.event_type,
        occurredAt: r.occurred_at,
        durationAwayMs: r.duration_away_ms,
      })),
    };
  }

  async saveAnswer(params: {
    attemptId: string;
    attemptQuestionId: string;
    selectedOptionId: string | null;
    isLocked: boolean;
    nowMs?: number;
  }): Promise<void> {
    const now = params.nowMs ?? Date.now();
    await this.driver.transaction(async () => {
      await this.driver.run(
        `UPDATE attempt_answers
         SET selected_option_id = ?, is_locked = ?, is_visited = 1, answered_at = ?
         WHERE attempt_id = ? AND attempt_question_id = ?`,
        [
          params.selectedOptionId,
          params.isLocked ? 1 : 0,
          params.selectedOptionId ? now : null,
          params.attemptId,
          params.attemptQuestionId,
        ]
      );
      await this.driver.run(`UPDATE attempts SET last_active_at = ? WHERE id = ?`, [
        now,
        params.attemptId,
      ]);
    });
  }

  async toggleMarkForReview(params: {
    attemptId: string;
    attemptQuestionId: string;
    marked: boolean;
    nowMs?: number;
  }): Promise<void> {
    const now = params.nowMs ?? Date.now();
    await this.driver.transaction(async () => {
      await this.driver.run(
        `UPDATE attempt_answers
         SET is_marked_for_review = ?, is_visited = 1
         WHERE attempt_id = ? AND attempt_question_id = ?`,
        [params.marked ? 1 : 0, params.attemptId, params.attemptQuestionId]
      );
      await this.driver.run(`UPDATE attempts SET last_active_at = ? WHERE id = ?`, [
        now,
        params.attemptId,
      ]);
    });
  }

  async navigateToQuestion(params: {
    attemptId: string;
    previousQuestionId: string | null;
    previousEnteredAt: number | null;
    pauseStartedAt: number | null;
    nextQuestionId: string;
    nextIndex: number;
    nowMs?: number;
  }): Promise<{ deltaMs: number; enteredAt: number }> {
    const now = params.nowMs ?? Date.now();
    const deltaMs = computeQuestionTimeDelta(
      params.previousEnteredAt,
      params.pauseStartedAt,
      now
    );

    await this.driver.transaction(async () => {
      if (params.previousQuestionId && deltaMs > 0) {
        await this.driver.run(
          `UPDATE attempt_answers
           SET time_spent_ms = time_spent_ms + ?
           WHERE attempt_id = ? AND attempt_question_id = ?`,
          [deltaMs, params.attemptId, params.previousQuestionId]
        );
      }
      await this.driver.run(
        `UPDATE attempt_answers SET is_visited = 1 WHERE attempt_id = ? AND attempt_question_id = ?`,
        [params.attemptId, params.nextQuestionId]
      );
      await this.driver.run(
        `UPDATE attempts
         SET current_question_index = ?, active_question_id = ?, question_entered_at = ?, last_active_at = ?
         WHERE id = ?`,
        [params.nextIndex, params.nextQuestionId, now, now, params.attemptId]
      );
    });

    return { deltaMs, enteredAt: now };
  }

  async pausePracticeAttempt(attemptId: string, nowMs = Date.now()): Promise<void> {
    await this.driver.transaction(async () => {
      const rows = await this.driver.query<AttemptRow>(`SELECT * FROM attempts WHERE id = ?`, [
        attemptId,
      ]);
      if (rows.length === 0) return;
      const attempt = mapAttempt(rows[0]);
      if (attempt.mode !== 'practice' || attempt.pauseStartedAt !== null) return;

      const delta = computeQuestionTimeDelta(attempt.questionEnteredAt, null, nowMs);
      if (attempt.activeQuestionId && delta > 0) {
        await this.driver.run(
          `UPDATE attempt_answers SET time_spent_ms = time_spent_ms + ?
           WHERE attempt_id = ? AND attempt_question_id = ?`,
          [delta, attemptId, attempt.activeQuestionId]
        );
      }
      await this.driver.run(
        `UPDATE attempts SET pause_started_at = ?, question_entered_at = ?, last_active_at = ? WHERE id = ?`,
        [nowMs, nowMs, nowMs, attemptId]
      );
    });
  }

  async resumeAttempt(attemptId: string, nowMs = Date.now()): Promise<AttemptBundle | null> {
    await this.driver.transaction(async () => {
      const rows = await this.driver.query<AttemptRow>(`SELECT * FROM attempts WHERE id = ?`, [
        attemptId,
      ]);
      if (rows.length === 0) return;
      const attempt = mapAttempt(rows[0]);
      if (attempt.status !== 'in_progress') return;

      let elapsedPausedMs = attempt.elapsedPausedMs;
      let sectionTimers = attempt.sectionTimers;
      if (attempt.pauseStartedAt !== null) {
        const pausedDelta = Math.max(0, nowMs - attempt.pauseStartedAt);
        elapsedPausedMs += pausedDelta;
        sectionTimers = sectionTimers.map((s) =>
          !s.locked && s.startedAtMs !== null
            ? { ...s, elapsedBeforePauseMs: s.elapsedBeforePauseMs + pausedDelta }
            : s
        );
      }

      await this.driver.run(
        `UPDATE attempts
         SET pause_started_at = NULL, elapsed_paused_ms = ?, section_timer_state_json = ?,
             question_entered_at = ?, last_active_at = ?
         WHERE id = ?`,
        [elapsedPausedMs, JSON.stringify(sectionTimers), nowMs, nowMs, attemptId]
      );
    });

    return this.getAttemptBundle(attemptId);
  }

  async updateSectionState(
    attemptId: string,
    sectionTimers: SectionTimerState[],
    currentSectionIndex: number,
    nowMs = Date.now()
  ): Promise<void> {
    await this.driver.run(
      `UPDATE attempts
       SET section_timer_state_json = ?, current_section_index = ?, last_active_at = ?
       WHERE id = ?`,
      [JSON.stringify(sectionTimers), currentSectionIndex, nowMs, attemptId]
    );
    await this.driver.flush();
  }

  async recordFocusEvent(params: {
    attemptId: string;
    eventType: 'background' | 'return' | 'auto_submit';
    occurredAt?: number;
    durationAwayMs?: number | null;
    incrementExitCount?: boolean;
  }): Promise<number> {
    const occurredAt = params.occurredAt ?? Date.now();
    let updatedCount = 0;

    await this.driver.transaction(async () => {
      await this.driver.run(
        `INSERT INTO focus_events (id, attempt_id, event_type, occurred_at, duration_away_ms)
         VALUES (?, ?, ?, ?, ?)`,
        [
          createId('fev'),
          params.attemptId,
          params.eventType,
          occurredAt,
          params.durationAwayMs ?? null,
        ]
      );
      if (params.incrementExitCount) {
        await this.driver.run(
          `UPDATE attempts SET focus_exit_count = focus_exit_count + 1, last_active_at = ? WHERE id = ?`,
          [occurredAt, params.attemptId]
        );
      }
      const rows = await this.driver.query<{ focus_exit_count: number }>(
        `SELECT focus_exit_count FROM attempts WHERE id = ?`,
        [params.attemptId]
      );
      updatedCount = rows[0]?.focus_exit_count ?? 0;
    });

    return updatedCount;
  }

  async updateLanguage(attemptId: string, language: ExamLanguage): Promise<void> {
    await this.driver.run(`UPDATE attempts SET language = ? WHERE id = ?`, [language, attemptId]);
    await this.driver.flush();
  }

  async finalizeAttempt(
    attemptId: string,
    finalStatus: 'completed' | 'auto_submitted' | 'abandoned' = 'completed',
    nowMs = Date.now()
  ): Promise<AttemptBundle | null> {
    await this.driver.transaction(async () => {
      const bundle = await this.getAttemptBundle(attemptId);
      if (!bundle) return;
      const { attempt, questions, answers } = bundle;
      if (attempt.status !== 'in_progress') return;

      // Flush final active question time
      const delta = computeQuestionTimeDelta(
        attempt.questionEnteredAt,
        attempt.pauseStartedAt,
        nowMs
      );
      if (attempt.activeQuestionId && delta > 0) {
        await this.driver.run(
          `UPDATE attempt_answers SET time_spent_ms = time_spent_ms + ?
           WHERE attempt_id = ? AND attempt_question_id = ?`,
          [delta, attemptId, attempt.activeQuestionId]
        );
        const ans = answers.find((a) => a.attemptQuestionId === attempt.activeQuestionId);
        if (ans) ans.timeSpentMs += delta;
      }

      const activePause =
        attempt.pauseStartedAt !== null ? Math.max(0, nowMs - attempt.pauseStartedAt) : 0;
      const totalDurationMs = Math.max(
        0,
        nowMs - attempt.startedAt - attempt.elapsedPausedMs - activePause
      );

      const scored = scoreAttempt(
        questions,
        answers,
        attempt.marksCorrect,
        attempt.marksWrong
      );

      await this.driver.run(
        `UPDATE attempts
         SET status = ?, ended_at = ?, last_active_at = ?, pause_started_at = NULL,
             score = ?, max_score = ?, negative_marks_lost = ?,
             correct_count = ?, wrong_count = ?, skipped_count = ?,
             accuracy_pct = ?, total_duration_ms = ?
         WHERE id = ?`,
        [
          finalStatus,
          nowMs,
          nowMs,
          scored.score,
          scored.maxScore,
          scored.negativeMarksLost,
          scored.correctCount,
          scored.wrongCount,
          scored.skippedCount,
          scored.accuracyPct,
          totalDurationMs,
          attemptId,
        ]
      );
    });

    return this.getAttemptBundle(attemptId);
  }
}
