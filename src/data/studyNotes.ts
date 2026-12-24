import type { ExamLanguage } from '../types/domain';
import {
  note01En,
  note01Hi,
  note02En,
  note02Hi,
  note03En,
  note03Hi,
  note04En,
  note04Hi,
  note05En,
  note05Hi,
  note06En,
  note06Hi,
  note07En,
  note07Hi,
  note08En,
  note08Hi,
  note09En,
  note09Hi,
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
  titleHi: string;
  subtitle: string;
  subtitleHi: string;
  subject: StudyNoteSubject;
  category: StudyNoteCategory;
  medium: 'Hindi' | 'English' | 'Bilingual';
  sourceLabel: string;
  relatedExamId?: string | null;
  relatedExamLabel?: string | null;
  relatedExamLabelHi?: string | null;
  sections: StudyNoteSection[];
  sectionsHi: StudyNoteSection[];
  totalPoints: number;
}

export function getNoteCategoryLabel(category: StudyNoteCategory, lang: ExamLanguage = 'en'): string {
  if (lang === 'hi') {
    if (category === 'syllabus') return 'आधिकारिक पाठ्यक्रम';
    if (category === 'formulas') return 'नोट्स एवं सूत्र';
    return 'रिवीजन नोट्स';
  }
  if (category === 'syllabus') return 'Official Syllabus';
  if (category === 'formulas') return 'Notes & Formulas';
  return 'Revision Notes';
}

export function getLocalizedNoteMeta(note: StudyNoteDef, lang: ExamLanguage) {
  if (lang === 'hi') {
    return {
      title: note.titleHi,
      subtitle: note.subtitleHi,
      relatedExamLabel: note.relatedExamLabelHi ?? note.relatedExamLabel ?? null,
    };
  }
  return {
    title: note.title,
    subtitle: note.subtitle,
    relatedExamLabel: note.relatedExamLabel ?? null,
  };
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
  meta: Omit<StudyNoteDef, 'sections' | 'sectionsHi' | 'totalPoints'>,
  rawMarkdownEn: string,
  rawMarkdownHi: string
): StudyNoteDef {
  const sections = parseStudyNoteSections(rawMarkdownEn);
  const sectionsHi = parseStudyNoteSections(rawMarkdownHi);
  const totalPoints = sections.reduce((sum, s) => sum + s.points.length, 0);
  return {
    ...meta,
    sections,
    sectionsHi,
    totalPoints,
  };
}

export const STUDY_NOTES: StudyNoteDef[] = [
  buildNote(
    {
      id: 'note_04_mp_bsc_nursing_syllabus',
      title: 'MP BSc Nursing (MP PNST) — Official Exam Pattern & Full Syllabus',
      titleHi: 'एमपी बी.एस.सी. नर्सिंग (MP PNST) — परीक्षा प्रारूप एवं सम्पूर्ण पाठ्यक्रम',
      subtitle:
        'Subject-wise and Unit-wise Blueprint (Physics, Chemistry, Biology, General English & MP GK) + Daily Revision Plan',
      subtitleHi:
        'भौतिक, रसायन, जीव विज्ञान, सामान्य अंग्रेज़ी व MP सामान्य ज्ञान का संपूर्ण इकाई-वार पाठ्यक्रम एवं दैनिक योजना',
      subject: 'Syllabus',
      category: 'syllabus',
      medium: 'Bilingual',
      sourceLabel: 'MPESB PNST Exam Guide',
      relatedExamId: null,
      relatedExamLabel: null,
      relatedExamLabelHi: null,
    },
    note04En,
    note04Hi
  ),
  buildNote(
    {
      id: 'note_05_physics_unit_notes_and_formulas',
      title: 'Physics — Complete Unit-Wise Short Notes & Essential Formula Sheet',
      titleHi: 'भौतिक विज्ञान — संपूर्ण इकाई-वार शॉर्ट नोट्स एवं सूत्र पुस्तिका',
      subtitle:
        'Units 1–14: Constants, Dimensions, Mechanics, Thermal, Waves, Electrostatics, Current, Magnetism, EMI/AC, Optics, Modern Physics & Semiconductors',
      subtitleHi:
        'इकाई 1–14: नियतांक, विमाएँ, यांत्रिकी, ऊष्मागतिकी, तरंगें, स्थिरवैद्युतिकी, धारा, चुंबकत्व, AC, प्रकाशिकी एवं अर्धचालक सूत्र',
      subject: 'Physics',
      category: 'formulas',
      medium: 'Bilingual',
      sourceLabel: 'MP PNST Daily Revision',
      relatedExamId: null,
      relatedExamLabel: null,
      relatedExamLabelHi: null,
    },
    note05En,
    note05Hi
  ),
  buildNote(
    {
      id: 'note_06_chemistry_unit_notes_and_formulas',
      title: 'Chemistry — Unit-Wise Short Notes & Essential Formula Sheet',
      titleHi: 'रसायन विज्ञान — इकाई-वार शॉर्ट नोट्स एवं संपूर्ण सूत्र पुस्तिका',
      subtitle:
        'Units 1–10: Mole Concept, Trends, Thermodynamics, Equilibrium, Nernst, Kinetics, Coordination, Named Reactions & Biomolecules',
      subtitleHi:
        'इकाई 1–10: मोल, आवर्त अपवाद, ऊष्मागतिकी, साम्य, नर्न्स्ट समीकरण, बलगतिकी, संकुल, नाम अभिक्रियाएँ व जैव-अणु',
      subject: 'Chemistry',
      category: 'formulas',
      medium: 'Bilingual',
      sourceLabel: 'MP PNST Daily Revision',
      relatedExamId: 'lib_08_df_block_set1',
      relatedExamLabel: 'Practice Chemistry Topic MCQs',
      relatedExamLabelHi: 'रसायन विज्ञान अभ्यास प्रश्न हल करें',
    },
    note06En,
    note06Hi
  ),
  buildNote(
    {
      id: 'note_07_biology_unit_short_notes',
      title: 'Biology (Botany & Zoology) — All 10 NCERT Units Short Notes',
      titleHi: 'जीव विज्ञान (वनस्पति व प्राणी विज्ञान) — सभी 10 NCERT इकाई शॉर्ट नोट्स',
      subtitle:
        'Units 1–10 Complete Daily Notes: Diversity, Anatomy, Enzymes, Plant/Human Physiology (206 Bones, Eye/Ear, Hormones), Genetics, Diseases, Biotech & Ecology',
      subtitleHi:
        'इकाई 1–10 संपूर्ण नोट्स: विविधता, ऊतक, एंजाइम, मानव कार्यिकी (206 अस्थियाँ, नेत्र/कर्ण, हार्मोन), आनुवंशिकी, रोग, जैव प्रौद्योगिकी व पारिस्थितिकी',
      subject: 'Biology',
      category: 'notes',
      medium: 'Bilingual',
      sourceLabel: 'MP PNST Daily Revision',
      relatedExamId: 'lib_17_human_health_diseases_ncert',
      relatedExamLabel: 'Practice Human Health & Diseases MCQs',
      relatedExamLabelHi: 'मानव स्वास्थ्य एवं रोग MCQ अभ्यास करें',
    },
    note07En,
    note07Hi
  ),
  buildNote(
    {
      id: 'note_08_english_unit_short_notes',
      title: 'General English — Grammar Rules, Voice, Narration & Vocabulary Notes',
      titleHi: 'सामान्य अंग्रेज़ी — व्याकरण नियम, Voice, Narration व शब्दावली नोट्स',
      subtitle:
        'Daily Quick Rules: Articles, Tenses, Subject-Verb Agreement, Degrees of Comparison, Fixed Prepositions & Spelling Traps',
      subtitleHi:
        'हिन्दी में आसान नियम: Articles, Tenses, Subject-Verb Agreement, Degrees, Prepositions व वर्तनी सुधार',
      subject: 'English',
      category: 'notes',
      medium: 'Bilingual',
      sourceLabel: 'MP PNST Daily Revision',
      relatedExamId: 'lib_18_english_degrees_of_comparison',
      relatedExamLabel: 'Practice English Degrees & Grammar MCQs',
      relatedExamLabelHi: 'सामान्य अंग्रेज़ी व्याकरण MCQ अभ्यास करें',
    },
    note08En,
    note08Hi
  ),
  buildNote(
    {
      id: 'note_09_gk_and_mp_nursing_notes',
      title: 'General Knowledge & MP State Highlights — Complete 8-Unit Notes',
      titleHi: 'सामान्य ज्ञान एवं मध्य प्रदेश नर्सिंग — संपूर्ण 8-इकाई रिवीजन नोट्स',
      subtitle:
        'Units 1–8 Complete GK: MP 55 Districts/Rivers/Parks, History, 12 Schedules/Polity, Geography/ISRO/HQs, Nursing Vitals/UIP Vaccines, Awards & Full Health Calendar',
      subtitleHi:
        'इकाई 1–8 संपूर्ण GK: मप्र 55 ज़िले/नदियाँ/उद्यान, इतिहास, 12 अनुसूचियाँ/संविधान, ISRO/संगठन, नर्सिंग वाइटल्स/UIP टीके, पुरस्कार व संपूर्ण दिवस कैलेंडर',
      subject: 'GK',
      category: 'notes',
      medium: 'Bilingual',
      sourceLabel: 'MP PNST & Health GK',
      relatedExamId: null,
      relatedExamLabel: null,
      relatedExamLabelHi: null,
    },
    note09En,
    note09Hi
  ),
  buildNote(
    {
      id: 'note_01_aldehydes_ketones_acids',
      title: 'Aldehydes, Ketones & Carboxylic Acids — 100 One-Liner Notes',
      titleHi: 'ऐल्डिहाइड, कीटोन एवं कार्बोक्सिलिक अम्ल — 100 वन-लाइनर नोट्स',
      subtitle: 'Chapter Revision One-Liners: IUPAC, Named Reactions, Tests & Acidity Order',
      subtitleHi: 'अध्याय रिवीजन वन-लाइनर्स: IUPAC नामकरण, प्रमुख नाम अभिक्रियाएँ, परीक्षण व अम्लीयता क्रम',
      subject: 'Chemistry',
      category: 'notes',
      medium: 'Bilingual',
      sourceLabel: 'Sajal Academy (Yash Sir)',
      relatedExamId: 'lib_14_aldehydes_ketones_acids',
      relatedExamLabel: 'Practice 100 MCQs on This Chapter',
      relatedExamLabelHi: 'इस अध्याय के 100 MCQ हल करें',
    },
    note01En,
    note01Hi
  ),
  buildNote(
    {
      id: 'note_02_amines_ncert_lines',
      title: 'Amines — 100 High-Yield NCERT Revision Lines',
      titleHi: 'ऐमीन (Amines) — 100 महत्वपूर्ण NCERT रिवीजन पंक्तियाँ',
      subtitle: 'NCERT High-Yield Notes: Basicity, Gabriel, Hinsberg, Carbylamine & Diazonium Salts',
      subtitleHi: 'NCERT महत्वपूर्ण नोट्स: क्षारीयता क्रम, गैब्रियल, हिंसबर्ग, कार्बिलऐमीन व डाइऐजोनियम लवण',
      subject: 'Chemistry',
      category: 'notes',
      medium: 'Bilingual',
      sourceLabel: 'Sajal Academy (Yash Sir)',
      relatedExamId: 'lib_15_amines_ncert',
      relatedExamLabel: 'Practice 100 NCERT Amines MCQs',
      relatedExamLabelHi: 'ऐमीन के 100 NCERT MCQ हल करें',
    },
    note02En,
    note02Hi
  ),
  buildNote(
    {
      id: 'note_03_inductive_electromeric',
      title: 'Inductive (+I/−I) & Electromeric (+E/−E) Effects — Rules & Notes',
      titleHi: 'प्रेरणिक (+I/−I) एवं इलेक्ट्रोमेरिक (+E/−E) प्रभाव — नियम व व्याख्या',
      subtitle: 'Concept Notes & 10 Rules: Acidic Strength, Carbocation Stability & Electronic Effects',
      subtitleHi: 'अवधारणा नोट्स व 10 नियम: अम्लीय प्रबलता, कार्बोकैटायन स्थायित्व एवं इलेक्ट्रॉनिक प्रभाव',
      subject: 'Chemistry',
      category: 'notes',
      medium: 'Bilingual',
      sourceLabel: 'Sajal Academy (Yash Sir)',
      relatedExamId: 'lib_13_inductive_electromeric',
      relatedExamLabel: 'Practice 10 Concept Questions',
      relatedExamLabelHi: '10 अवधारणात्मक प्रश्न हल करें',
    },
    note03En,
    note03Hi
  ),
];
