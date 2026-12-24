import type { Attempt, SectionTimerState } from '../types/domain';

export interface TimerSnapshot {
  remainingMs: number | null;
  elapsedMs: number;
  isExpired: boolean;
  isFinalFiveMinutes: boolean;
  activeSectionIndex: number;
  sectionRemainingMs: number | null;
}

const FIVE_MINUTES_MS = 5 * 60 * 1000;

/**
 * Computes remaining and elapsed duration solely from saved epoch timestamps
 * so backgrounding, screen lock, or force-closing never loses time accuracy.
 */
export function computeAttemptTimer(attempt: Attempt, nowMs: number): TimerSnapshot {
  const effectiveNow = Math.max(attempt.startedAt, nowMs);

  // In Practice mode, pauses can accumulate elapsedPausedMs.
  // In Exam mode, pauseStartedAt is never set so wall-clock time keeps running.
  const activePauseDelta =
    attempt.pauseStartedAt !== null ? Math.max(0, effectiveNow - attempt.pauseStartedAt) : 0;
  const elapsedMs = Math.max(
    0,
    effectiveNow - attempt.startedAt - attempt.elapsedPausedMs - activePauseDelta
  );

  if (attempt.timingMode === 'untimed') {
    return {
      remainingMs: null,
      elapsedMs,
      isExpired: false,
      isFinalFiveMinutes: false,
      activeSectionIndex: attempt.currentSectionIndex,
      sectionRemainingMs: null,
    };
  }

  if (attempt.timingMode === 'section' && attempt.sectionTimers.length > 0) {
    const activeIdx = Math.min(
      Math.max(0, attempt.currentSectionIndex),
      attempt.sectionTimers.length - 1
    );
    const sec = attempt.sectionTimers[activeIdx];
    const secRemaining = computeSectionRemainingMs(sec, effectiveNow, attempt.pauseStartedAt);
    const totalRemaining = attempt.sectionTimers.reduce((acc, item, idx) => {
      if (item.locked || idx < activeIdx) return acc;
      if (idx === activeIdx) return acc + secRemaining;
      return acc + Math.max(0, item.timeLimitSec * 1000 - item.elapsedBeforePauseMs);
    }, 0);

    const allExpired =
      activeIdx === attempt.sectionTimers.length - 1 && secRemaining <= 0;

    return {
      remainingMs: totalRemaining,
      elapsedMs,
      isExpired: allExpired,
      isFinalFiveMinutes: secRemaining > 0 && secRemaining <= FIVE_MINUTES_MS,
      activeSectionIndex: activeIdx,
      sectionRemainingMs: secRemaining,
    };
  }

  const limitMs = Math.max(0, (attempt.totalTimeLimitSec ?? 0) * 1000);
  const remainingMs = Math.max(0, limitMs - elapsedMs);
  return {
    remainingMs,
    elapsedMs,
    isExpired: limitMs > 0 && remainingMs <= 0,
    isFinalFiveMinutes: remainingMs > 0 && remainingMs <= FIVE_MINUTES_MS,
    activeSectionIndex: attempt.currentSectionIndex,
    sectionRemainingMs: null,
  };
}

export function computeSectionRemainingMs(
  section: SectionTimerState,
  nowMs: number,
  pauseStartedAt: number | null
): number {
  if (section.locked) return 0;
  const limitMs = Math.max(0, section.timeLimitSec * 1000);
  if (section.startedAtMs === null) {
    return Math.max(0, limitMs - section.elapsedBeforePauseMs);
  }
  const effectiveEnd = pauseStartedAt !== null ? Math.min(nowMs, pauseStartedAt) : nowMs;
  const runningMs = Math.max(0, effectiveEnd - section.startedAtMs);
  return Math.max(0, limitMs - section.elapsedBeforePauseMs - runningMs);
}

/**
 * Advances through any sections whose timers expired while the app was closed/backgrounded,
 * returning updated section states and whether the entire exam has expired.
 */
export function reconcileSectionTimers(
  sectionTimers: SectionTimerState[],
  currentSectionIndex: number,
  nowMs: number,
  pauseStartedAt: number | null
): {
  sectionTimers: SectionTimerState[];
  currentSectionIndex: number;
  allSectionsExpired: boolean;
} {
  if (sectionTimers.length === 0) {
    return { sectionTimers, currentSectionIndex, allSectionsExpired: false };
  }

  const updated = sectionTimers.map((s) => ({ ...s }));
  let idx = Math.min(Math.max(0, currentSectionIndex), updated.length - 1);

  while (idx < updated.length) {
    const sec = updated[idx];
    if (sec.startedAtMs === null) {
      sec.startedAtMs = nowMs;
    }
    const remaining = computeSectionRemainingMs(sec, nowMs, pauseStartedAt);
    if (remaining > 0) {
      return {
        sectionTimers: updated,
        currentSectionIndex: idx,
        allSectionsExpired: false,
      };
    }

    // Section expired; calculate overflow into the next section if any
    const limitMs = Math.max(0, sec.timeLimitSec * 1000);
    const effectiveEnd = pauseStartedAt !== null ? Math.min(nowMs, pauseStartedAt) : nowMs;
    const totalUsed = sec.elapsedBeforePauseMs + Math.max(0, effectiveEnd - sec.startedAtMs);
    const overflowMs = Math.max(0, totalUsed - limitMs);
    sec.locked = true;

    if (idx + 1 >= updated.length) {
      return {
        sectionTimers: updated,
        currentSectionIndex: idx,
        allSectionsExpired: true,
      };
    }

    idx += 1;
    updated[idx].startedAtMs = nowMs - overflowMs;
  }

  return {
    sectionTimers: updated,
    currentSectionIndex: updated.length - 1,
    allSectionsExpired: true,
  };
}

/**
 * Computes incremental time delta to attribute to the active question since questionEnteredAt.
 */
export function computeQuestionTimeDelta(
  questionEnteredAt: number | null,
  pauseStartedAt: number | null,
  nowMs: number
): number {
  if (questionEnteredAt === null) return 0;
  const end = pauseStartedAt !== null ? Math.min(nowMs, pauseStartedAt) : nowMs;
  return Math.max(0, end - questionEnteredAt);
}

export function formatDurationClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function formatHumanDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
}
