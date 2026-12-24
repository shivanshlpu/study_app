import type { ExamRepository, SaveImportedExamInput } from '../db/repositories/examRepository';
import type { SettingsRepository } from '../db/repositories/settingsRepository';
import { parseExamText } from '../engine/parser/textParser';
import { PRELOADED_EXAMS } from '../data/preloadedExams';

const PRELOADED_LIBRARY_VERSION = '3';

const SAMPLE_EXAM_RAW = `SECTION A: Physics & Chemistry
Q1. What is the SI unit of force?
A) Joule
B) Newton
C) Watt
D) Pascal
Answer: B
Topic: Physics
Explanation: One newton (N) is the force needed to accelerate 1 kg by 1 m/s².

Q2. Which gas is most abundant in Earth's atmosphere?
A) Oxygen
B) Carbon dioxide
C) Nitrogen
D) Argon
Answer: C
Topic: Chemistry
Explanation: Dry air contains roughly 78% nitrogen, 21% oxygen, and 1% other gases.

Q3. What happens to the resistance of a metallic conductor when its temperature increases?
A) Decreases sharply
B) Increases
C) Remains strictly zero
D) Becomes negative
Answer: B
Topic: Physics
Explanation: Higher temperature increases lattice vibrations, causing more frequent electron collisions and higher resistance.

Q4. Which of the following pH values indicates a neutral aqueous solution at 25 °C?
A) 0
B) 5.5
C) 7
D) 14
Answer: C
Topic: Chemistry
Explanation: Pure water at 25 °C has equal H+ and OH− concentrations of 10^-7 M, giving pH 7.

Q5. Which mirror is commonly used as a rear-view mirror in vehicles?
A) Plane mirror
B) Concave mirror
C) Convex mirror
D) Parabolic mirror
Answer: C
Topic: Physics
Explanation: A convex mirror produces an erect, diminished image with a wider field of view.

SECTION B: Biology & General Studies
Q6. Which cell organelle is known as the powerhouse of the cell?
A) Ribosome
B) Mitochondrion
C) Golgi apparatus
D) Lysosome
Answer: B
Topic: Biology
Explanation: Mitochondria generate most of the cell's ATP through aerobic respiration.

Q7. Which vitamin deficiency causes scurvy?
A) Vitamin A
B) Vitamin B12
C) Vitamin C
D) Vitamin D
Answer: C
Topic: Biology
Explanation: Vitamin C (ascorbic acid) is required for collagen synthesis; its deficiency leads to scurvy.

Q8. In which year did the Battle of Plassey take place?
A) 1757
B) 1764
C) 1857
D) 1905
Answer: A
Topic: History
Explanation: The Battle of Plassey was fought on 23 June 1757 between the British East India Company and Siraj-ud-Daulah.

Q9. Which blood group is known as the universal donor for red blood cells?
A) AB+
B) O−
C) A+
D) B−
Answer: B
Topic: Biology
Explanation: O-negative red blood cells lack A, B, and Rh(D) antigens, minimizing transfusion reactions.

Q10. Who was the first Indian woman to win an Olympic medal?
A) Mary Kom
B) P. V. Sindhu
C) Karnam Malleswari
D) Saina Nehwal
Answer: C
Topic: General Studies
Explanation: Weightlifter Karnam Malleswari won bronze at the Sydney 2000 Olympic Games.`;

export async function seedSampleExamIfNeeded(
  examRepo: ExamRepository,
  settingsRepo: SettingsRepository,
  forceRestore = false
): Promise<string | null> {
  const settings = await settingsRepo.getAll();
  const libraryVersion = await settingsRepo.get('preloaded_library_version');

  const needsSample = forceRestore || !settings.sampleSeeded;
  const needsLibrary = forceRestore || libraryVersion !== PRELOADED_LIBRARY_VERSION;

  if (!needsSample && !needsLibrary) {
    return null;
  }

  const batch: SaveImportedExamInput[] = [];

  if (needsLibrary) {
    for (const item of PRELOADED_EXAMS) {
      const parsed = parseExamText(item.rawMarkdown, {
        defaultTopic: item.defaultTopic,
      });
      batch.push({
        forcedExamId: item.id,
        title: item.title,
        description: item.description,
        sourceType: 'sample',
        sourceFilename: item.sourceFilename,
        defaultMarkingCorrect: item.defaultMarkingCorrect,
        defaultMarkingWrong: item.defaultMarkingWrong,
        defaultTimeLimitSec: item.defaultTimeLimitSec,
        subject: item.subject,
        languageTag: item.languageTag,
        isSample: true,
        draftQuestions: parsed.questions,
      });
    }
  }

  let sampleExamForcedId: string | null = null;
  if (needsSample) {
    const parsed = parseExamText(SAMPLE_EXAM_RAW);
    sampleExamForcedId = 'lib_00_quick_starter_10mcq';
    batch.push({
      forcedExamId: sampleExamForcedId,
      title: 'Quick Starter Mock (10 Qs)',
      description:
        'A concise 10-question multi-subject starter test covering Physics, Chemistry, Biology, and History to try Practice or Proctored Exam mode quickly.',
      sourceType: 'sample',
      sourceFilename: 'starter_sample.md',
      defaultMarkingCorrect: 1,
      defaultMarkingWrong: 0.25,
      defaultTimeLimitSec: 600,
      subject: 'General',
      languageTag: 'en',
      isSample: true,
      draftQuestions: parsed.questions,
    });
  }

  const savedIds = await examRepo.saveImportedBatch(batch);

  if (needsSample) {
    await settingsRepo.updateMany({ sampleSeeded: true });
  }
  if (needsLibrary) {
    await settingsRepo.set('preloaded_library_version', PRELOADED_LIBRARY_VERSION);
  }

  return sampleExamForcedId ?? savedIds[0] ?? null;
}
