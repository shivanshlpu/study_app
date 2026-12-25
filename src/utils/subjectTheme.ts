import type { ComponentType } from 'react';
import {
  Atom,
  BookOpenText,
  ClipboardList,
  Dna,
  FileCheck2,
  FlaskConical,
  Globe2,
  GraduationCap,
  Landmark,
} from 'lucide-react';

export interface SubjectStyle {
  label: string;
  icon: ComponentType<{ className?: string }>;
  iconBgClass: string;
  badgeClass: string;
  accentBarClass: string;
}

const SUBJECT_STYLES: Record<string, SubjectStyle> = {
  Syllabus: {
    label: 'Syllabus',
    icon: ClipboardList,
    iconBgClass: 'bg-teal-100 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/60',
    accentBarClass: 'bg-teal-500',
  },
  Physics: {
    label: 'Physics',
    icon: Atom,
    iconBgClass: 'bg-violet-100 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300',
    badgeClass: 'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/60',
    accentBarClass: 'bg-violet-500',
  },
  Biology: {
    label: 'Biology',
    icon: Dna,
    iconBgClass: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60',
    accentBarClass: 'bg-emerald-500',
  },
  Chemistry: {
    label: 'Chemistry',
    icon: FlaskConical,
    iconBgClass: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/60',
    accentBarClass: 'bg-indigo-500',
  },
  English: {
    label: 'English',
    icon: BookOpenText,
    iconBgClass: 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60',
    accentBarClass: 'bg-sky-500',
  },
  GK: {
    label: 'General Knowledge',
    icon: Globe2,
    iconBgClass: 'bg-orange-100 text-orange-700 dark:bg-orange-950/70 dark:text-orange-300',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800/60',
    accentBarClass: 'bg-orange-500',
  },
  History: {
    label: 'History',
    icon: Landmark,
    iconBgClass: 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60',
    accentBarClass: 'bg-amber-500',
  },
  PYQ: {
    label: 'PNST PYQ',
    icon: FileCheck2,
    iconBgClass: 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60',
    accentBarClass: 'bg-rose-500',
  },
};

const DEFAULT_STYLE: SubjectStyle = {
  label: 'General',
  icon: GraduationCap,
  iconBgClass: 'bg-[var(--accent-soft)] text-[var(--accent)]',
  badgeClass: 'bg-[var(--accent-soft)] text-[var(--accent)] border-transparent',
  accentBarClass: 'bg-[var(--accent)]',
};

export function getSubjectStyle(subject?: string | null): SubjectStyle {
  if (!subject) return DEFAULT_STYLE;
  return SUBJECT_STYLES[subject.trim()] ?? { ...DEFAULT_STYLE, label: subject.trim() };
}

export function formatLanguageLabel(tag?: 'bilingual' | 'en' | 'hi' | 'hinglish' | null): string {
  if (tag === 'bilingual') return 'Bilingual (EN + हिं)';
  if (tag === 'hi') return 'हिन्दी';
  if (tag === 'hinglish') return 'Hinglish';
  return 'English';
}
