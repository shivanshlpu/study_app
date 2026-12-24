import type { SqlDriver } from '../sqlDriver';
import type { Attempt } from '../../types/domain';
import { roundToTwo } from '../../engine/scoring';

export interface AttemptHistoryItem {
  id: string;
  examId: string | null;
  examTitleSnapshot: string;
  mode: 'exam' | 'practice';
  status: string;
  startedAt: number;
  endedAt: number | null;
  score: number;
  maxScore: number;
  negativeMarksLost: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  accuracyPct: number;
  totalDurationMs: number;
  focusExitCount: number;
}

export interface TopicAggregate {
  topic: string;
  attemptsCount: number;
  totalQuestions: number;
  correct: number;
  wrong: number;
  skipped: number;
  accuracyPct: number;
  avgTimeMs: number;
}

export interface DashboardSummary {
  totalCompletedAttempts: number;
  totalStudyTimeMs: number;
  overallAccuracyPct: number;
  currentStreakDays: number;
  history: AttemptHistoryItem[];
  weakTopics: TopicAggregate[];
  strongTopics: TopicAggregate[];
  allTopics: TopicAggregate[];
}

export function computeDayStreak(timestampsMs: number[], nowMs = Date.now()): number {
  if (timestampsMs.length === 0) return 0;

  const toDayKey = (ms: number): string => {
    const d = new Date(ms);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const uniqueDays = new Set(timestampsMs.map(toDayKey));
  const today = new Date(nowMs);
  today.setHours(0, 0, 0, 0);

  let cursor = new Date(today);
  if (!uniqueDays.has(toDayKey(cursor.getTime()))) {
    // Allow streak to stay alive if studied yesterday even if not yet today
    cursor.setDate(cursor.getDate() - 1);
    if (!uniqueDays.has(toDayKey(cursor.getTime()))) {
      return 0;
    }
  }

  let streak = 0;
  while (uniqueDays.has(toDayKey(cursor.getTime()))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export class DashboardRepository {
  constructor(private readonly driver: SqlDriver) {}

  async getDashboardSummary(): Promise<DashboardSummary> {
    const attemptRows = await this.driver.query<{
      id: string;
      exam_id: string | null;
      exam_title_snapshot: string;
      mode: 'exam' | 'practice';
      status: string;
      started_at: number;
      ended_at: number | null;
      score: number | null;
      max_score: number | null;
      negative_marks_lost: number | null;
      correct_count: number | null;
      wrong_count: number | null;
      skipped_count: number | null;
      accuracy_pct: number | null;
      total_duration_ms: number | null;
      focus_exit_count: number;
    }>(
      `SELECT id, exam_id, exam_title_snapshot, mode, status, started_at, ended_at,
              score, max_score, negative_marks_lost, correct_count, wrong_count,
              skipped_count, accuracy_pct, total_duration_ms, focus_exit_count
       FROM attempts
       WHERE status IN ('completed', 'auto_submitted')
       ORDER BY COALESCE(ended_at, started_at) DESC`
    );

    const history: AttemptHistoryItem[] = attemptRows.map((r) => ({
      id: r.id,
      examId: r.exam_id,
      examTitleSnapshot: r.exam_title_snapshot,
      mode: r.mode,
      status: r.status,
      startedAt: r.started_at,
      endedAt: r.ended_at,
      score: r.score ?? 0,
      maxScore: r.max_score ?? 0,
      negativeMarksLost: r.negative_marks_lost ?? 0,
      correctCount: r.correct_count ?? 0,
      wrongCount: r.wrong_count ?? 0,
      skippedCount: r.skipped_count ?? 0,
      accuracyPct: r.accuracy_pct ?? 0,
      totalDurationMs: r.total_duration_ms ?? 0,
      focusExitCount: r.focus_exit_count ?? 0,
    }));

    const totalCompletedAttempts = history.length;
    const totalStudyTimeMs = history.reduce((sum, h) => sum + h.totalDurationMs, 0);
    const totalCorrect = history.reduce((sum, h) => sum + h.correctCount, 0);
    const totalAttempted = history.reduce((sum, h) => sum + h.correctCount + h.wrongCount, 0);
    const overallAccuracyPct =
      totalAttempted > 0 ? roundToTwo((totalCorrect / totalAttempted) * 100) : 0;

    const currentStreakDays = computeDayStreak(
      history.map((h) => h.endedAt ?? h.startedAt)
    );

    // Aggregate per-topic accuracy across all completed attempts
    const topicRows = await this.driver.query<{
      attempt_id: string;
      topic: string | null;
      section_title: string | null;
      correct_option_id: string;
      selected_option_id: string | null;
      time_spent_ms: number;
    }>(
      `SELECT aq.attempt_id, aq.topic, aq.section_title, aq.correct_option_id,
              aa.selected_option_id, aa.time_spent_ms
       FROM attempt_questions aq
       JOIN attempts a ON a.id = aq.attempt_id
       LEFT JOIN attempt_answers aa
         ON aa.attempt_id = aq.attempt_id AND aa.attempt_question_id = aq.id
       WHERE a.status IN ('completed', 'auto_submitted')`
    );

    interface Acc {
      topic: string;
      attempts: Set<string>;
      totalQuestions: number;
      correct: number;
      wrong: number;
      skipped: number;
      timeMs: number;
    }

    const topicMap = new Map<string, Acc>();
    for (const row of topicRows) {
      const topicName = row.topic?.trim() || row.section_title?.trim() || 'General';
      let entry = topicMap.get(topicName);
      if (!entry) {
        entry = {
          topic: topicName,
          attempts: new Set(),
          totalQuestions: 0,
          correct: 0,
          wrong: 0,
          skipped: 0,
          timeMs: 0,
        };
        topicMap.set(topicName, entry);
      }
      entry.attempts.add(row.attempt_id);
      entry.totalQuestions += 1;
      entry.timeMs += Math.max(0, row.time_spent_ms ?? 0);
      if (!row.selected_option_id) {
        entry.skipped += 1;
      } else if (row.selected_option_id === row.correct_option_id) {
        entry.correct += 1;
      } else {
        entry.wrong += 1;
      }
    }

    const allTopics: TopicAggregate[] = Array.from(topicMap.values()).map((e) => {
      const attempted = e.correct + e.wrong;
      return {
        topic: e.topic,
        attemptsCount: e.attempts.size,
        totalQuestions: e.totalQuestions,
        correct: e.correct,
        wrong: e.wrong,
        skipped: e.skipped,
        accuracyPct: attempted > 0 ? roundToTwo((e.correct / attempted) * 100) : 0,
        avgTimeMs: e.totalQuestions > 0 ? Math.round(e.timeMs / e.totalQuestions) : 0,
      };
    });

    const attemptedTopics = allTopics.filter((t) => t.correct + t.wrong > 0);
    const weakTopics = [...attemptedTopics]
      .filter((t) => t.accuracyPct < 70)
      .sort((a, b) => a.accuracyPct - b.accuracyPct || b.wrong - a.wrong)
      .slice(0, 6);

    const strongTopics = [...attemptedTopics]
      .filter((t) => t.accuracyPct >= 70)
      .sort((a, b) => b.accuracyPct - a.accuracyPct || b.correct - a.correct)
      .slice(0, 6);

    return {
      totalCompletedAttempts,
      totalStudyTimeMs,
      overallAccuracyPct,
      currentStreakDays,
      history,
      weakTopics,
      strongTopics,
      allTopics: allTopics.sort((a, b) => b.totalQuestions - a.totalQuestions),
    };
  }
}

export type { Attempt };
