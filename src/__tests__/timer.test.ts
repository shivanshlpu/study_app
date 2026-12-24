import { describe, expect, it } from 'vitest';
import {
  computeAttemptTimer,
  computeQuestionTimeDelta,
  formatDurationClock,
  reconcileSectionTimers,
} from '../engine/timer';
import type { Attempt } from '../types/domain';

function makeAttempt(overrides: Partial<Attempt> = {}): Attempt {
  return {
    id: 'att_1',
    examId: 'exam_1',
    examTitleSnapshot: 'Mock',
    mode: 'exam',
    instantFeedback: false,
    shuffleQuestions: false,
    shuffleOptions: false,
    marksCorrect: 1,
    marksWrong: 0.25,
    timingMode: 'total',
    totalTimeLimitSec: 1800, // 30 minutes
    language: 'bilingual',
    sectionTimers: [],
    currentSectionIndex: 0,
    maxFocusExits: 3,
    status: 'in_progress',
    startedAt: 1_000_000,
    lastActiveAt: 1_000_000,
    endedAt: null,
    elapsedPausedMs: 0,
    pauseStartedAt: null,
    currentQuestionIndex: 0,
    activeQuestionId: 'aq_1',
    questionEnteredAt: 1_000_000,
    focusExitCount: 0,
    score: null,
    maxScore: null,
    negativeMarksLost: null,
    correctCount: null,
    wrongCount: null,
    skippedCount: null,
    accuracyPct: null,
    totalDurationMs: null,
    parentAttemptId: null,
    ...overrides,
  };
}

describe('timer engine', () => {
  it('computes accurate remaining time after simulated background/force-close in Exam mode', () => {
    const attempt = makeAttempt({
      startedAt: 1_000_000,
      totalTimeLimitSec: 1800, // 30 min = 1,800,000 ms
    });

    // 26 minutes later -> 4 minutes remaining -> final 5 minutes flag true
    const snap = computeAttemptTimer(attempt, 1_000_000 + 26 * 60_000);
    expect(snap.elapsedMs).toBe(26 * 60_000);
    expect(snap.remainingMs).toBe(4 * 60_000);
    expect(snap.isFinalFiveMinutes).toBe(true);
    expect(snap.isExpired).toBe(false);
    expect(formatDurationClock(snap.remainingMs!)).toBe('04:00');
  });

  it('expires cleanly when wall-clock passes limit', () => {
    const attempt = makeAttempt({
      startedAt: 1_000_000,
      totalTimeLimitSec: 600,
    });
    const snap = computeAttemptTimer(attempt, 1_000_000 + 700_000);
    expect(snap.remainingMs).toBe(0);
    expect(snap.isExpired).toBe(true);
    expect(snap.isFinalFiveMinutes).toBe(false);
  });

  it('subtracts paused duration in Practice mode', () => {
    const attempt = makeAttempt({
      mode: 'practice',
      startedAt: 1_000_000,
      elapsedPausedMs: 120_000,
      pauseStartedAt: 1_300_000,
      totalTimeLimitSec: 600,
    });

    // Even 500s later while paused, elapsed remains (1300000 - 1000000 - 120000) = 180s
    const snap = computeAttemptTimer(attempt, 1_800_000);
    expect(snap.elapsedMs).toBe(180_000);
    expect(snap.remainingMs).toBe(420_000);
  });

  it('reconciles per-section timers with overflow when backgrounded across section boundary', () => {
    const result = reconcileSectionTimers(
      [
        {
          sectionId: 'sec_a',
          title: 'Section A',
          timeLimitSec: 300,
          startedAtMs: 1_000_000,
          elapsedBeforePauseMs: 0,
          locked: false,
        },
        {
          sectionId: 'sec_b',
          title: 'Section B',
          timeLimitSec: 300,
          startedAtMs: null,
          elapsedBeforePauseMs: 0,
          locked: false,
        },
      ],
      0,
      1_000_000 + 350_000, // 50s past Section A end
      null
    );

    expect(result.allSectionsExpired).toBe(false);
    expect(result.currentSectionIndex).toBe(1);
    expect(result.sectionTimers[0].locked).toBe(true);
    // Overflow of 50s applied to Section B
    expect(result.sectionTimers[1].startedAtMs).toBe(1_000_000 + 300_000);
  });

  it('tracks per-question time deltas accurately', () => {
    expect(computeQuestionTimeDelta(1000, null, 8500)).toBe(7500);
    expect(computeQuestionTimeDelta(1000, 5000, 9000)).toBe(4000);
  });
});
