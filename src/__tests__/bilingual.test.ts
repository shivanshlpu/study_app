import { describe, expect, it } from 'vitest';
import { detectPaperLanguageTag, extractLanguageText } from '../utils/bilingual';

describe('bilingual extractor & language detection', () => {
  it('splits slash-separated English and Hindi options including units with slashes', () => {
    const opt = 'Pond, Lake, Wetland / तालाब, झील, आर्द्रभूमि';
    expect(extractLanguageText(opt, 'en')).toBe('Pond, Lake, Wetland');
    expect(extractLanguageText(opt, 'hi')).toBe('तालाब, झील, आर्द्रभूमि');
    expect(extractLanguageText(opt, 'bilingual')).toBe(opt);

    const rateOpt = '100 g/m²/yr / 100 ग्राम/मी²/वर्ष';
    expect(extractLanguageText(rateOpt, 'en')).toBe('100 g/m²/yr');
    expect(extractLanguageText(rateOpt, 'hi')).toBe('100 ग्राम/मी²/वर्ष');
  });

  it('splits parenthetical Hindi glosses without mangling nested slashes', () => {
    const opt = 'Aquarium (मछलीघर / एक्वेरियम)';
    expect(extractLanguageText(opt, 'en')).toBe('Aquarium');
    expect(extractLanguageText(opt, 'hi')).toBe('मछलीघर / एक्वेरियम');
  });

  it('splits multi-line stems cleanly into English and Hindi views', () => {
    const stem =
      'Which of the following pairs consists exclusively of aquatic ecosystems?\nनिम्नलिखित में से किस युग्म में केवल जलीय पारितंत्र शामिल हैं?';
    expect(extractLanguageText(stem, 'en')).toBe(
      'Which of the following pairs consists exclusively of aquatic ecosystems?'
    );
    expect(extractLanguageText(stem, 'hi')).toBe(
      'निम्नलिखित में से किस युग्म में केवल जलीय पारितंत्र शामिल हैं?'
    );
  });

  it('preserves monolingual Hindi, Hinglish, and formula-only strings safely', () => {
    const hindiOnly = 'संक्रमण तत्व (Transition Elements) आवर्त सारणी के किस ब्लॉक में स्थित हैं?';
    expect(extractLanguageText(hindiOnly, 'en')).toBe(hindiOnly);
    expect(extractLanguageText(hindiOnly, 'hi')).toBe(hindiOnly);

    const neutral = '0.34 nm';
    expect(extractLanguageText(neutral, 'en')).toBe('0.34 nm');
    expect(extractLanguageText(neutral, 'hi')).toBe('0.34 nm');
  });

  it('detects bilingual vs hindi vs english papers accurately', () => {
    expect(
      detectPaperLanguageTag([
        {
          questionText: 'Who coined Ecosystem?\nपारितंत्र शब्द किसने दिया?',
          options: [
            { id: 'A', label: 'A', text: 'Tansley / टैन्सले' },
            { id: 'B', label: 'B', text: 'Odum / ओडम' },
          ],
        },
        {
          questionText: 'What is NPP?\nNPP क्या है?',
          options: [
            { id: 'A', label: 'A', text: 'Net Primary Productivity / शुद्ध प्राथमिक उत्पादकता' },
            { id: 'B', label: 'B', text: 'GPP' },
          ],
        },
      ])
    ).toBe('bilingual');

    expect(
      detectPaperLanguageTag([
        {
          questionText: 'अमोनिया के एक हाइड्रोजन को प्रतिस्थापित करने पर क्या प्राप्त होता है?',
          options: [
            { id: 'A', label: 'A', text: 'ऐमीन' },
            { id: 'B', label: 'B', text: 'ऐल्कोहॉल' },
          ],
        },
      ])
    ).toBe('hi');
  });
});
