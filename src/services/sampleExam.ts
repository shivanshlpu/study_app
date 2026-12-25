import type { ExamRepository, SaveImportedExamInput } from '../db/repositories/examRepository';
import type { SettingsRepository } from '../db/repositories/settingsRepository';
import { parseExamText } from '../engine/parser/textParser';
import { PRELOADED_EXAMS } from '../data/preloadedExams';

const PRELOADED_LIBRARY_VERSION = '7';

const SAMPLE_EXAM_RAW = `SECTION A: Physics & Chemistry / भौतिक एवं रसायन विज्ञान
Q1. What is the SI unit of force?
बल का SI मात्रक क्या है?
A) Joule / जूल
B) Newton / न्यूटन
C) Watt / वाट
D) Pascal / पास्कल
Answer: B
Topic: Physics / भौतिक विज्ञान
Explanation: One newton (N) is the force needed to accelerate 1 kg by 1 m/s². / एक न्यूटन (N) वह बल है जो 1 kg द्रव्यमान में 1 m/s² का त्वरण उत्पन्न करता है।

Q2. Which gas is most abundant in Earth's atmosphere?
पृथ्वी के वायुमंडल में कौन-सी गैस सर्वाधिक मात्रा में पाई जाती है?
A) Oxygen / ऑक्सीजन
B) Carbon dioxide / कार्बन डाइऑक्साइड
C) Nitrogen / नाइट्रोजन
D) Argon / आर्गन
Answer: C
Topic: Chemistry / रसायन विज्ञान
Explanation: Dry air contains roughly 78% nitrogen, 21% oxygen, and 1% other gases. / शुष्क वायु में लगभग 78% नाइट्रोजन, 21% ऑक्सीजन तथा 1% अन्य गैसें होती हैं।

Q3. What happens to the resistance of a metallic conductor when its temperature increases?
तापमान बढ़ने पर किसी धात्विक चालक के प्रतिरोध पर क्या प्रभाव पड़ता है?
A) Decreases sharply / तेजी से घटता है
B) Increases / बढ़ता है
C) Remains strictly zero / सदैव शून्य रहता है
D) Becomes negative / ऋणात्मक हो जाता है
Answer: B
Topic: Physics / भौतिक विज्ञान
Explanation: Higher temperature increases lattice vibrations, causing more frequent electron collisions and higher resistance. / ताप बढ़ने से आयनों के कंपन व इलेक्ट्रॉनों की टक्करें बढ़ती हैं, जिससे प्रतिरोध बढ़ता है।

Q4. Which of the following pH values indicates a neutral aqueous solution at 25 °C?
25 °C पर निम्नलिखित में से कौन-सा pH मान उदासीन जलीय विलयन को दर्शाता है?
A) 0
B) 5.5
C) 7
D) 14
Answer: C
Topic: Chemistry / रसायन विज्ञान
Explanation: Pure water at 25 °C has equal H+ and OH− concentrations of 10^-7 M, giving pH 7. / 25 °C पर शुद्ध जल में H+ और OH− की सांद्रता 10^-7 M बराबर होती है, जिससे pH = 7 होता है।

Q5. Which mirror is commonly used as a rear-view mirror in vehicles?
वाहनों में पीछे का दृश्य देखने के लिए किस दर्पण का उपयोग किया जाता है?
A) Plane mirror / समतल दर्पण
B) Concave mirror / अवतल दर्पण
C) Convex mirror / उत्तल दर्पण
D) Parabolic mirror / परवलयिक दर्पण
Answer: C
Topic: Physics / भौतिक विज्ञान
Explanation: A convex mirror produces an erect, diminished image with a wider field of view. / उत्तल दर्पण सीधा, छोटा प्रतिबिंब और विस्तृत दृष्टि क्षेत्र प्रदान करता है।

SECTION B: Biology & General Studies / जीव विज्ञान एवं सामान्य अध्ययन
Q6. Which cell organelle is known as the powerhouse of the cell?
किस कोशिकांग को कोशिका का 'पावरहाउस' (ऊर्जा गृह) कहा जाता है?
A) Ribosome / राइबोसोम
B) Mitochondrion / माइटोकॉन्ड्रिया
C) Golgi apparatus / गॉल्जीकाय
D) Lysosome / लाइसोसोम
Answer: B
Topic: Biology / जीव विज्ञान
Explanation: Mitochondria generate most of the cell's ATP through aerobic respiration. / माइटोकॉन्ड्रिया वायवीय श्वसन द्वारा कोशिका के अधिकांश ATP का निर्माण करते हैं।

Q7. Which vitamin deficiency causes scurvy?
किस विटामिन की कमी से स्कर्वी रोग होता है?
A) Vitamin A / विटामिन A
B) Vitamin B12 / विटामिन B12
C) Vitamin C / विटामिन C
D) Vitamin D / विटामिन D
Answer: C
Topic: Biology / जीव विज्ञान
Explanation: Vitamin C (ascorbic acid) is required for collagen synthesis; its deficiency leads to scurvy. / विटामिन C (एस्कॉर्बिक अम्ल) कोलेजन संश्लेषण हेतु आवश्यक है; इसकी कमी से स्कर्वी होता है।

Q8. In which year did the Battle of Plassey take place?
प्लासी का युद्ध किस वर्ष हुआ था?
A) 1757
B) 1764
C) 1857
D) 1905
Answer: A
Topic: History / इतिहास
Explanation: The Battle of Plassey was fought on 23 June 1757 between the British East India Company and Siraj-ud-Daulah. / प्लासी का युद्ध 23 जून 1757 को ब्रिटिश ईस्ट इंडिया कंपनी और नवाब सिराजुद्दौला के बीच लड़ा गया था।

Q9. Which blood group is known as the universal donor for red blood cells?
लाल रक्त कणिकाओं (RBC) के लिए किस रक्त समूह को सार्वत्रिक दाता कहा जाता है?
A) AB+
B) O−
C) A+
D) B−
Answer: B
Topic: Biology / जीव विज्ञान
Explanation: O-negative red blood cells lack A, B, and Rh(D) antigens, minimizing transfusion reactions. / O-नेगेटिव RBC में A, B और Rh(D) प्रतिजन अनुपस्थित होते हैं, जिससे यह सार्वत्रिक दाता है।

Q10. Who was the first Indian woman to win an Olympic medal?
ओलंपिक पदक जीतने वाली प्रथम भारतीय महिला कौन थीं?
A) Mary Kom / मैरी कॉम
B) P. V. Sindhu / पी. वी. सिंधु
C) Karnam Malleswari / कर्णम मल्लेश्वरी
D) Saina Nehwal / साइना नेहवाल
Answer: C
Topic: General Studies / सामान्य अध्ययन
Explanation: Weightlifter Karnam Malleswari won bronze at the Sydney 2000 Olympic Games. / भारोत्तोलक कर्णम मल्लेश्वरी ने सिडनी 2000 ओलंपिक में कांस्य पदक जीता था।`;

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
  const existingIds = forceRestore ? new Set<string>() : await examRepo.listExamIds();
  const isIncrementalUpgrade =
    !forceRestore && (libraryVersion === '5' || libraryVersion === '6');

  if (needsLibrary) {
    for (const item of PRELOADED_EXAMS) {
      if (isIncrementalUpgrade && existingIds.has(item.id)) {
        continue;
      }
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
  const starterId = 'lib_00_quick_starter_10mcq';
  const shouldSeedStarter =
    forceRestore || !existingIds.has(starterId) || (needsLibrary && !isIncrementalUpgrade);
  if (shouldSeedStarter) {
    const parsed = parseExamText(SAMPLE_EXAM_RAW);
    sampleExamForcedId = starterId;
    batch.push({
      forcedExamId: sampleExamForcedId,
      title: 'Quick Starter Mock (10 Qs)',
      description:
        'A concise 10-question bilingual starter test covering Physics, Chemistry, Biology, and History to try Practice or Proctored Exam mode quickly.',
      sourceType: 'sample',
      sourceFilename: 'starter_sample.md',
      defaultMarkingCorrect: 1,
      defaultMarkingWrong: 0.25,
      defaultTimeLimitSec: 600,
      subject: 'General',
      languageTag: 'bilingual',
      isSample: true,
      draftQuestions: parsed.questions,
    });
  }

  const savedIds = batch.length > 0 ? await examRepo.saveImportedBatch(batch) : [];

  if (needsSample) {
    await settingsRepo.updateMany({ sampleSeeded: true });
  }
  if (needsLibrary) {
    await settingsRepo.set('preloaded_library_version', PRELOADED_LIBRARY_VERSION);
  }

  return sampleExamForcedId ?? savedIds[0] ?? null;
}
