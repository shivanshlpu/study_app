import {
  note01,
  note02,
  note03,
  note04,
  note05,
  note06,
  note07,
  note08,
  note09,
} from './bundledStudyNotes';

export type StudyNoteSubject =
  | 'Syllabus'
  | 'Physics'
  | 'Chemistry'
  | 'Biology'
  | 'English'
  | 'GK'
  | 'History';

export type StudyNoteCategory = 'syllabus' | 'formulas' | 'notes';

export interface StudyNotePoint {
  number: number;
  text: string;
}

export interface StudyNoteSection {
  id: string;
  title: string;
  points: StudyNotePoint[];
}

export interface StudyNoteDef {
  id: string;
  title: string;
  subtitle: string;
  subject: StudyNoteSubject;
  category: StudyNoteCategory;
  medium: 'Hindi' | 'English' | 'Bilingual';
  sourceLabel: string;
  relatedExamId?: string | null;
  relatedExamLabel?: string | null;
  sections: StudyNoteSection[];
  totalPoints: number;
}

export function getNoteCategoryLabel(category: StudyNoteCategory): string {
  if (category === 'syllabus') return 'Official Syllabus';
  if (category === 'formulas') return 'Notes & Formulas';
  return 'Revision Notes';
}

function parseStudyNoteSections(rawMarkdown: string): StudyNoteSection[] {
  const lines = rawMarkdown.replace(/\r\n/g, '\n').split('\n');
  const sections: StudyNoteSection[] = [];
  let current: StudyNoteSection | null = null;
  let fallbackCounter = 1;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('# ') || trimmed.startsWith('**Subject:')) {
      continue;
    }

    if (trimmed.startsWith('## ')) {
      const title = trimmed.slice(3).trim();
      current = {
        id: `sec_${sections.length + 1}`,
        title,
        points: [],
      };
      sections.push(current);
      continue;
    }

    const numMatch = trimmed.match(/^(\d+)\.\s+(.+)$/);
    if (numMatch) {
      if (!current) {
        current = { id: 'sec_1', title: 'Key Revision Points', points: [] };
        sections.push(current);
      }
      current.points.push({
        number: Number.parseInt(numMatch[1], 10),
        text: numMatch[2].trim(),
      });
      continue;
    }

    // Preserve markdown formula rows (= Label :: Formula) and sub-bullets (- item) on separate lines
    if (current && current.points.length > 0) {
      const last = current.points[current.points.length - 1];
      if (trimmed.startsWith('- ') || trimmed.startsWith('= ')) {
        last.text = `${last.text}\n${trimmed}`;
      } else {
        last.text = `${last.text} ${trimmed}`;
      }
    } else {
      if (!current) {
        current = { id: 'sec_1', title: 'Overview', points: [] };
        sections.push(current);
      }
      current.points.push({
        number: fallbackCounter++,
        text: trimmed,
      });
    }
  }

  return sections;
}

function buildNote(
  meta: Omit<StudyNoteDef, 'sections' | 'totalPoints'>,
  rawMarkdown: string
): StudyNoteDef {
  const sections = parseStudyNoteSections(rawMarkdown);
  const totalPoints = sections.reduce((sum, s) => sum + s.points.length, 0);
  return {
    ...meta,
    sections,
    totalPoints,
  };
}

export const STUDY_NOTES: StudyNoteDef[] = [
  buildNote(
    {
      id: 'note_04_mp_bsc_nursing_syllabus',
      title: 'MP BSc Nursing (MP PNST) — Official Exam Pattern & Full Syllabus',
      subtitle:
        'Subject-wise and Unit-wise Blueprint (Physics, Chemistry, Biology, General English & MP GK) + Daily Revision Plan',
      subject: 'Syllabus',
      category: 'syllabus',
      medium: 'English',
      sourceLabel: 'MPESB PNST Exam Guide',
      relatedExamId: null,
      relatedExamLabel: null,
    },
    note04
  ),
  buildNote(
    {
      id: 'note_05_physics_unit_notes_and_formulas',
      title: 'Physics — Complete Unit-Wise Short Notes & Essential Formula Sheet',
      subtitle:
        'Units 1–14: Constants, Dimensions, Mechanics, Thermal, Waves, Electrostatics, Current, Magnetism, EMI/AC, Optics, Modern Physics & Semiconductors',
      subject: 'Physics',
      category: 'formulas',
      medium: 'English',
      sourceLabel: 'MP PNST Daily Revision',
      relatedExamId: null,
      relatedExamLabel: null,
    },
    note05
  ),
  buildNote(
    {
      id: 'note_06_chemistry_unit_notes_and_formulas',
      title: 'Chemistry — Unit-Wise Short Notes & Essential Formula Sheet',
      subtitle:
        'Units 1–10: Mole Concept, Trends, Thermodynamics, Equilibrium, Nernst, Kinetics, Coordination, Named Reactions & Biomolecules',
      subject: 'Chemistry',
      category: 'formulas',
      medium: 'English',
      sourceLabel: 'MP PNST Daily Revision',
      relatedExamId: 'lib_08_df_block_set1',
      relatedExamLabel: 'Practice Chemistry Topic MCQs',
    },
    note06
  ),
  buildNote(
    {
      id: 'note_07_biology_unit_short_notes',
      title: 'Biology (Botany & Zoology) — All 10 NCERT Units Short Notes',
      subtitle:
        'High-Yield Daily Revision: Classification, Cell Cycle, Photosynthesis, Human Physiology, Genetics, Diseases, Biotech & Ecology',
      subject: 'Biology',
      category: 'notes',
      medium: 'English',
      sourceLabel: 'MP PNST Daily Revision',
      relatedExamId: 'lib_17_human_health_diseases_ncert',
      relatedExamLabel: 'Practice Human Health & Diseases MCQs',
    },
    note07
  ),
  buildNote(
    {
      id: 'note_08_english_unit_short_notes',
      title: 'General English — Grammar Rules, Voice, Narration & Vocabulary Notes',
      subtitle:
        'Daily Quick Rules: Articles, Tenses, Subject-Verb Agreement, Degrees of Comparison, Fixed Prepositions & Spelling Traps',
      subject: 'English',
      category: 'notes',
      medium: 'English',
      sourceLabel: 'MP PNST Daily Revision',
      relatedExamId: 'lib_18_english_degrees_of_comparison',
      relatedExamLabel: 'Practice English Degrees & Grammar MCQs',
    },
    note08
  ),
  buildNote(
    {
      id: 'note_09_gk_and_mp_nursing_notes',
      title: 'General Knowledge & MP State Highlights — Daily Nursing Revision Notes',
      subtitle:
        'MP Geography, Tiger Reserves & Tribes, Indian Polity Articles, Clinical Normal Values, Vaccines & Important Health Days',
      subject: 'GK',
      category: 'notes',
      medium: 'English',
      sourceLabel: 'MP PNST & Health GK',
      relatedExamId: null,
      relatedExamLabel: null,
    },
    note09
  ),
  buildNote(
    {
      id: 'note_01_aldehydes_ketones_acids',
      title: 'ऐल्डिहाइड, कीटोन एवं कार्बोक्सिलिक अम्ल — 100 वन-लाइनर नोट्स',
      subtitle: 'Chapter Revision One-Liners: IUPAC, Named Reactions, Tests & Acidity Order',
      subject: 'Chemistry',
      category: 'notes',
      medium: 'Hindi',
      sourceLabel: 'Sajal Academy (Yash Sir)',
      relatedExamId: 'lib_14_aldehydes_ketones_acids',
      relatedExamLabel: 'Practice 100 MCQs on This Chapter',
    },
    note01
  ),
  buildNote(
    {
      id: 'note_02_amines_ncert_lines',
      title: 'ऐमीन (Amines) — 100 महत्वपूर्ण NCERT रिवीजन पंक्तियाँ',
      subtitle: 'NCERT High-Yield Notes: Basicity, Gabriel, Hinsberg, Carbylamine & Diazonium Salts',
      subject: 'Chemistry',
      category: 'notes',
      medium: 'Hindi',
      sourceLabel: 'Sajal Academy (Yash Sir)',
      relatedExamId: 'lib_15_amines_ncert',
      relatedExamLabel: 'Practice 100 NCERT Amines MCQs',
    },
    note02
  ),
  buildNote(
    {
      id: 'note_03_inductive_electromeric',
      title: 'प्रेरणिक (+I/−I) एवं इलेक्ट्रोमेरिक (+E/−E) प्रभाव — नियम व व्याख्या',
      subtitle: 'Concept Notes & 10 Rules: Acidic Strength, Carbocation Stability & Electronic Effects',
      subject: 'Chemistry',
      category: 'notes',
      medium: 'Hindi',
      sourceLabel: 'Sajal Academy (Yash Sir)',
      relatedExamId: 'lib_13_inductive_electromeric',
      relatedExamLabel: 'Practice 10 Concept Questions',
    },
    note03
  ),
];
