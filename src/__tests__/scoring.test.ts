import { describe, expect, it } from 'vitest';
import { formatScore, scoreAttempt } from '../engine/scoring';
import type { AttemptAnswer, AttemptQuestionSnapshot } from '../types/domain';

function makeSnapshots(count: number): AttemptQuestionSnapshot[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `aq_${idx + 1}`,
    attemptId: 'att_1',
    sourceQuestionId: `q_${idx + 1}`,
    orderIndex: idx,
    sectionId: null,
    sectionTitle: null,
    topic: idx < 5 ? 'Physics' : 'Chemistry',
    questionText: `Question ${idx + 1}`,
    options: [
      { id: 'A', label: 'A', text: 'A' },
      { id: 'B', label: 'B', text: 'B' },
      { id: 'C', label: 'C', text: 'C' },
      { id: 'D', label: 'D', text: 'D' },
    ],
    correctOptionId: 'B',
    explanation: null,
    assetId: null,
  }));
}

function makeAnswer(
  qId: string,
  selectedOptionId: string | null,
  timeSpentMs = 5000
): AttemptAnswer {
  return {
    attemptId: 'att_1',
    attemptQuestionId: qId,
    selectedOptionId,
    isMarkedForReview: false,
    isVisited: true,
    isLocked: false,
    timeSpentMs,
    answeredAt: selectedOptionId ? 1000 : null,
  };
}

describe('scoreAttempt', () => {
  it('computes +1/-0.25 exact scoring with skipped questions scoring zero', () => {
    const questions = makeSnapshots(10);
    const answers = [
      makeAnswer('aq_1', 'B'),
      makeAnswer('aq_2', 'B'),
      makeAnswer('aq_3', 'A'), // wrong
      makeAnswer('aq_4', null), // skipped
      makeAnswer('aq_5', 'B'),
      makeAnswer('aq_6', 'C'), // wrong
      makeAnswer('aq_7', 'B'),
      makeAnswer('aq_8', 'B'),
      makeAnswer('aq_9', 'D'), // wrong
      makeAnswer('aq_10', null), // skipped
    ];

    const res = scoreAttempt(questions, answers, 1, 0.25);
    expect(res.correctCount).toBe(5);
    expect(res.wrongCount).toBe(3);
    expect(res.skippedCount).toBe(2);
    expect(res.negativeMarksLost).toBe(0.75);
    expect(res.score).toBe(4.25);
    expect(res.maxScore).toBe(10);
    expect(res.accuracyPct).toBe(62.5);
    expect(res.topicBreakdown).toHaveLength(2);
  });

  it('avoids floating-point drift for +2/-0.66 negative marking', () => {
    const questions = makeSnapshots(4);
    const answers = [
      makeAnswer('aq_1', 'B'), // +2
      makeAnswer('aq_2', 'A'), // -0.66
      makeAnswer('aq_3', 'A'), // -0.66
      makeAnswer('aq_4', 'A'), // -0.66
    ];

    const res = scoreAttempt(questions, answers, 2, 0.66);
    expect(res.negativeMarksLost).toBe(1.98);
    expect(res.score).toBe(0.02);
    expect(formatScore(res.score)).toBe('0.02');
  });

  it('handles +4/-1 scoring and negative net totals cleanly', () => {
    const questions = makeSnapshots(3);
    const answers = [
      makeAnswer('aq_1', 'A'),
      makeAnswer('aq_2', 'C'),
      makeAnswer('aq_3', 'D'),
    ];
    const res = scoreAttempt(questions, answers, 4, 1);
    expect(res.score).toBe(-3);
    expect(res.negativeMarksLost).toBe(3);
    expect(res.accuracyPct).toBe(0);
  });
});
