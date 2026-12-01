/**
 * @fileoverview Word list used to turn recognised signs into correct sentences.
 *
 * Every sign (gloss) has a part of speech and its English / Hindi forms.
 * The sentence builder (sentenceBuilder.js) reads this list.
 *
 * To teach SignBridge a new word, add one line in the right section below.
 *
 * @module islLexicon
 */

const LEX = {};
const add = (gloss, entry) => {
  LEX[gloss] = { gloss, ...entry };
};

// ---------------------------------------------------------------------------
//  Pronouns and possessives
// ---------------------------------------------------------------------------
// [gloss, subject, object, hindi subject, hindi dative, "be" form, hindi "be", gender, plural]
[
  ["I", "I", "me", "मैं", "मुझे", "am", "हूँ", "m", false],
  ["YOU", "you", "you", "आप", "आपको", "are", "हैं", "m", true],
  ["HE", "he", "him", "वह", "उसे", "is", "है", "m", false],
  ["SHE", "she", "her", "वह", "उसे", "is", "है", "f", false],
  ["WE", "we", "us", "हम", "हमें", "are", "हैं", "m", true],
  ["THEY", "they", "them", "वे", "उन्हें", "are", "हैं", "m", true],
  ["IT", "it", "it", "यह", "इसे", "is", "है", "m", false],
].forEach(([g, subj, obj, hi, hiDat, be, hiBe, gender, plural]) =>
  add(g, { pos: "pron", en: subj, enObj: obj, hi, hiDat, be, hiBe, g: gender, plural, person: g === "I" ? 1 : g === "YOU" ? 2 : 3 })
);

[
  ["MY", "my", "मेरा", "मेरी"],
  ["YOUR", "your", "आपका", "आपकी"],
  ["HIS", "his", "उसका", "उसकी"],
  ["HER", "her", "उसका", "उसकी"],
  ["OUR", "our", "हमारा", "हमारी"],
  ["THEIR", "their", "उनका", "उनकी"],
].forEach(([g, en, hiM, hiF]) => add(g, { pos: "poss", en, hi: hiM, hiF }));

// ---------------------------------------------------------------------------
//  Question words, negation, time, modals, small words
// ---------------------------------------------------------------------------
[
  ["WHAT", "what", "क्या"],
  ["WHERE", "where", "कहाँ"],
  ["WHEN", "when", "कब"],
  ["WHY", "why", "क्यों"],
  ["WHO", "who", "कौन"],
  ["HOW", "how", "कैसे"],
  ["WHICH", "which", "कौन सा"],
  ["HOW MUCH", "how much", "कितना"],
  ["HOW MANY", "how many", "कितने"],
].forEach(([g, en, hi]) => add(g, { pos: "wh", en, hi }));

[
  ["NOT", "not", "नहीं"],
  ["NO", "no", "नहीं"],
  ["NEVER", "never", "कभी नहीं"],
].forEach(([g, en, hi]) => add(g, { pos: "neg", en, hi }));

[
  ["TODAY", "today", "आज", ""],
  ["TOMORROW", "tomorrow", "कल", "future"],
  ["YESTERDAY", "yesterday", "कल", "past"],
  ["NOW", "now", "अभी", ""],
  ["LATER", "later", "बाद में", "future"],
  ["MORNING", "in the morning", "सुबह", ""],
  ["AFTERNOON", "in the afternoon", "दोपहर में", ""],
  ["EVENING", "in the evening", "शाम को", ""],
].forEach(([g, en, hi, tense]) => add(g, { pos: "time", en, hi, tense }));

add("CAN", { pos: "modal", en: "can", hi: "सकना", neg: "can't" });
add("MUST", { pos: "modal", en: "must", hi: "चाहिए", neg: "mustn't" });
add("SHOULD", { pos: "modal", en: "should", hi: "चाहिए", neg: "shouldn't" });
add("WILL", { pos: "modal", en: "will", hi: "गा", neg: "won't", future: true });
add("PLEASE", { pos: "please", en: "please", hi: "कृपया" });
add("?", { pos: "marker", en: "?", hi: "?" });

[
  ["HERE", "here", "यहाँ"],
  ["THERE", "there", "वहाँ"],
  ["AGAIN", "again", "फिर से"],
  ["MORE", "more", "और"],
  ["LESS", "less", "कम"],
  ["VERY", "very", "बहुत"],
  ["ALSO", "also", "भी"],
  ["ALWAYS", "always", "हमेशा"],
].forEach(([g, en, hi]) => add(g, { pos: "adv", en, hi }));

[
  ["AND", "and", "और"],
  ["BUT", "but", "लेकिन"],
  ["OR", "or", "या"],
  ["BECAUSE", "because", "क्योंकि"],
  ["IF", "if", "अगर"],
].forEach(([g, en, hi]) => add(g, { pos: "conj", en, hi }));

// ---------------------------------------------------------------------------
//  Greetings and fixed phrases (each one is a full sentence by itself)
// ---------------------------------------------------------------------------
[
  ["HELLO", "Hello.", "नमस्ते।"],
  ["NAMASTE", "Namaste.", "नमस्ते।"],
  ["GOODBYE", "Goodbye.", "अलविदा।"],
  ["THANK YOU", "Thank you.", "धन्यवाद।"],
  ["SORRY", "Sorry.", "माफ़ कीजिए।"],
  ["EXCUSE ME", "Excuse me.", "सुनिए।"],
  ["YES", "Yes.", "हाँ।"],
  ["OKAY", "Okay.", "ठीक है।"],
  ["WELCOME", "Welcome.", "स्वागत है।"],
  ["GOOD MORNING", "Good morning.", "शुभ प्रभात।"],
  ["GOOD AFTERNOON", "Good afternoon.", "शुभ दोपहर।"],
  ["GOOD NIGHT", "Good night.", "शुभ रात्रि।"],
  ["HOW ARE YOU", "How are you?", "आप कैसे हैं?"],
  ["I LOVE YOU", "I love you.", "मैं आपसे प्यार करता हूँ।"],
  ["PEACE", "Peace.", "शांति।"],
  ["SEE YOU LATER", "See you later.", "फिर मिलेंगे।"],
  ["NICE TO MEET YOU", "Nice to meet you.", "आपसे मिलकर खुशी हुई।"],
  ["WHAT TIME", "What time is it?", "क्या समय हुआ है?"],
].forEach(([g, en, hi]) => add(g, { pos: "intj", en, hi }));

// ---------------------------------------------------------------------------
//  Nouns
//  flags: c = needs "a/the", m = mass noun (no article), b = bare after "to" (school, class),
//         p = a place (go TO ...), s = plural form
// ---------------------------------------------------------------------------
// [gloss, english, hindi, gender, flags]
[
  ["BOOK", "book", "किताब", "f", "c"],
  ["NOTEBOOK", "notebook", "कॉपी", "f", "c"],
  ["PEN", "pen", "पेन", "m", "c"],
  ["PENCIL", "pencil", "पेंसिल", "f", "c"],
  ["PAPER", "paper", "कागज़", "m", "m"],
  ["BAG", "bag", "बैग", "m", "c"],
  ["CLASS", "class", "कक्षा", "f", "cbp"],
  ["CLASSROOM", "classroom", "कक्षा", "f", "cp"],
  ["SCHOOL", "school", "स्कूल", "m", "bp"],
  ["COLLEGE", "college", "कॉलेज", "m", "bp"],
  ["LIBRARY", "library", "पुस्तकालय", "m", "cp"],
  ["HOSPITAL", "hospital", "अस्पताल", "m", "cp"],
  ["OFFICE", "office", "दफ़्तर", "m", "cp"],
  ["WASHROOM", "washroom", "शौचालय", "m", "cp"],
  ["HOME", "home", "घर", "m", "bp"],
  ["TEACHER", "teacher", "शिक्षक", "m", "c"],
  ["STUDENT", "student", "छात्र", "m", "c"],
  ["FRIEND", "friend", "दोस्त", "m", "c"],
  ["MOTHER", "mother", "माँ", "f", "c"],
  ["FATHER", "father", "पिता", "m", "c"],
  ["FAMILY", "family", "परिवार", "m", "c"],
  ["BOY", "boy", "लड़का", "m", "c"],
  ["GIRL", "girl", "लड़की", "f", "c"],
  ["CHILD", "child", "बच्चा", "m", "c"],
  ["PERSON", "person", "व्यक्ति", "m", "c"],
  ["NAME", "name", "नाम", "m", "c"],
  ["TIME", "time", "समय", "m", "m"],
  ["DAY", "day", "दिन", "m", "c"],
  ["NIGHT", "night", "रात", "f", "m"],
  ["MONEY", "money", "पैसे", "m", "m"],
  ["PHONE", "phone", "फ़ोन", "m", "c"],
  ["COMPUTER", "computer", "कंप्यूटर", "m", "c"],
  ["WATER", "water", "पानी", "m", "m"],
  ["FOOD", "food", "खाना", "m", "m"],
  ["LUNCH", "lunch", "दोपहर का खाना", "m", "m"],
  ["HOMEWORK", "homework", "गृहकार्य", "m", "md"],
  ["EXAM", "exam", "परीक्षा", "f", "c"],
  ["TEST", "test", "परीक्षा", "f", "c"],
  ["QUESTION", "question", "प्रश्न", "m", "c"],
  ["ANSWER", "answer", "उत्तर", "m", "c"],
  ["PROBLEM", "problem", "समस्या", "f", "c"],
  ["EXAMPLE", "example", "उदाहरण", "m", "c"],
  ["LANGUAGE", "language", "भाषा", "f", "c"],
  ["SIGN LANGUAGE", "sign language", "सांकेतिक भाषा", "f", "m"],
  ["LESSON", "lesson", "पाठ", "m", "c"],
  ["BOARD", "board", "बोर्ड", "m", "c"],
  ["HOLIDAY", "holiday", "छुट्टी", "f", "c"],
  ["BREAK", "break", "ब्रेक", "m", "c"],
  ["DEAF", "deaf person", "बधिर व्यक्ति", "m", "c"],
  ["HEARING", "hearing person", "सुनने वाला व्यक्ति", "m", "c"],
].forEach(([g, en, hi, gender, flags]) =>
  add(g, { pos: "noun", en, hi, g: gender, count: flags.includes("c"), mass: flags.includes("m"), def: flags.includes("d"), bare: flags.includes("b"), place: flags.includes("p") })
);

// ---------------------------------------------------------------------------
//  Adjectives  [gloss, english, adverb form, hindi, hindi feminine (optional)]
// ---------------------------------------------------------------------------
[
  ["GOOD", "good", "well", "अच्छा"],
  ["BAD", "bad", "badly", "बुरा"],
  ["BIG", "big", "big", "बड़ा"],
  ["SMALL", "small", "small", "छोटा"],
  ["HAPPY", "happy", "happily", "खुश"],
  ["SAD", "sad", "sadly", "दुखी"],
  ["FINE", "fine", "fine", "ठीक"],
  ["TIRED", "tired", "tired", "थका हुआ", "थकी हुई"],
  ["SICK", "sick", "sick", "बीमार"],
  ["HUNGRY", "hungry", "hungry", "भूखा"],
  ["THIRSTY", "thirsty", "thirsty", "प्यासा"],
  ["LATE", "late", "late", "लेट"],
  ["READY", "ready", "ready", "तैयार"],
  ["CORRECT", "correct", "correctly", "सही"],
  ["RIGHT", "right", "right", "सही"],
  ["WRONG", "wrong", "wrongly", "गलत"],
  ["EASY", "easy", "easily", "आसान"],
  ["DIFFICULT", "difficult", "with difficulty", "कठिन"],
  ["IMPORTANT", "important", "important", "ज़रूरी"],
  ["DIFFERENT", "different", "differently", "अलग"],
  ["SAME", "same", "the same", "एक जैसा", "एक जैसी"],
  ["NEW", "new", "newly", "नया", "नई"],
  ["OLD", "old", "old", "पुराना", "पुरानी"],
  ["HOT", "hot", "hot", "गरम"],
  ["COLD", "cold", "cold", "ठंडा"],
  ["SLOW", "slow", "slowly", "धीमा"],
  ["FAST", "fast", "fast", "तेज़"],
  ["QUIET", "quiet", "quietly", "शांत"],
  ["BUSY", "busy", "busy", "व्यस्त"],
  ["FREE", "free", "free", "खाली"],
  ["BEAUTIFUL", "beautiful", "beautifully", "सुंदर"],
  ["LOUD", "loud", "loudly", "ज़ोर से"],
].forEach(([g, en, adv, hi, hiF]) => add(g, { pos: "adj", en, adv, hi, hiF: hiF || null }));

// ---------------------------------------------------------------------------
//  Verbs
//  [gloss, [base, past, 3rd person, -ing], [hindi stem, hindi past, hindi polite command],
//   kind, flags, extra]
//  kind:  "I"    = when nobody is named, the signer is the subject ("WATER WANT" = I want water)
//         "imp"  = when nobody is named, it is a command ("BOOK OPEN" = Open the book)
//         "noun" = the noun in the sentence is the doer ("TEACHER COME" = The teacher comes)
//  flags: c = control verb (want TO ...), m = movement (go TO a place), t = takes an object
//         (needed for the Hindi past tense), p = uses -ing in questions ("Where are you going?")
// ---------------------------------------------------------------------------
[
  ["GO", ["go", "went", "goes", "going"], ["जा", "गया", "जाइए"], "noun", "mp"],
  ["COME", ["come", "came", "comes", "coming"], ["आ", "आया", "आइए"], "noun", "mp"],
  ["EAT", ["eat", "ate", "eats", "eating"], ["खा", "खाया", "खाइए"], "I", "t"],
  ["DRINK", ["drink", "drank", "drinks", "drinking"], ["पी", "पिया", "पीजिए"], "I", "t"],
  ["SLEEP", ["sleep", "slept", "sleeps", "sleeping"], ["सो", "सोया", "सोइए"], "I", ""],
  ["WALK", ["walk", "walked", "walks", "walking"], ["चल", "चला", "चलिए"], "noun", "m"],
  ["RUN", ["run", "ran", "runs", "running"], ["दौड़", "दौड़ा", "दौड़िए"], "noun", "m"],
  ["SIT", ["sit", "sat", "sits", "sitting"], ["बैठ", "बैठा", "बैठिए"], "imp", ""],
  ["STAND", ["stand", "stood", "stands", "standing"], ["खड़े हो", "खड़ा हुआ", "खड़े हो जाइए"], "imp", ""],
  ["WANT", ["want", "wanted", "wants", "wanting"], ["चाह", "चाहा", "चाहिए"], "I", "ct", { dative: "चाहिए" }],
  ["NEED", ["need", "needed", "needs", "needing"], ["चाह", "चाहा", "चाहिए"], "I", "ct", { dative: "चाहिए" }],
  ["LIKE", ["like", "liked", "likes", "liking"], ["पसंद कर", "पसंद किया", "पसंद कीजिए"], "I", "ct", { dative: "पसंद है" }],
  ["KNOW", ["know", "knew", "knows", "knowing"], ["जान", "जाना", "जानिए"], "I", "t", { dative: "पता है" }],
  ["UNDERSTAND", ["understand", "understood", "understands", "understanding"], ["समझ", "समझा", "समझिए"], "I", "t"],
  ["LEARN", ["learn", "learned", "learns", "learning"], ["सीख", "सीखा", "सीखिए"], "I", "t"],
  ["TEACH", ["teach", "taught", "teaches", "teaching"], ["पढ़ा", "पढ़ाया", "पढ़ाइए"], "imp", "t"],
  ["HELP", ["help", "helped", "helps", "helping"], ["मदद कर", "मदद की", "मदद कीजिए"], "imp", "t"],
  ["GIVE", ["give", "gave", "gives", "giving"], ["दे", "दिया", "दीजिए"], "imp", "t"],
  ["TAKE", ["take", "took", "takes", "taking"], ["ले", "लिया", "लीजिए"], "imp", "t"],
  ["BRING", ["bring", "brought", "brings", "bringing"], ["ला", "लाया", "लाइए"], "imp", "t"],
  ["SHOW", ["show", "showed", "shows", "showing"], ["दिखा", "दिखाया", "दिखाइए"], "imp", "t"],
  ["MAKE", ["make", "made", "makes", "making"], ["बना", "बनाया", "बनाइए"], "I", "t"],
  ["PLAY", ["play", "played", "plays", "playing"], ["खेल", "खेला", "खेलिए"], "I", ""],
  ["WORK", ["work", "worked", "works", "working"], ["काम कर", "काम किया", "काम कीजिए"], "I", ""],
  ["READ", ["read", "read", "reads", "reading"], ["पढ़", "पढ़ा", "पढ़िए"], "imp", "t"],
  ["WRITE", ["write", "wrote", "writes", "writing"], ["लिख", "लिखा", "लिखिए"], "imp", "t"],
  ["SPEAK", ["speak", "spoke", "speaks", "speaking"], ["बोल", "बोला", "बोलिए"], "imp", ""],
  ["LISTEN", ["listen", "listened", "listens", "listening"], ["सुन", "सुना", "सुनिए"], "imp", "t", { prep: "to" }],
  ["SEE", ["see", "saw", "sees", "seeing"], ["देख", "देखा", "देखिए"], "imp", "t"],
  ["LOOK", ["look", "looked", "looks", "looking"], ["देख", "देखा", "देखिए"], "imp", "t", { prep: "at" }],
  ["OPEN", ["open", "opened", "opens", "opening"], ["खोल", "खोला", "खोलिए"], "imp", "t"],
  ["CLOSE", ["close", "closed", "closes", "closing"], ["बंद कर", "बंद किया", "बंद कीजिए"], "imp", "t"],
  ["START", ["start", "started", "starts", "starting"], ["शुरू हो", "शुरू हुआ", "शुरू कीजिए"], "noun", "c"],
  ["STOP", ["stop", "stopped", "stops", "stopping"], ["रुक", "रुका", "रुकिए"], "imp", ""],
  ["REPEAT", ["repeat", "repeated", "repeats", "repeating"], ["दोहरा", "दोहराया", "दोहराइए"], "imp", "t", { defaultObject: "that" }],
  ["WAIT", ["wait", "waited", "waits", "waiting"], ["रुक", "रुका", "रुकिए"], "imp", "", { prep: "for" }],
  ["MEET", ["meet", "met", "meets", "meeting"], ["मिल", "मिला", "मिलिए"], "I", "", { post: "से" }],
  ["THINK", ["think", "thought", "thinks", "thinking"], ["सोच", "सोचा", "सोचिए"], "I", "t"],
  ["SAY", ["say", "said", "says", "saying"], ["कह", "कहा", "कहिए"], "I", "t"],
  ["ASK", ["ask", "asked", "asks", "asking"], ["पूछ", "पूछा", "पूछिए"], "I", "t"],
  ["HAVE", ["have", "had", "has", "having"], ["हो", "था", "रखिए"], "I", "t", { have: true }],
  ["DO", ["do", "did", "does", "doing"], ["कर", "किया", "कीजिए"], "I", "tp"],
  ["FINISH", ["finish", "finished", "finishes", "finishing"], ["खत्म कर", "खत्म किया", "खत्म कीजिए"], "I", "t"],
  ["PRACTICE", ["practice", "practiced", "practices", "practicing"], ["अभ्यास कर", "अभ्यास किया", "अभ्यास कीजिए"], "imp", "t"],
  ["TRY", ["try", "tried", "tries", "trying"], ["कोशिश कर", "कोशिश की", "कोशिश कीजिए"], "I", "c"],
  ["BUY", ["buy", "bought", "buys", "buying"], ["खरीद", "खरीदा", "खरीदिए"], "I", "t"],
  ["FORGET", ["forget", "forgot", "forgets", "forgetting"], ["भूल", "भूला", "भूलिए"], "I", "t"],
  ["CALL", ["call", "called", "calls", "calling"], ["बुला", "बुलाया", "बुलाइए"], "imp", "t"],
].forEach(([g, forms, hi, kind, flags, extra = {}]) =>
  add(g, {
    pos: "verb",
    en: forms[0],
    past: forms[1],
    third: forms[2],
    ing: forms[3],
    hiStem: hi[0],
    hiPast: hi[1],
    hiImp: hi[2],
    kind,
    control: flags.includes("c"),
    motion: flags.includes("m"),
    transitive: flags.includes("t"),
    prog: flags.includes("p"),
    ...extra,
  })
);

// ---------------------------------------------------------------------------
//  Numbers
// ---------------------------------------------------------------------------
["ZERO", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "TEN"].forEach((g, i) =>
  add(g, { pos: "num", en: String(i), hi: String(i), value: i })
);

export const LEXICON = LEX;

/** Words that are known to the sentence builder (used by the Train panel word list). */
export function getTrainableWords() {
  return Object.values(LEX)
    .filter((e) => e.pos !== "marker")
    .map((e) => e.gloss)
    .sort();
}

/** Alternative spellings that map to a lexicon gloss. */
export const ALIASES = {
  ME: "I",
  MINE: "MY",
  MYSELF: "I",
  "DON'T": "NOT",
  DONT: "NOT",
  CANT: "CAN NOT",
  "CAN'T": "CAN NOT",
  "I AM": "I",
  THANKS: "THANK YOU",
  BYE: "GOODBYE",
  HI: "HELLO",
  OK: "OKAY",
  TOILET: "WASHROOM",
  RESTROOM: "WASHROOM",
  TEACHERS: "TEACHER",
  "WHAT'S": "WHAT",
  QUESTIONMARK: "?",
  "QUESTION MARK": "?",
  "?": "?",
};
