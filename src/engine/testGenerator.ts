import type {
  AttemptAnswer,
  AttemptQuestionSnapshot,
  OptionItem,
  Question,
} from '../types/domain';

export function shuffleArray<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildQuestionSnapshots(params: {
  attemptId: string;
  questions: Question[];
  sectionTitlesById: Map<string, string>;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  rng?: () => number;
}): AttemptQuestionSnapshot[] {
  const rng = params.rng ?? Math.random;
  const ordered = params.shuffleQuestions
    ? shuffleArray(params.questions, rng)
    : [...params.questions].sort((a, b) => a.sortOrder - b.sortOrder);

  return ordered.map((q, index) => {
    let options: OptionItem[] = q.options.map((opt) => ({ ...opt }));
    if (params.shuffleOptions) {
      options = shuffleArray(options, rng).map((opt, optIndex) => ({
        ...opt,
        // Keep stable underlying option id so correctOptionId stays accurate,
        // while relabeling display badges sequentially (A, B, C, D...)
        label: String.fromCharCode(65 + optIndex),
      }));
    }

    return {
      id: `${params.attemptId}_aq_${index + 1}`,
      attemptId: params.attemptId,
      sourceQuestionId: q.id,
      orderIndex: index,
      sectionId: q.sectionId,
      sectionTitle: q.sectionId ? (params.sectionTitlesById.get(q.sectionId) ?? null) : null,
      topic: q.topic ?? (q.sectionId ? (params.sectionTitlesById.get(q.sectionId) ?? null) : null),
      questionText: q.questionText,
      options,
      correctOptionId: q.correctOptionId ?? '',
      explanation: q.explanation,
      assetId: q.assetId,
    };
  });
}

/**
 * Selects questions by topic filters and target count for Topic Subset tests.
 */
export function selectQuestionsByTopics(
  questions: Question[],
  selectedTopics: string[],
  count: number,
  sectionTitlesById: Map<string, string>,
  rng: () => number = Math.random
): Question[] {
  const topicSet = new Set(selectedTopics.map((t) => t.trim().toLowerCase()));
  const eligible = questions.filter((q) => {
    if (!q.correctOptionId || q.options.length < 2) return false;
    if (topicSet.size === 0) return true;
    const topic = (
      q.topic?.trim() ||
      (q.sectionId ? sectionTitlesById.get(q.sectionId)?.trim() : '') ||
      'General'
    ).toLowerCase();
    return topicSet.has(topic);
  });

  if (count <= 0 || count >= eligible.length) {
    return shuffleArray(eligible, rng);
  }
  return shuffleArray(eligible, rng).slice(0, count);
}

/**
 * Filters a completed attempt's snapshots down to only wrong and skipped questions
 * for targeted reattempt sessions.
 */
export function buildWrongAndSkippedQuestions(
  snapshots: AttemptQuestionSnapshot[],
  answers: AttemptAnswer[]
): Question[] {
  const answerByQ = new Map<string, AttemptAnswer>();
  for (const ans of answers) {
    answerByQ.set(ans.attemptQuestionId, ans);
  }

  const now = Date.now();
  return snapshots
    .filter((snap) => {
      const ans = answerByQ.get(snap.id);
      if (!ans || !ans.selectedOptionId) return true; // skipped
      return ans.selectedOptionId !== snap.correctOptionId; // wrong
    })
    .map((snap, idx) => ({
      id: snap.sourceQuestionId ?? snap.id,
      examId: 'reattempt',
      sectionId: snap.sectionId,
      sortOrder: idx,
      questionText: snap.questionText,
      options: snap.options,
      correctOptionId: snap.correctOptionId,
      explanation: snap.explanation,
      topic: snap.topic,
      assetId: snap.assetId,
      createdAt: now,
      updatedAt: now,
    }));
}
