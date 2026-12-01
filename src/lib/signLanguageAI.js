/**
 * @fileoverview Central AI Processing Module for SignBridge
 *
 * Provides core translation, recognition, and grammatical adaptation
 * between spoken/written language (English & Hindi) and Indian Sign Language (ISL).
 *
 * @module signLanguageAI
 */

import { getSign, translateSentence, getAllSigns } from "./islDictionary.js";
import { getLetterConfig, isFingerspellSupported } from "./islFingerSpelling.js";

// ---------------------------------------------------------------------------
//  Hindi to English / ISL translation mappings
// ---------------------------------------------------------------------------

const HINDI_TO_ISL_MAP = {
  "नमस्ते": "NAMASTE",
  "नमस्कार": "NAMASTE",
  "धन्यवाद": "THANK YOU",
  "शुक्रिया": "THANK YOU",
  "कृपया": "PLEASE",
  "माफ कीजिए": "SORRY",
  "क्षमा करें": "SORRY",
  "अलविदा": "GOODBYE",
  "आप कैसे हैं": "HOW ARE YOU",
  "तुम कैसे हो": "HOW ARE YOU",
  "मैं ठीक हूँ": "I FINE",
  "मेरा नाम": "MY NAME",
  "आपका नाम": "YOUR NAME",
  "क्या": "WHAT",
  "कहाँ": "WHERE",
  "कब": "WHEN",
  "क्यों": "WHY",
  "कौन": "WHO",
  "कैसे": "HOW",
  "हाँ": "YES",
  "नहीं": "NO",
  "अच्छा": "GOOD",
  "बुरा": "BAD",
  "मदद": "HELP",
  "पानी": "WATER",
  "खाना": "FOOD",
  "स्कूल": "SCHOOL",
  "अध्यापक": "TEACHER",
  "शिक्षक": "TEACHER",
  "छात्र": "STUDENT",
  "किताब": "BOOK",
  "घर": "HOME",
  "दोस्त": "FRIEND",
  "समय": "TIME",
  "आज": "TODAY",
  "कल": "TOMORROW",
  "समझा": "UNDERSTAND",
  "नहीं समझा": "NOT UNDERSTAND",
  "कक्षा": "CLASS",
  "गृहकार्य": "HOMEWORK",
  "परीक्षा": "EXAM",
  "सवाल": "QUESTION",
  "प्रश्न": "QUESTION",
  "उत्तर": "ANSWER",
  "सही": "CORRECT",
  "गलत": "WRONG",
  "सांकेतिक भाषा": "SIGN LANGUAGE",
  "बधिर": "DEAF",
  "सुनना": "HEARING",
};

/**
 * Pre-processes Hindi text by matching common phrases to ISL keywords.
 */
function translateHindiToKeywords(text) {
  let processed = text.trim();
  for (const [hindi, eng] of Object.entries(HINDI_TO_ISL_MAP)) {
    if (processed.includes(hindi)) {
      processed = processed.replace(new RegExp(hindi, "g"), ` ${eng} `);
    }
  }
  return processed;
}

// ---------------------------------------------------------------------------
//  Speech / Text to ISL Translation
// ---------------------------------------------------------------------------

/**
 * Translates input text (English or Hindi) into an ISL-ordered sequence of signs.
 *
 * @param {string} text - Input spoken or typed sentence.
 * @param {"en-IN"|"hi-IN"|"en-US"} [lang="en-IN"] - Input language.
 * @returns {{
 *   originalText: string,
 *   islGloss: string,
 *   signs: Array<{
 *     word: string,
 *     sign: object|null,
 *     type: "word"|"fingerspell",
 *     signingInstructions: string,
 *     animationKeyframes: Array<object>
 *   }>,
 *   unsupportedWords: string[]
 * }}
 */
export function processTextToISL(text, lang = "en-IN") {
  if (!text || typeof text !== "string") {
    return {
      originalText: "",
      islGloss: "",
      signs: [],
      unsupportedWords: [],
    };
  }

  let workingText = text.trim();

  // If Hindi input detected, translate mapped tokens
  if (lang.startsWith("hi") || /[\u0900-\u097F]/.test(workingText)) {
    workingText = translateHindiToKeywords(workingText);
  }

  // Get grammar-reordered ISL sequence
  const rawSequence = translateSentence(workingText);
  const signs = [];
  const unsupportedWords = [];

  for (const item of rawSequence) {
    if (item.sign) {
      // Known ISL word sign
      signs.push({
        word: item.word,
        sign: item.sign,
        type: "word",
        signingInstructions: item.sign.signingInstructions,
        animationKeyframes: item.sign.animationKeyframes || [],
      });
    } else {
      // Word not in direct dictionary -> decompose into ISL fingerspelling sequence
      const letters = item.word.toUpperCase().split("").filter(isFingerspellSupported);
      if (letters.length > 0) {
        for (const ch of letters) {
          const cfg = getLetterConfig(ch);
          signs.push({
            word: ch,
            sign: null,
            type: "fingerspell",
            signingInstructions: cfg?.description || `Fingerspell letter ${ch}`,
            animationKeyframes: [
              {
                time: 0,
                handShape: `letter-${ch}`,
                rightHand: { x: 0.1, y: -0.1, z: 0.2 },
                movement: `ISL letter ${ch}`,
              },
            ],
          });
        }
      } else {
        unsupportedWords.push(item.word);
      }
    }
  }

  const islGloss = signs.map((s) => s.word).join(" ");

  return {
    originalText: text,
    islGloss,
    signs,
    unsupportedWords,
  };
}

// ---------------------------------------------------------------------------
//  Sign -> sentence and sign recognition now live in their own modules:
//    sentenceBuilder.js   signs -> correct English / Hindi sentence
//    signRecognizer.js    camera frames -> signs (steady-hand pipeline)
//    signClassifier.js    trained + built-in sign matching
//  They are re-exported here so older imports keep working.
// ---------------------------------------------------------------------------
export { buildSentence, assembleSentence, suggestWord } from "./sentenceBuilder.js";
export { SignRecognizer } from "./signRecognizer.js";
export { SignModel, getSharedModel } from "./signClassifier.js";
