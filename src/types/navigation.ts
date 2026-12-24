import type { Question, SourceType, ParsedDraftQuestion } from './domain';

export type MainTab = 'home' | 'exams' | 'create' | 'dashboard' | 'settings';

export type AppRoute =
  | { name: 'home' }
  | { name: 'exams'; subject?: string; section?: 'tests' | 'notes' }
  | { name: 'noteDetail'; noteId: string }
  | { name: 'examDetail'; examId: string }
  | {
      name: 'examSetup';
      examId: string | null;
      examTitle: string;
      questions: Question[];
      sections: Array<{ id: string; title: string; sortOrder: number }>;
      defaultCorrect?: number;
      defaultWrong?: number;
      defaultTimeLimitSec?: number | null;
      parentAttemptId?: string | null;
    }
  | { name: 'create' }
  | {
      name: 'createPaste';
      initialText?: string;
      initialKeyText?: string;
      initialTitle?: string;
      editingExamId?: string;
    }
  | { name: 'createPdf' }
  | {
      name: 'importPreview';
      title: string;
      sourceType: SourceType;
      sourceFilename?: string | null;
      drafts: ParsedDraftQuestion[];
      editingExamId?: string;
      pdfFileData?: ArrayBuffer | null;
      garbledNotice?: boolean;
    }
  | { name: 'testRunner'; attemptId: string }
  | { name: 'results'; attemptId: string }
  | { name: 'dashboard' }
  | { name: 'settings' };

export function routeToTab(route: AppRoute): MainTab {
  switch (route.name) {
    case 'home':
      return 'home';
    case 'exams':
    case 'noteDetail':
    case 'examDetail':
    case 'examSetup':
      return 'exams';
    case 'create':
    case 'createPaste':
    case 'createPdf':
    case 'importPreview':
      return 'create';
    case 'dashboard':
    case 'results':
      return 'dashboard';
    case 'settings':
      return 'settings';
    case 'testRunner':
      return 'exams';
  }
}
