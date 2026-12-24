export type SourceType = 'paste' | 'pdf' | 'sample' | 'manual' | 'topic_subset';

export type AttemptMode = 'exam' | 'practice';

export type TimingMode = 'total' | 'section' | 'untimed';

export type AttemptStatus = 'in_progress' | 'completed' | 'auto_submitted' | 'abandoned';

export type ThemePreference = 'light' | 'dark' | 'system';

export type FontScale = 'sm' | 'md' | 'lg' | 'xl';

export type ExamLanguage = 'bilingual' | 'en' | 'hi';

export type ExamLanguageTag = 'bilingual' | 'en' | 'hi' | 'hinglish';

export interface OptionItem {
  id: string;
  label: string;
  text: string;
}

export interface Exam {
  id: string;
  title: string;
  description: string | null;
  sourceType: SourceType;
  sourceFilename: string | null;
  defaultMarkingCorrect: number;
  defaultMarkingWrong: number;
  defaultTimeLimitSec: number | null;
  subject: string | null;
  languageTag: ExamLanguageTag | null;
  isSample: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ExamSection {
  id: string;
  examId: string;
  title: string;
  sortOrder: number;
  timeLimitSec: number | null;
}

export interface Question {
  id: string;
  examId: string;
  sectionId: string | null;
  sortOrder: number;
  questionText: string;
  options: OptionItem[];
  correctOptionId: string | null;
  explanation: string | null;
  topic: string | null;
  assetId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface ExamWithDetails {
  exam: Exam;
  sections: ExamSection[];
  questions: Question[];
}

export interface ExamSummary extends Exam {
  questionCount: number;
  incompleteCount: number;
  topics: string[];
  sectionCount: number;
}

export interface MediaAsset {
  id: string;
  mimeType: string;
  dataBase64: string;
  width: number;
  height: number;
  createdAt: number;
}

export interface SectionTimerState {
  sectionId: string;
  title: string;
  timeLimitSec: number;
  startedAtMs: number | null;
  elapsedBeforePauseMs: number;
  locked: boolean;
}

export interface Attempt {
  id: string;
  examId: string | null;
  examTitleSnapshot: string;
  mode: AttemptMode;
  instantFeedback: boolean;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  marksCorrect: number;
  marksWrong: number;
  timingMode: TimingMode;
  totalTimeLimitSec: number | null;
  language: ExamLanguage;
  sectionTimers: SectionTimerState[];
  currentSectionIndex: number;
  maxFocusExits: number | null;
  status: AttemptStatus;
  startedAt: number;
  lastActiveAt: number;
  endedAt: number | null;
  elapsedPausedMs: number;
  pauseStartedAt: number | null;
  currentQuestionIndex: number;
  activeQuestionId: string | null;
  questionEnteredAt: number | null;
  focusExitCount: number;
  score: number | null;
  maxScore: number | null;
  negativeMarksLost: number | null;
  correctCount: number | null;
  wrongCount: number | null;
  skippedCount: number | null;
  accuracyPct: number | null;
  totalDurationMs: number | null;
  parentAttemptId: string | null;
}

export interface AttemptQuestionSnapshot {
  id: string;
  attemptId: string;
  sourceQuestionId: string | null;
  orderIndex: number;
  sectionId: string | null;
  sectionTitle: string | null;
  topic: string | null;
  questionText: string;
  options: OptionItem[];
  correctOptionId: string;
  explanation: string | null;
  assetId: string | null;
}

export interface AttemptAnswer {
  attemptId: string;
  attemptQuestionId: string;
  selectedOptionId: string | null;
  isMarkedForReview: boolean;
  isVisited: boolean;
  isLocked: boolean;
  timeSpentMs: number;
  answeredAt: number | null;
}

export interface FocusEventRecord {
  id: string;
  attemptId: string;
  eventType: 'background' | 'return' | 'auto_submit';
  occurredAt: number;
  durationAwayMs: number | null;
}

export interface AttemptBundle {
  attempt: Attempt;
  questions: AttemptQuestionSnapshot[];
  answers: AttemptAnswer[];
  focusEvents: FocusEventRecord[];
}

export type ValidationIssueCode =
  | 'missing_answer'
  | 'malformed_options'
  | 'duplicate_question'
  | 'empty_question'
  | 'invalid_answer_letter'
  | 'garbled_unicode';

export interface ValidationIssue {
  code: ValidationIssueCode;
  severity: 'error' | 'warning';
  message: string;
}

export interface ParsedDraftQuestion {
  tempId: string;
  sourceNumber: number | null;
  questionText: string;
  options: OptionItem[];
  correctOptionId: string | null;
  explanation: string | null;
  topic: string | null;
  sectionTitle: string | null;
  assetDataUrl?: string | null;
  issues: ValidationIssue[];
}

export interface TopicBreakdown {
  topic: string;
  total: number;
  correct: number;
  wrong: number;
  skipped: number;
  accuracyPct: number;
  netScore: number;
  maxScore: number;
  avgTimeMs: number;
}

export interface AttemptScoreResult {
  score: number;
  maxScore: number;
  negativeMarksLost: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  attemptedCount: number;
  accuracyPct: number;
  percentageScore: number;
  avgTimePerQuestionMs: number;
  topicBreakdown: TopicBreakdown[];
}

export interface AppSettings {
  theme: ThemePreference;
  fontScale: FontScale;
  preferredLanguage: ExamLanguage;
  defaultMarkingCorrect: number;
  defaultMarkingWrong: number;
  defaultMaxFocusExits: number;
  sampleSeeded: boolean;
}

export interface ExamStartConfig {
  mode: AttemptMode;
  instantFeedback: boolean;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  language?: ExamLanguage;
  marksCorrect: number;
  marksWrong: number;
  timingMode: TimingMode;
  totalTimeLimitSec: number | null;
  sectionTimeLimits: Record<string, number>;
  maxFocusExits: number | null;
  questionIdsFilter?: string[];
  parentAttemptId?: string | null;
  titleOverride?: string;
}

export const MARKING_PRESETS: Array<{ label: string; correct: number; wrong: number }> = [
  { label: '+1 / −0.25', correct: 1, wrong: 0.25 },
  { label: '+4 / −1', correct: 4, wrong: 1 },
  { label: '+2 / −0.66', correct: 2, wrong: 0.66 },
  { label: '+1 / 0', correct: 1, wrong: 0 },
];
