import {
  buildLessonSpeech,
  matchSpokenAnswerToOption,
  normaliseSpokenAnswer,
} from '../src/services/voiceService';
import { getVoiceMatchFeedback } from '../src/services/quizSession';

describe('VoiceService Tests', () => {
  it('localizes spoken-answer feedback for Hindi and Marathi', () => {
    expect(getVoiceMatchFeedback(true, 'ए', 'A', 'Hindi')).toEqual({
      uiText: 'सुना गया: "ए"। चुना गया विकल्प: "A"।',
      spokenText: 'मैंने A सुना। आपका उत्तर चुन लिया गया है।',
    });
    expect(getVoiceMatchFeedback(false, 'झेड', null, 'Marathi')).toEqual({
      uiText: 'ऐकले: "झेड", पण पर्याय जुळला नाही. कृपया पुन्हा बोला.',
      spokenText: 'कृपया तुमचे उत्तर पुन्हा सांगा.',
    });
  });

  describe('buildLessonSpeech', () => {
    it('creates correct English letter speech', () => {
      const speech = buildLessonSpeech('A', '', 'English');
      expect(speech.text).toBe('This is English letter A.');
      expect(speech.langTag).toBe('en-US');
    });

    it('creates correct English letter speech with explanation', () => {
      const speech = buildLessonSpeech('B', 'Dot 1 and 2 raised', 'English');
      expect(speech.text).toBe('Dot 1 and 2 raised');
      expect(speech.langTag).toBe('en-US');
    });

    it('creates correct English number speech', () => {
      const speech = buildLessonSpeech('1', '', 'English');
      expect(speech.text).toBe('This is number one.');
      expect(speech.langTag).toBe('en-US');
    });

    it('creates correct Hindi letter speech', () => {
      const speech = buildLessonSpeech('A', '', 'Hindi');
      expect(speech.text).toBe('यह अंग्रेज़ी अक्षर A है।');
      expect(speech.langTag).toBe('hi-IN');
    });

    it('creates correct Hindi number speech', () => {
      const speech = buildLessonSpeech('1', '', 'Hindi');
      expect(speech.text).toBe('यह संख्या एक है।');
      expect(speech.langTag).toBe('hi-IN');
    });

    it('creates correct Marathi letter speech', () => {
      const speech = buildLessonSpeech('A', '', 'Marathi');
      expect(speech.text).toBe('हे इंग्रजी अक्षर A आहे.');
      expect(speech.langTag).toBe('mr-IN');
    });

    it('creates correct Marathi letter speech with explanation', () => {
      const speech = buildLessonSpeech('B', 'Dot 1 and 2 raised', 'Marathi');
      expect(speech.text).toBe('Dot 1 and 2 raised');
      expect(speech.langTag).toBe('mr-IN');
    });

    it('creates correct Marathi number speech', () => {
      const speech = buildLessonSpeech('1', '', 'Marathi');
      expect(speech.text).toBe('ही संख्या एक आहे.');
      expect(speech.langTag).toBe('mr-IN');
    });

    it('creates correct Marathi number speech for 2', () => {
      const speech = buildLessonSpeech('2', '', 'Marathi');
      expect(speech.text).toBe('ही संख्या दोन आहे.');
      expect(speech.langTag).toBe('mr-IN');
    });
  });

  describe('normaliseSpokenAnswer', () => {
    it('normalises single letters', () => {
      expect(normaliseSpokenAnswer('a')).toBe('A');
      expect(normaliseSpokenAnswer('B')).toBe('B');
      expect(normaliseSpokenAnswer('letter C')).toBe('C');
      expect(normaliseSpokenAnswer('option d')).toBe('D');
      expect(normaliseSpokenAnswer('The answer is A')).toBe('A');
    });

    it('normalises number digits and words in English', () => {
      expect(normaliseSpokenAnswer('1')).toBe('1');
      expect(normaliseSpokenAnswer('one')).toBe('1');
      expect(normaliseSpokenAnswer('number two')).toBe('2');
      expect(normaliseSpokenAnswer('option three')).toBe('3');
      expect(normaliseSpokenAnswer('five')).toBe('5');
    });

    it('normalises Hindi number words', () => {
      expect(normaliseSpokenAnswer('एक')).toBe('1');
      expect(normaliseSpokenAnswer('दो')).toBe('2');
      expect(normaliseSpokenAnswer('तीन')).toBe('3');
      expect(normaliseSpokenAnswer('चार')).toBe('4');
      expect(normaliseSpokenAnswer('पाँच')).toBe('5');
      expect(normaliseSpokenAnswer('पांच')).toBe('5');
      expect(normaliseSpokenAnswer('सात')).toBe('7');
      expect(normaliseSpokenAnswer('दस')).toBe('10');
    });

    it('normalises Hindi phonetic letter words', () => {
      expect(normaliseSpokenAnswer('ए')).toBe('A');
      expect(normaliseSpokenAnswer('बी')).toBe('B');
      expect(normaliseSpokenAnswer('सी')).toBe('C');
      expect(normaliseSpokenAnswer('डी')).toBe('D');
    });

    it('normalises Hindi phrases with filler words', () => {
      expect(normaliseSpokenAnswer('उत्तर ए')).toBe('A');
      expect(normaliseSpokenAnswer('विकल्प बी')).toBe('B');
      expect(normaliseSpokenAnswer('ऑप्शन सी')).toBe('C');
      expect(normaliseSpokenAnswer('नंबर तीन')).toBe('3');
      expect(normaliseSpokenAnswer('मेरा उत्तर दो है')).toBe('2');
    });

    it('normalises Marathi number words', () => {
      expect(normaliseSpokenAnswer('एक')).toBe('1');
      expect(normaliseSpokenAnswer('दोन')).toBe('2');
      expect(normaliseSpokenAnswer('तीन')).toBe('3');
      expect(normaliseSpokenAnswer('चार')).toBe('4');
      expect(normaliseSpokenAnswer('पाच')).toBe('5');
      expect(normaliseSpokenAnswer('सहा')).toBe('6');
      expect(normaliseSpokenAnswer('सात')).toBe('7');
      expect(normaliseSpokenAnswer('आठ')).toBe('8');
      expect(normaliseSpokenAnswer('नऊ')).toBe('9');
      expect(normaliseSpokenAnswer('दहा')).toBe('10');
      expect(normaliseSpokenAnswer('शून्य')).toBe('0');
    });

    it('normalises Marathi phonetic letter words', () => {
      expect(normaliseSpokenAnswer('ए')).toBe('A');
      expect(normaliseSpokenAnswer('बी')).toBe('B');
      expect(normaliseSpokenAnswer('सी')).toBe('C');
      expect(normaliseSpokenAnswer('डी')).toBe('D');
      expect(normaliseSpokenAnswer('आय')).toBe('I');
      expect(normaliseSpokenAnswer('व्ही')).toBe('V');
      expect(normaliseSpokenAnswer('झेड')).toBe('Z');
    });

    it('normalises Marathi phrases with filler words', () => {
      expect(normaliseSpokenAnswer('पर्याय ए')).toBe('A');
      expect(normaliseSpokenAnswer('उत्तर बी')).toBe('B');
      expect(normaliseSpokenAnswer('माझे उत्तर दोन आहे')).toBe('2');
      expect(normaliseSpokenAnswer('नंबर पाच')).toBe('5');
      expect(normaliseSpokenAnswer('पर्याय सी')).toBe('C');
    });

    it('returns null for empty or unclear input', () => {
      expect(normaliseSpokenAnswer('')).toBeNull();
      expect(normaliseSpokenAnswer('   ')).toBeNull();
      expect(normaliseSpokenAnswer('random unrelated sentence')).toBeNull();
    });
  });

  describe('matchSpokenAnswerToOption', () => {
    const letterOptions = [
      { _id: 'opt-1', label: 'A' },
      { _id: 'opt-2', label: 'B' },
      { _id: 'opt-3', label: 'C' },
      { _id: 'opt-4', label: 'D' },
    ];

    const numberOptions = [
      { _id: 'opt-num-1', label: '1' },
      { _id: 'opt-num-2', label: '2' },
      { _id: 'opt-num-3', label: '3' },
      { _id: 'opt-num-4', label: '4' },
    ];

    it('matches spoken letter to option', () => {
      const match = matchSpokenAnswerToOption('A', letterOptions);
      expect(match).not.toBeNull();
      expect(match?.optionId).toBe('opt-1');
      expect(match?.matchedLabel).toBe('A');
    });

    it('matches spoken "option B" to option B', () => {
      const match = matchSpokenAnswerToOption('option b', letterOptions);
      expect(match).not.toBeNull();
      expect(match?.optionId).toBe('opt-2');
      expect(match?.matchedLabel).toBe('B');
    });

    it('matches spoken "one" to option 1', () => {
      const match = matchSpokenAnswerToOption('one', numberOptions);
      expect(match).not.toBeNull();
      expect(match?.optionId).toBe('opt-num-1');
      expect(match?.matchedLabel).toBe('1');
    });

    it('matches Hindi spoken "ए" and "उत्तर ए" to option A', () => {
      const match1 = matchSpokenAnswerToOption('ए', letterOptions);
      expect(match1).not.toBeNull();
      expect(match1?.optionId).toBe('opt-1');
      expect(match1?.matchedLabel).toBe('A');

      const match2 = matchSpokenAnswerToOption('उत्तर ए', letterOptions);
      expect(match2).not.toBeNull();
      expect(match2?.optionId).toBe('opt-1');
      expect(match2?.matchedLabel).toBe('A');
    });

    it('matches Hindi spoken "विकल्प बी" to option B', () => {
      const match = matchSpokenAnswerToOption('विकल्प बी', letterOptions);
      expect(match).not.toBeNull();
      expect(match?.optionId).toBe('opt-2');
      expect(match?.matchedLabel).toBe('B');
    });

    it('matches Hindi spoken "तीन" and "नंबर चार" to number options', () => {
      const match1 = matchSpokenAnswerToOption('तीन', numberOptions);
      expect(match1).not.toBeNull();
      expect(match1?.optionId).toBe('opt-num-3');
      expect(match1?.matchedLabel).toBe('3');

      const match2 = matchSpokenAnswerToOption('नंबर चार', numberOptions);
      expect(match2).not.toBeNull();
      expect(match2?.optionId).toBe('opt-num-4');
      expect(match2?.matchedLabel).toBe('4');
    });

    it('matches Marathi spoken "पर्याय ए" and "उत्तर ए" to option A', () => {
      const match1 = matchSpokenAnswerToOption('पर्याय ए', letterOptions);
      expect(match1).not.toBeNull();
      expect(match1?.optionId).toBe('opt-1');
      expect(match1?.matchedLabel).toBe('A');

      const match2 = matchSpokenAnswerToOption('उत्तर ए', letterOptions);
      expect(match2).not.toBeNull();
      expect(match2?.optionId).toBe('opt-1');
      expect(match2?.matchedLabel).toBe('A');
    });

    it('matches Marathi spoken "पर्याय बी" to option B', () => {
      const match = matchSpokenAnswerToOption('पर्याय बी', letterOptions);
      expect(match).not.toBeNull();
      expect(match?.optionId).toBe('opt-2');
      expect(match?.matchedLabel).toBe('B');
    });

    it('matches Marathi spoken "दोन" and "माझे उत्तर दोन आहे" to number option 2', () => {
      const match1 = matchSpokenAnswerToOption('दोन', numberOptions);
      expect(match1).not.toBeNull();
      expect(match1?.optionId).toBe('opt-num-2');
      expect(match1?.matchedLabel).toBe('2');

      const match2 = matchSpokenAnswerToOption('माझे उत्तर दोन आहे', numberOptions);
      expect(match2).not.toBeNull();
      expect(match2?.optionId).toBe('opt-num-2');
      expect(match2?.matchedLabel).toBe('2');
    });

    it('returns null when speech does not match any available option', () => {
      const match = matchSpokenAnswerToOption('Z', letterOptions);
      expect(match).toBeNull();
    });

    it('returns null when speech is unclear', () => {
      const match = matchSpokenAnswerToOption('what is this', letterOptions);
      expect(match).toBeNull();
    });
  });
});
