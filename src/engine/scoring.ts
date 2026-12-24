import type {
  AttemptAnswer,
  AttemptQuestionSnapshot,
  AttemptScoreResult,
  TopicBreakdown,
} from '../types/domain';

const SCALE = 10_000;

/**
 * Converts a finite mark value to integer basis units (1e-4) to guarantee exact
 * arithmetic for fractional penalties like -0.25 or -0.66 without IEEE-754 drift.
 */
export function toScaledMarks(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * SCALE);
}

export function fromScaledMarks(scaled: number): number {
  return Math.round(scaled) / SCALE;
}

export function roundToTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatScore(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '');
}

export function scoreAttempt(
  questions: AttemptQuestionSnapshot[],
  answers: AttemptAnswer[],
  marksCorrect: number,
  marksWrong: number
): AttemptScoreResult {
  const answerMap = new Map<string, AttemptAnswer>();
  for (const ans of answers) {
    answerMap.set(ans.attemptQuestionId, ans);
  }

  const scaledCorrect = toScaledMarks(Math.max(0, marksCorrect));
  const scaledWrong = toScaledMarks(Math.max(0, marksWrong));

  let totalScaledScore = 0;
  let totalScaledNegLost = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let skippedCount = 0;
  let totalTimeMs = 0;

  interface TopicAcc {
    topic: string;
    total: number;
    correct: number;
    wrong: number;
    skipped: number;
    scaledScore: number;
    totalTimeMs: number;
  }

  const topicMap = new Map<string, TopicAcc>();

  for (const q of questions) {
    const ans = answerMap.get(q.id);
    const topicName = q.topic?.trim() || q.sectionTitle?.trim() || 'General';
    let topicEntry = topicMap.get(topicName);
    if (!topicEntry) {
      topicEntry = {
        topic: topicName,
        total: 0,
        correct: 0,
        wrong: 0,
        skipped: 0,
        scaledScore: 0,
        totalTimeMs: 0,
      };
      topicMap.set(topicName, topicEntry);
    }

    topicEntry.total += 1;
    const spent = Math.max(0, ans?.timeSpentMs ?? 0);
    totalTimeMs += spent;
    topicEntry.totalTimeMs += spent;

    const selected = ans?.selectedOptionId ?? null;
    if (!selected) {
      skippedCount += 1;
      topicEntry.skipped += 1;
    } else if (selected === q.correctOptionId) {
      correctCount += 1;
      topicEntry.correct += 1;
      totalScaledScore += scaledCorrect;
      topicEntry.scaledScore += scaledCorrect;
    } else {
      wrongCount += 1;
      topicEntry.wrong += 1;
      totalScaledScore -= scaledWrong;
      totalScaledNegLost += scaledWrong;
      topicEntry.scaledScore -= scaledWrong;
    }
  }

  const totalQuestions = questions.length;
  const attemptedCount = correctCount + wrongCount;
  const maxScaledScore = totalQuestions * scaledCorrect;
  const score = fromScaledMarks(totalScaledScore);
  const maxScore = fromScaledMarks(maxScaledScore);
  const negativeMarksLost = fromScaledMarks(totalScaledNegLost);
  const accuracyPct = attemptedCount > 0 ? roundToTwo((correctCount / attemptedCount) * 100) : 0;
  const percentageScore = maxScaledScore > 0 ? roundToTwo((totalScaledScore / maxScaledScore) * 100) : 0;
  const avgTimePerQuestionMs = totalQuestions > 0 ? Math.round(totalTimeMs / totalQuestions) : 0;

  const topicBreakdown: TopicBreakdown[] = Array.from(topicMap.values()).map((entry) => {
    const topicAttempted = entry.correct + entry.wrong;
    return {
      topic: entry.topic,
      total: entry.total,
      correct: entry.correct,
      wrong: entry.wrong,
      skipped: entry.skipped,
      accuracyPct: topicAttempted > 0 ? roundToTwo((entry.correct / topicAttempted) * 100) : 0,
      netScore: fromScaledMarks(entry.scaledScore),
      maxScore: fromScaledMarks(entry.total * scaledCorrect),
      avgTimeMs: entry.total > 0 ? Math.round(entry.totalTimeMs / entry.total) : 0,
    };
  });

  return {
    score,
    maxScore,
    negativeMarksLost,
    correctCount,
    wrongCount,
    skippedCount,
    attemptedCount,
    accuracyPct,
    percentageScore,
    avgTimePerQuestionMs,
    topicBreakdown,
  };
}
