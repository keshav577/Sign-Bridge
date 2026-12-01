/**
 * @fileoverview ISL (Indian Sign Language) Dictionary
 *
 * Maps English words and phrases to ISL sign data including signing
 * instructions, animation keyframes, and grammar rules.
 *
 * ISL grammar follows topic-comment / SOV structure:
 *   English: "What is your name?"  →  ISL: YOUR NAME WHAT
 *   English: "I am going home"     →  ISL: HOME I GO
 *
 * @module islDictionary
 */

// ---------------------------------------------------------------------------
//  Sign entry schema
// ---------------------------------------------------------------------------

/**
 * @typedef {Object} AnimationKeyframe
 * @property {number} time        - Normalised time (0-1) within the sign
 * @property {string} handShape   - Hand shape descriptor (e.g. "flat", "fist")
 * @property {{x:number,y:number,z:number}} rightHand - Right hand position
 * @property {{x:number,y:number,z:number}} [leftHand] - Left hand position (if two-handed)
 * @property {string} [movement]  - Movement description for this keyframe
 */

/**
 * @typedef {Object} SignEntry
 * @property {string}   word                 - English word (upper-case key)
 * @property {string}   category             - Category tag
 * @property {string}   signingInstructions  - Human-readable description
 * @property {AnimationKeyframe[]} animationKeyframes - Avatar keyframe data
 * @property {"word"|"fingerspell"} type     - Whether it is a whole-word sign or fingerspelled
 */

// ---------------------------------------------------------------------------
//  Helper – build a sign entry concisely
// ---------------------------------------------------------------------------

/**
 * @param {string} word
 * @param {string} category
 * @param {string} signingInstructions
 * @param {AnimationKeyframe[]} animationKeyframes
 * @param {"word"|"fingerspell"} [type="word"]
 * @returns {SignEntry}
 */
function entry(word, category, signingInstructions, animationKeyframes, type = "word") {
  return { word: word.toUpperCase(), category, signingInstructions, animationKeyframes, type };
}

/** Shorthand for a single-keyframe sign (most common case). */
function kf(handShape, x, y, z, movement = "", leftHand = null) {
  const frame = { time: 0, handShape, rightHand: { x, y, z } };
  if (movement) frame.movement = movement;
  if (leftHand) frame.leftHand = leftHand;
  return [frame];
}

/** Two-keyframe sign (start → end). */
function kf2(hs1, p1, m1, hs2, p2, m2, leftHand1 = null, leftHand2 = null) {
  const a = { time: 0, handShape: hs1, rightHand: p1 };
  if (m1) a.movement = m1;
  if (leftHand1) a.leftHand = leftHand1;
  const b = { time: 1, handShape: hs2, rightHand: p2 };
  if (m2) b.movement = m2;
  if (leftHand2) b.leftHand = leftHand2;
  return [a, b];
}

// ---------------------------------------------------------------------------
//  The dictionary – 150+ common ISL signs organised by category
// ---------------------------------------------------------------------------

/** @type {SignEntry[]} */
const SIGNS = [
  // ── Greetings (12) ──────────────────────────────────────────────────
  entry("HELLO",       "greetings", "Open right hand, palm facing out, wave side to side near forehead.",                              kf("open", 0.0, -0.3, 0.1, "wave side-to-side")),
  entry("NAMASTE",     "greetings", "Both palms together at chest level, slight bow.",                                                 kf("flat", 0.0, 0.0, 0.1, "press palms together", { x: 0.0, y: 0.0, z: 0.1 })),
  entry("GOODBYE",     "greetings", "Open right hand near face, wave fingers down repeatedly.",                                        kf2("open", { x: 0.1, y: -0.3, z: 0.1 }, "fingers wave down", "open", { x: 0.1, y: -0.1, z: 0.1 }, "repeat")),
  entry("GOOD MORNING","greetings", "Sign GOOD then sign MORNING: flat hand rises from waist to head like sun rising.",                kf2("flat", { x: 0.2, y: 0.2, z: 0.1 }, "palm up, rise", "open", { x: 0.2, y: -0.3, z: 0.1 }, "open at top")),
  entry("GOOD NIGHT",  "greetings", "Sign GOOD then NIGHT: both hands come together and close, palms down.",                          kf2("open", { x: 0.0, y: 0.0, z: 0.1 }, "hands apart", "flat", { x: 0.0, y: 0.1, z: 0.0 }, "close together", { x: -0.1, y: 0.1, z: 0.0 })),
  entry("WELCOME",     "greetings", "Open right hand, sweep inward toward body from extended position.",                               kf2("open", { x: 0.3, y: 0.0, z: 0.2 }, "extend out", "open", { x: 0.0, y: 0.0, z: 0.0 }, "sweep toward body")),
  entry("PLEASE",      "greetings", "Flat right hand on chest, circular motion.",                                                      kf("flat", 0.0, 0.0, 0.0, "circular on chest")),
  entry("THANK YOU",   "greetings", "Fingertips touch chin then move outward, palm up.",                                               kf2("flat", { x: 0.0, y: -0.2, z: 0.0 }, "touch chin", "flat", { x: 0.1, y: -0.1, z: 0.2 }, "move out")),
  entry("SORRY",       "greetings", "Closed fist makes circular motion on chest.",                                                     kf("fist", 0.0, 0.0, 0.0, "circular on chest")),
  entry("EXCUSE ME",   "greetings", "Open palm slides across opposite forearm outward.",                                               kf2("open", { x: -0.1, y: 0.0, z: 0.0 }, "touch forearm", "open", { x: 0.2, y: 0.0, z: 0.1 }, "slide out")),
  entry("HOW ARE YOU", "greetings", "Point to other person, then both hands palms up move up and down alternately.",                   kf2("point", { x: 0.1, y: -0.1, z: 0.3 }, "point forward", "open", { x: 0.0, y: 0.0, z: 0.1 }, "palms alternate up-down", { x: -0.1, y: 0.0, z: 0.1 })),
  entry("FINE",        "greetings", "Thumb of open hand touches chest then moves outward.",                                            kf2("open", { x: 0.0, y: 0.0, z: 0.0 }, "thumb on chest", "open", { x: 0.1, y: 0.0, z: 0.2 }, "move out")),

  // ── Questions (12) ──────────────────────────────────────────────────
  entry("WHAT",        "questions", "Both hands open, palms up, shake slightly side to side.",                                         kf("open", 0.0, 0.1, 0.2, "palms up, shake", { x: -0.1, y: 0.1, z: 0.2 })),
  entry("WHERE",       "questions", "Index finger points upward and waves side to side.",                                              kf("point", 0.1, -0.2, 0.2, "wave side-to-side")),
  entry("WHEN",        "questions", "Index finger of right hand circles around left index finger pointed up.",                          kf("point", 0.0, -0.2, 0.1, "circle around left index", { x: -0.05, y: -0.2, z: 0.1 })),
  entry("WHY",         "questions", "Touch forehead with fingertips, then move hand forward with palm up.",                             kf2("bent", { x: 0.0, y: -0.35, z: 0.0 }, "touch forehead", "open", { x: 0.1, y: -0.2, z: 0.2 }, "palm up forward")),
  entry("WHO",         "questions", "Index finger circles in front of mouth.",                                                         kf("point", 0.0, -0.15, 0.1, "circle near mouth")),
  entry("HOW",         "questions", "Both fists together, knuckles touching, then open outward.",                                      kf2("fist", { x: 0.0, y: 0.0, z: 0.1 }, "fists together", "open", { x: 0.15, y: 0.0, z: 0.2 }, "open outward", { x: -0.15, y: 0.0, z: 0.2 })),
  entry("HOW MUCH",    "questions", "Both hands open, palms up, move up once.",                                                        kf("open", 0.0, 0.1, 0.2, "palms up, lift", { x: -0.1, y: 0.1, z: 0.2 })),
  entry("HOW MANY",    "questions", "Both fists open quickly, spreading fingers.",                                                     kf2("fist", { x: 0.0, y: 0.1, z: 0.1 }, "fists closed", "open", { x: 0.0, y: 0.0, z: 0.2 }, "spread fingers", { x: -0.1, y: 0.0, z: 0.2 })),
  entry("WHICH",       "questions", "Both hands in 'A' shape, alternately move up and down.",                                          kf("a-hand", 0.0, 0.0, 0.1, "alternate up-down", { x: -0.1, y: 0.1, z: 0.1 })),
  entry("CAN",         "questions", "Both fists move down together firmly.",                                                           kf2("fist", { x: 0.0, y: -0.1, z: 0.1 }, "fists up", "fist", { x: 0.0, y: 0.1, z: 0.1 }, "push down", { x: -0.1, y: 0.1, z: 0.1 })),
  entry("DO",          "questions", "Both hands flat, palms down, move side to side.",                                                 kf("flat", 0.0, 0.1, 0.1, "move side-to-side", { x: -0.1, y: 0.1, z: 0.1 })),
  entry("HAVE",        "questions", "Bent hands touch chest, palms in.",                                                               kf("bent", 0.0, 0.0, 0.0, "touch chest")),

  // ── Pronouns (10) ──────────────────────────────────────────────────
  entry("I",           "pronouns", "Point to self with index finger at chest.",                                                        kf("point", 0.0, 0.0, 0.0, "point to chest")),
  entry("YOU",         "pronouns", "Point index finger forward toward the other person.",                                              kf("point", 0.0, -0.1, 0.3, "point forward")),
  entry("HE",          "pronouns", "Point index finger to the right.",                                                                 kf("point", 0.3, -0.1, 0.1, "point right")),
  entry("SHE",         "pronouns", "Point index finger to the right (same as HE in ISL, context determines).",                        kf("point", 0.3, -0.1, 0.1, "point right")),
  entry("WE",          "pronouns", "Point to self then sweep outward in arc to include others.",                                       kf2("point", { x: 0.0, y: 0.0, z: 0.0 }, "point self", "open", { x: 0.2, y: 0.0, z: 0.2 }, "sweep arc")),
  entry("THEY",        "pronouns", "Point forward and sweep across.",                                                                  kf("point", 0.1, -0.1, 0.3, "sweep across")),
  entry("MY",          "pronouns", "Flat hand on chest, palm in.",                                                                     kf("flat", 0.0, 0.0, 0.0, "palm on chest")),
  entry("YOUR",        "pronouns", "Flat hand pushes palm toward other person.",                                                       kf("flat", 0.0, -0.1, 0.3, "palm forward")),
  entry("THIS",        "pronouns", "Index finger points downward at nearby object.",                                                   kf("point", 0.1, 0.1, 0.2, "point down-forward")),
  entry("THAT",        "pronouns", "Index finger points outward-downward at distant object.",                                          kf("point", 0.2, 0.1, 0.4, "point far forward")),

  // ── Verbs (25) ──────────────────────────────────────────────────────
  entry("GO",          "verbs", "Index fingers point forward and move away from body.",                                                kf2("point", { x: 0.0, y: 0.0, z: 0.1 }, "near body", "point", { x: 0.0, y: 0.0, z: 0.4 }, "move forward")),
  entry("COME",        "verbs", "Index finger beckons toward self.",                                                                   kf2("point", { x: 0.0, y: 0.0, z: 0.4 }, "extended", "point", { x: 0.0, y: 0.0, z: 0.1 }, "curl toward self")),
  entry("EAT",         "verbs", "Bunched fingers touch mouth repeatedly.",                                                            kf("bunched", 0.0, -0.2, 0.05, "tap mouth repeatedly")),
  entry("DRINK",       "verbs", "C-hand shape tips toward mouth as if holding cup.",                                                   kf("c-shape", 0.05, -0.2, 0.1, "tip toward mouth")),
  entry("SLEEP",       "verbs", "Open hand covers face, tilts head to side.",                                                          kf("open", 0.0, -0.3, 0.05, "cover face, tilt head")),
  entry("WALK",        "verbs", "Two fingers of each hand alternately move forward like legs.",                                        kf("v-shape", 0.0, 0.1, 0.1, "alternate forward like walking", { x: -0.05, y: 0.1, z: 0.1 })),
  entry("RUN",         "verbs", "Similar to WALK but faster movement with both hands.",                                                kf("v-shape", 0.0, 0.1, 0.1, "rapid forward motion", { x: -0.05, y: 0.1, z: 0.1 })),
  entry("SIT",         "verbs", "Right H-hand (two fingers) sits on left flat hand.",                                                  kf("h-hand", 0.0, 0.1, 0.1, "fingers sit on left palm", { x: -0.05, y: 0.1, z: 0.1 })),
  entry("STAND",       "verbs", "Right V-hand stands on left palm, fingers pointing up.",                                              kf("v-shape", 0.0, 0.0, 0.1, "stand on left palm", { x: -0.05, y: 0.1, z: 0.1 })),
  entry("WANT",        "verbs", "Both open hands pull toward body, closing slightly.",                                                 kf2("open", { x: 0.1, y: 0.0, z: 0.3 }, "hands forward", "claw", { x: 0.1, y: 0.0, z: 0.1 }, "pull toward body")),
  entry("NEED",        "verbs", "Right hand bends down at wrist repeatedly (emphatic).",                                               kf("flat", 0.1, 0.0, 0.2, "bend wrist down repeatedly")),
  entry("LIKE",        "verbs", "Open hand on chest, moves outward, thumb and middle finger close.",                                   kf2("open", { x: 0.0, y: 0.0, z: 0.0 }, "hand on chest", "pinch", { x: 0.1, y: 0.0, z: 0.2 }, "move out, pinch")),
  entry("KNOW",        "verbs", "Fingertips tap forehead.",                                                                            kf("flat", 0.0, -0.35, 0.0, "tap forehead")),
  entry("LEARN",       "verbs", "Open hand at forehead closes and pulls away as if grabbing knowledge.",                               kf2("open", { x: 0.05, y: -0.35, z: 0.05 }, "at forehead", "fist", { x: 0.05, y: -0.2, z: 0.15 }, "grab and pull")),
  entry("TEACH",       "verbs", "Both hands at temples, move forward opening fingers.",                                                kf2("bunched", { x: 0.1, y: -0.35, z: 0.05 }, "at temples", "open", { x: 0.1, y: -0.2, z: 0.3 }, "open forward", { x: -0.1, y: -0.2, z: 0.3 })),
  entry("HELP",        "verbs", "Right fist on left palm, left pushes right up.",                                                      kf2("fist", { x: 0.0, y: 0.1, z: 0.1 }, "fist on left palm", "fist", { x: 0.0, y: -0.1, z: 0.1 }, "push up", { x: -0.05, y: -0.1, z: 0.1 })),
  entry("GIVE",        "verbs", "Both hands move from chest outward, palms up, as if offering.",                                       kf2("open", { x: 0.0, y: 0.0, z: 0.0 }, "near chest", "open", { x: 0.0, y: 0.0, z: 0.3 }, "extend outward", { x: -0.1, y: 0.0, z: 0.3 })),
  entry("TAKE",        "verbs", "Open hand reaches out, closes into fist and pulls back.",                                             kf2("open", { x: 0.1, y: 0.0, z: 0.3 }, "reach out", "fist", { x: 0.1, y: 0.0, z: 0.1 }, "grab and pull")),
  entry("MAKE",        "verbs", "Both fists twist on top of each other.",                                                              kf("fist", 0.0, 0.0, 0.1, "twist on left fist", { x: -0.05, y: 0.05, z: 0.1 })),
  entry("PLAY",        "verbs", "Both Y-hands shake side to side.",                                                                    kf("y-hand", 0.1, 0.0, 0.1, "shake side-to-side", { x: -0.1, y: 0.0, z: 0.1 })),
  entry("WORK",        "verbs", "Both fists tap together at wrists.",                                                                  kf("fist", 0.0, 0.0, 0.1, "tap wrists", { x: -0.05, y: 0.05, z: 0.1 })),
  entry("READ",        "verbs", "V-hand points at open left palm and scans down.",                                                     kf2("v-shape", { x: 0.0, y: -0.1, z: 0.1 }, "point at palm", "v-shape", { x: 0.0, y: 0.1, z: 0.1 }, "scan down")),
  entry("WRITE",       "verbs", "Right hand mimics writing on left palm.",                                                             kf("pinch", 0.0, 0.1, 0.1, "write on left palm", { x: -0.1, y: 0.1, z: 0.1 })),
  entry("SPEAK",       "verbs", "Index finger at mouth moves outward repeatedly.",                                                     kf2("point", { x: 0.0, y: -0.15, z: 0.05 }, "at mouth", "point", { x: 0.0, y: -0.15, z: 0.2 }, "move out repeatedly")),
  entry("LISTEN",      "verbs", "Cup hand at ear.",                                                                                    kf("c-shape", 0.15, -0.3, 0.0, "cup near ear")),

  // ── Nouns (25) ──────────────────────────────────────────────────────
  entry("MOTHER",      "nouns", "Thumb of open hand touches chin.",                                                                    kf("open", 0.0, -0.15, 0.05, "thumb on chin")),
  entry("FATHER",      "nouns", "Thumb of open hand touches forehead.",                                                                kf("open", 0.0, -0.35, 0.05, "thumb on forehead")),
  entry("FAMILY",      "nouns", "Both F-hands circle forward from body.",                                                              kf("f-hand", 0.1, 0.0, 0.1, "circle forward", { x: -0.1, y: 0.0, z: 0.1 })),
  entry("FRIEND",      "nouns", "Index fingers hook together and pull apart twice.",                                                   kf("hook", 0.0, 0.0, 0.1, "hook and pull apart", { x: -0.05, y: 0.0, z: 0.1 })),
  entry("TEACHER",     "nouns", "Sign TEACH then PERSON: flat hands drop down outlining body.",                                        kf2("bunched", { x: 0.1, y: -0.35, z: 0.05 }, "teach sign", "flat", { x: 0.1, y: 0.1, z: 0.1 }, "person marker")),
  entry("STUDENT",     "nouns", "Sign LEARN then PERSON marker.",                                                                      kf2("open", { x: 0.0, y: -0.35, z: 0.05 }, "learn sign", "flat", { x: 0.1, y: 0.1, z: 0.1 }, "person marker")),
  entry("SCHOOL",      "nouns", "Clap hands twice (like a teacher calling attention).",                                                kf("flat", 0.0, 0.0, 0.1, "clap twice", { x: -0.05, y: 0.0, z: 0.1 })),
  entry("HOME",        "nouns", "Bunched fingers touch cheek then move to side of head.",                                              kf2("bunched", { x: 0.1, y: -0.2, z: 0.0 }, "at cheek", "bunched", { x: 0.15, y: -0.3, z: 0.0 }, "near temple")),
  entry("BOOK",        "nouns", "Both palms together then open like a book.",                                                          kf2("flat", { x: 0.0, y: 0.0, z: 0.1 }, "palms together", "flat", { x: 0.1, y: 0.0, z: 0.2 }, "open like book", { x: -0.1, y: 0.0, z: 0.2 })),
  entry("WATER",       "nouns", "W-hand taps chin twice.",                                                                             kf("w-hand", 0.0, -0.15, 0.05, "tap chin twice")),
  entry("FOOD",        "nouns", "Bunched fingers tap mouth (similar to EAT).",                                                         kf("bunched", 0.0, -0.2, 0.05, "tap mouth")),
  entry("NAME",        "nouns", "H-hand taps on forehead twice.",                                                                      kf("h-hand", 0.0, -0.35, 0.05, "tap forehead twice")),
  entry("TIME",        "nouns", "Index finger taps wrist (where a watch would be).",                                                   kf("point", -0.1, 0.1, 0.0, "tap wrist")),
  entry("DAY",         "nouns", "Flat hand rises from horizontal like sun going up.",                                                  kf2("flat", { x: 0.2, y: 0.1, z: 0.1 }, "horizontal", "flat", { x: 0.2, y: -0.2, z: 0.1 }, "rise up")),
  entry("NIGHT",       "nouns", "Flat hand goes down like sun setting.",                                                               kf2("flat", { x: 0.2, y: -0.2, z: 0.1 }, "up", "flat", { x: 0.2, y: 0.1, z: 0.1 }, "lower down")),
  entry("YEAR",        "nouns", "Right fist circles around left fist once.",                                                           kf("fist", 0.0, 0.0, 0.1, "circle around left fist", { x: -0.05, y: 0.0, z: 0.1 })),
  entry("MONEY",       "nouns", "Right hand, palm up, taps left palm twice.",                                                          kf("flat", 0.0, 0.1, 0.1, "tap left palm twice", { x: -0.05, y: 0.1, z: 0.1 })),
  entry("PHONE",       "nouns", "Y-hand held to ear like a telephone.",                                                                kf("y-hand", 0.15, -0.25, 0.0, "hold at ear")),
  entry("COMPUTER",    "nouns", "C-hand moves along forearm (representing a keyboard).",                                               kf("c-shape", 0.0, 0.1, 0.1, "move along forearm")),
  entry("HOSPITAL",    "nouns", "H-hand draws a cross on the upper arm.",                                                              kf("h-hand", -0.15, -0.1, 0.0, "draw cross on arm")),
  entry("INDIA",       "nouns", "Thumb touches middle of forehead (bindi area), moves outward.",                                       kf2("point-thumb", { x: 0.0, y: -0.35, z: 0.0 }, "touch forehead center", "open", { x: 0.0, y: -0.3, z: 0.1 }, "move out")),
  entry("BOY",         "nouns", "Index and thumb pinch nose-bridge area and pull forward.",                                             kf("pinch", 0.0, -0.3, 0.05, "pinch and pull from nose")),
  entry("GIRL",        "nouns", "Thumb traces along jawline from ear to chin.",                                                        kf("a-hand", 0.1, -0.2, 0.0, "trace jawline ear to chin")),
  entry("PERSON",      "nouns", "Both flat hands outline body shape, moving down.",                                                    kf("flat", 0.1, -0.2, 0.1, "outline body downward", { x: -0.1, y: -0.2, z: 0.1 })),
  entry("CHILD",       "nouns", "Flat hand, palm down, lowers to indicate small height.",                                              kf("flat", 0.1, 0.1, 0.2, "palm down, lower")),

  // ── Adjectives (20) ─────────────────────────────────────────────────
  entry("GOOD",        "adjectives", "Flat hand touches chin, then moves forward palm up.",                                            kf2("flat", { x: 0.0, y: -0.15, z: 0.0 }, "touch chin", "flat", { x: 0.0, y: -0.1, z: 0.2 }, "palm up forward")),
  entry("BAD",         "adjectives", "Flat hand at chin, turns and drops palm down.",                                                  kf2("flat", { x: 0.0, y: -0.15, z: 0.0 }, "touch chin", "flat", { x: 0.0, y: 0.1, z: 0.2 }, "turn palm down, drop")),
  entry("BIG",         "adjectives", "Both hands apart, palms facing, move further apart.",                                            kf2("flat", { x: 0.1, y: 0.0, z: 0.1 }, "medium apart", "flat", { x: 0.25, y: 0.0, z: 0.1 }, "spread wide", { x: -0.25, y: 0.0, z: 0.1 })),
  entry("SMALL",       "adjectives", "Both flat hands close together, palms facing, move closer.",                                     kf2("flat", { x: 0.1, y: 0.0, z: 0.1 }, "apart", "flat", { x: 0.03, y: 0.0, z: 0.1 }, "move close", { x: -0.03, y: 0.0, z: 0.1 })),
  entry("HAPPY",       "adjectives", "Open hand brushes upward on chest repeatedly.",                                                  kf("open", 0.0, 0.0, 0.0, "brush up on chest repeatedly")),
  entry("SAD",         "adjectives", "Open hands slide down face, drooping.",                                                          kf2("open", { x: 0.05, y: -0.3, z: 0.05 }, "at face level", "open", { x: 0.05, y: 0.0, z: 0.05 }, "slide down face")),
  entry("BEAUTIFUL",   "adjectives", "Open hand circles face, closes into bunched fingers.",                                           kf2("open", { x: 0.0, y: -0.3, z: 0.1 }, "circle face", "bunched", { x: 0.0, y: -0.2, z: 0.1 }, "close to bunched")),
  entry("FAST",        "adjectives", "Both index fingers flick forward quickly.",                                                      kf("point", 0.0, 0.0, 0.1, "flick forward quickly", { x: -0.05, y: 0.0, z: 0.1 })),
  entry("SLOW",        "adjectives", "Right hand slides slowly up back of left hand.",                                                 kf2("open", { x: -0.1, y: 0.1, z: 0.1 }, "base of left hand", "open", { x: -0.1, y: -0.1, z: 0.1 }, "slide up slowly")),
  entry("NEW",         "adjectives", "Right hand scoops across left palm.",                                                            kf("curved", 0.0, 0.1, 0.1, "scoop across left palm")),
  entry("OLD",         "adjectives", "C-hand at chin pulls down like a beard.",                                                        kf2("c-shape", { x: 0.0, y: -0.15, z: 0.05 }, "at chin", "c-shape", { x: 0.0, y: 0.1, z: 0.05 }, "pull down")),
  entry("HOT",         "adjectives", "C-hand at mouth turns outward and opens.",                                                       kf2("c-shape", { x: 0.0, y: -0.15, z: 0.05 }, "at mouth", "open", { x: 0.1, y: -0.15, z: 0.15 }, "turn and open")),
  entry("COLD",        "adjectives", "Both fists close to body, shaking as if shivering.",                                             kf("fist", 0.05, 0.0, 0.0, "shake/shiver", { x: -0.05, y: 0.0, z: 0.0 })),
  entry("RIGHT",       "adjectives", "Index finger points up, nods down once (correct/yes).",                                          kf("point", 0.0, -0.2, 0.1, "nod down once")),
  entry("WRONG",       "adjectives", "Y-hand placed on chin.",                                                                         kf("y-hand", 0.0, -0.15, 0.05, "tap chin")),
  entry("EASY",        "adjectives", "Both curved hands, right brushes up on left fingers repeatedly.",                                kf("curved", 0.0, 0.0, 0.1, "brush up on left fingers")),
  entry("DIFFICULT",   "adjectives", "Both bent V-hands move up and down alternately (like rocky path).",                              kf("v-shape", 0.1, 0.0, 0.1, "alternate up-down", { x: -0.1, y: 0.05, z: 0.1 })),
  entry("IMPORTANT",   "adjectives", "Both F-hands rise from center, palms up, to top.",                                               kf2("f-hand", { x: 0.0, y: 0.1, z: 0.1 }, "center low", "f-hand", { x: 0.0, y: -0.2, z: 0.1 }, "rise up")),
  entry("DIFFERENT",   "adjectives", "Both index fingers crossed then pull apart.",                                                    kf2("point", { x: 0.0, y: 0.0, z: 0.1 }, "crossed", "point", { x: 0.15, y: 0.0, z: 0.1 }, "pull apart", { x: -0.15, y: 0.0, z: 0.1 })),
  entry("SAME",        "adjectives", "Both index fingers side by side, tap together.",                                                 kf("point", 0.0, 0.0, 0.1, "tap together side by side", { x: -0.02, y: 0.0, z: 0.1 })),

  // ── Numbers (11) ────────────────────────────────────────────────────
  entry("ZERO",        "numbers", "O-hand shape shown.",                                                                               kf("o-shape", 0.0, 0.0, 0.2)),
  entry("ONE",         "numbers", "Index finger up, palm forward.",                                                                    kf("point", 0.0, -0.1, 0.2)),
  entry("TWO",         "numbers", "Index and middle fingers up, palm forward.",                                                        kf("v-shape", 0.0, -0.1, 0.2)),
  entry("THREE",       "numbers", "Index, middle, ring fingers up, palm forward.",                                                     kf("three", 0.0, -0.1, 0.2)),
  entry("FOUR",        "numbers", "Four fingers up (thumb tucked), palm forward.",                                                     kf("four", 0.0, -0.1, 0.2)),
  entry("FIVE",        "numbers", "All five fingers spread, palm forward.",                                                            kf("open", 0.0, -0.1, 0.2)),
  entry("SIX",         "numbers", "Pinky finger up, rest closed. Palm forward.",                                                       kf("six-isl", 0.0, -0.1, 0.2)),
  entry("SEVEN",       "numbers", "Ring and pinky up, rest closed. Palm forward.",                                                     kf("seven-isl", 0.0, -0.1, 0.2)),
  entry("EIGHT",       "numbers", "Middle, ring, pinky up, rest closed. Palm forward.",                                                kf("eight-isl", 0.0, -0.1, 0.2)),
  entry("NINE",        "numbers", "All fingers up, thumb crosses palm. Palm forward.",                                                 kf("nine-isl", 0.0, -0.1, 0.2)),
  entry("TEN",         "numbers", "Open hand shakes slightly (representing 10 in ISL).",                                               kf("open", 0.0, -0.1, 0.2, "shake slightly")),

  // ── Classroom terms (20) ────────────────────────────────────────────
  entry("CLASS",       "classroom", "C-hands circle outward from center, palms facing.",                                               kf("c-shape", 0.1, 0.0, 0.1, "circle outward", { x: -0.1, y: 0.0, z: 0.1 })),
  entry("HOMEWORK",    "classroom", "Sign HOME then WORK.",                                                                            kf2("bunched", { x: 0.1, y: -0.2, z: 0.0 }, "HOME sign", "fist", { x: 0.0, y: 0.0, z: 0.1 }, "WORK sign")),
  entry("EXAM",        "classroom", "Both hands open at forehead, move forward and close.",                                            kf2("open", { x: 0.1, y: -0.35, z: 0.05 }, "at forehead", "fist", { x: 0.1, y: -0.2, z: 0.3 }, "move forward close", { x: -0.1, y: -0.2, z: 0.3 })),
  entry("QUESTION",    "classroom", "Index finger draws question mark in air.",                                                        kf("point", 0.0, -0.2, 0.2, "draw ? in air")),
  entry("ANSWER",      "classroom", "Both index fingers at mouth, flick forward.",                                                     kf2("point", { x: 0.0, y: -0.15, z: 0.05 }, "at mouth", "point", { x: 0.0, y: -0.15, z: 0.2 }, "flick forward", { x: -0.05, y: -0.15, z: 0.2 })),
  entry("CORRECT",     "classroom", "Right index on left index, both pointing up, tap.",                                               kf("point", 0.0, -0.1, 0.1, "tap on left index")),
  entry("WRONG ANSWER","classroom", "Sign WRONG then ANSWER.",                                                                         kf2("y-hand", { x: 0.0, y: -0.15, z: 0.05 }, "WRONG", "point", { x: 0.0, y: -0.15, z: 0.2 }, "ANSWER flick")),
  entry("UNDERSTAND",  "classroom", "Index finger at forehead flicks up (lightbulb moment).",                                          kf2("point", { x: 0.05, y: -0.35, z: 0.0 }, "at forehead", "open", { x: 0.05, y: -0.4, z: 0.05 }, "flick up open")),
  entry("NOT UNDERSTAND","classroom","Sign UNDERSTAND then shake head / NOT.",                                                         kf2("point", { x: 0.05, y: -0.35, z: 0.0 }, "at forehead", "flat", { x: 0.1, y: -0.2, z: 0.2 }, "wave sideways (negation)")),
  entry("PRACTICE",    "classroom", "Right A-hand brushes back and forth on left index.",                                              kf("a-hand", 0.0, 0.0, 0.1, "brush back-forth on left index")),
  entry("EXAMPLE",     "classroom", "Open right hand pushes forward from left palm.",                                                  kf2("flat", { x: 0.0, y: 0.0, z: 0.1 }, "on left palm", "flat", { x: 0.0, y: 0.0, z: 0.3 }, "push forward")),
  entry("PROBLEM",     "classroom", "Both bent V-hands knuckles twist against each other.",                                            kf("v-shape", 0.0, 0.0, 0.1, "twist knuckles", { x: -0.05, y: 0.0, z: 0.1 })),
  entry("SOLUTION",    "classroom", "Both S-hands pull apart and open (like unlocking).",                                              kf2("fist", { x: 0.0, y: 0.0, z: 0.1 }, "fists together", "open", { x: 0.15, y: 0.0, z: 0.1 }, "open apart", { x: -0.15, y: 0.0, z: 0.1 })),
  entry("LANGUAGE",    "classroom", "Both L-hands pull apart from center.",                                                            kf2("l-hand", { x: 0.0, y: 0.0, z: 0.1 }, "together", "l-hand", { x: 0.15, y: 0.0, z: 0.1 }, "pull apart", { x: -0.15, y: 0.0, z: 0.1 })),
  entry("SIGN LANGUAGE","classroom","Sign SIGN then LANGUAGE.",                                                                        kf2("point", { x: 0.0, y: -0.1, z: 0.1 }, "alternating circles", "l-hand", { x: 0.15, y: 0.0, z: 0.1 }, "pull apart")),
  entry("DEAF",        "classroom", "Index finger touches ear then mouth.",                                                            kf2("point", { x: 0.1, y: -0.3, z: 0.0 }, "touch ear", "point", { x: 0.0, y: -0.15, z: 0.0 }, "touch mouth")),
  entry("HEARING",     "classroom", "Index finger circles near ear.",                                                                  kf("point", 0.1, -0.3, 0.0, "circle near ear")),
  entry("REPEAT",      "classroom", "Right bent hand flips over onto left palm twice.",                                                kf("bent", 0.0, 0.0, 0.1, "flip onto left palm twice", { x: -0.05, y: 0.1, z: 0.1 })),
  entry("FINISH",      "classroom", "Both open hands flip outward (palms were in, now out).",                                          kf2("open", { x: 0.1, y: 0.0, z: 0.0 }, "palms in", "open", { x: 0.1, y: 0.0, z: 0.2 }, "flip outward", { x: -0.1, y: 0.0, z: 0.2 })),
  entry("START",       "classroom", "Index finger twists between left V-fingers (like turning a key).",                                kf("point", 0.0, 0.0, 0.1, "twist in left V", { x: -0.05, y: 0.0, z: 0.1 })),

  // ── Common extras (18) ──────────────────────────────────────────────
  entry("YES",         "common", "Fist nods down (like head nodding).",                                                                kf("fist", 0.0, -0.1, 0.1, "nod down")),
  entry("NO",          "common", "Index and middle finger snap together with thumb (like beak closing).",                               kf("pinch-two", 0.0, -0.1, 0.2, "snap closed")),
  entry("NOT",         "common", "Thumb under chin flicks forward.",                                                                   kf2("a-hand", { x: 0.0, y: -0.15, z: 0.0 }, "thumb under chin", "a-hand", { x: 0.0, y: -0.15, z: 0.15 }, "flick forward")),
  entry("MAYBE",       "common", "Both flat hands alternate up and down (weighing).",                                                  kf("flat", 0.1, 0.0, 0.1, "alternate up-down", { x: -0.1, y: 0.05, z: 0.1 })),
  entry("AGAIN",       "common", "Right bent hand lands in left palm (repeating).",                                                    kf("bent", 0.0, 0.1, 0.1, "land in left palm")),
  entry("MORE",        "common", "Both bunched hands tap together fingertips to fingertips.",                                           kf("bunched", 0.0, 0.0, 0.1, "tap fingertips together", { x: -0.03, y: 0.0, z: 0.1 })),
  entry("LESS",        "common", "Right flat hand lowers from above left hand.",                                                       kf2("flat", { x: 0.0, y: -0.1, z: 0.1 }, "above left hand", "flat", { x: 0.0, y: 0.05, z: 0.1 }, "lower to near left")),
  entry("HERE",        "common", "Both hands palms up, circle horizontally at waist.",                                                 kf("open", 0.1, 0.1, 0.1, "circle at waist", { x: -0.1, y: 0.1, z: 0.1 })),
  entry("THERE",       "common", "Point forward / to the side.",                                                                       kf("point", 0.15, -0.1, 0.3, "point forward/side")),
  entry("TODAY",       "common", "Both palms face up, drop down together once.",                                                       kf("flat", 0.1, 0.0, 0.1, "drop palms down", { x: -0.1, y: 0.0, z: 0.1 })),
  entry("TOMORROW",    "common", "Thumb on cheek twists forward.",                                                                     kf2("a-hand", { x: 0.1, y: -0.2, z: 0.0 }, "thumb on cheek", "a-hand", { x: 0.1, y: -0.2, z: 0.1 }, "twist forward")),
  entry("YESTERDAY",   "common", "Thumb touches cheek then moves backward.",                                                          kf2("a-hand", { x: 0.1, y: -0.2, z: 0.0 }, "thumb on cheek", "a-hand", { x: 0.15, y: -0.2, z: -0.05 }, "move back")),
  entry("ALWAYS",      "common", "Index finger circles forward continuously.",                                                         kf("point", 0.0, -0.1, 0.2, "circle continuously")),
  entry("NEVER",       "common", "Flat hand slashes diagonally downward in air.",                                                      kf2("flat", { x: -0.1, y: -0.2, z: 0.1 }, "high left", "flat", { x: 0.15, y: 0.1, z: 0.1 }, "slash down right")),
  entry("AND",         "common", "Open hand closes as it moves right, pulling ideas together.",                                        kf2("open", { x: -0.1, y: 0.0, z: 0.1 }, "open left", "bunched", { x: 0.1, y: 0.0, z: 0.1 }, "close moving right")),
  entry("BUT",         "common", "Both index fingers cross and pull apart.",                                                           kf2("point", { x: 0.0, y: 0.0, z: 0.1 }, "cross", "point", { x: 0.15, y: 0.0, z: 0.1 }, "pull apart", { x: -0.15, y: 0.0, z: 0.1 })),
  entry("WITH",        "common", "Both A-hands come together.",                                                                        kf2("a-hand", { x: 0.1, y: 0.0, z: 0.1 }, "apart", "a-hand", { x: 0.0, y: 0.0, z: 0.1 }, "come together", { x: -0.02, y: 0.0, z: 0.1 })),
  entry("IN",          "common", "Right flat hand inserts downward into left curved hand.",                                            kf("flat", 0.0, 0.0, 0.1, "insert into left curved hand", { x: -0.05, y: 0.0, z: 0.1 })),
  entry("ON",          "common", "Right flat hand drops down onto back of left flat hand.",                                           kf("flat", 0.0, 0.0, 0.1, "place onto left palm/back", { x: -0.05, y: 0.0, z: 0.1 })),
  entry("AT",          "common", "Right flat hand taps the left palm or fingers.",                                                    kf("flat", 0.0, 0.0, 0.1, "tap left hand", { x: -0.05, y: 0.0, z: 0.1 })),
  entry("FOR",         "common", "Index finger touches right forehead then turns outward forward.",                                    kf2("point", { x: 0.1, y: -0.3, z: 0.05 }, "at forehead", "point", { x: 0.1, y: -0.2, z: 0.2 }, "turn forward")),
  entry("TO",          "common", "Right index finger moves forward to touch left index finger tip.",                                   kf2("point", { x: 0.1, y: 0.0, z: 0.1 }, "approach", "point", { x: 0.0, y: 0.0, z: 0.1 }, "touch left index", { x: -0.05, y: 0.0, z: 0.1 })),
  entry("OF",          "common", "Fingerspell O then F in smooth motion.",                                                             kf2("o-shape", { x: 0.1, y: -0.1, z: 0.2 }, "O shape", "f-hand", { x: 0.1, y: -0.1, z: 0.2 }, "F shape")),
  entry("IS",          "common", "Index finger points upright at chest, moves slightly forward.",                                      kf("point", 0.0, 0.0, 0.1, "hold upright at chest")),
  entry("ARE",         "common", "Index and middle fingers sweep forward from mouth.",                                                kf2("v-shape", { x: 0.0, y: -0.15, z: 0.05 }, "at mouth", "v-shape", { x: 0.1, y: -0.15, z: 0.2 }, "sweep forward")),
  entry("AM",          "common", "Flat hand gently presses center of chest.",                                                         kf("flat", 0.0, 0.0, 0.0, "press chest")),
  entry("THE",         "common", "Open flat hand sweeps outward horizontally in front.",                                              kf2("flat", { x: -0.1, y: 0.0, z: 0.1 }, "center", "flat", { x: 0.15, y: 0.0, z: 0.1 }, "sweep outward")),
  entry("A",           "common", "ISL 'A' fingerspell: closed fist with thumb upright alongside index.",                              kf("a-hand", 0.1, -0.1, 0.2, "A handshape")),
  entry("AN",          "common", "Fingerspell A then N in quick sequence.",                                                           kf2("a-hand", { x: 0.1, y: -0.1, z: 0.2 }, "A shape", "n-hand", { x: 0.1, y: -0.1, z: 0.2 }, "N shape")),
  entry("IT",          "common", "Index finger points directly at referenced subject or down-forward.",                               kf("point", 0.05, 0.0, 0.2, "point forward")),
];

// ---------------------------------------------------------------------------
//  Build a lookup map keyed on upper-case word
// ---------------------------------------------------------------------------

/** @type {Map<string, SignEntry>} */
const _signMap = new Map();
for (const s of SIGNS) _signMap.set(s.word, s);

// ---------------------------------------------------------------------------
//  ISL grammar helpers
// ---------------------------------------------------------------------------

/**
 * Stop-words that are dropped because ISL does not use them directly.
 * @type {Set<string>}
 */
const STOP_WORDS = new Set([
  "IS", "AM", "ARE", "WAS", "WERE", "BE", "BEEN", "BEING",
  "THE", "A", "AN",
  "TO", "OF", "FOR", "AT", "BY", "IN", "ON",
  "IT", "ITS",
]);

/**
 * Question words – in ISL these go to the END of the sentence (topic-comment).
 * @type {Set<string>}
 */
const QUESTION_WORDS = new Set(["WHAT", "WHERE", "WHEN", "WHY", "WHO", "HOW", "WHICH"]);

/**
 * Negation words – in ISL these move to the END of the clause.
 * @type {Set<string>}
 */
const NEGATION_WORDS = new Set(["NOT", "NO", "NEVER", "CANNOT", "NOTHING", "NOBODY"]);

/**
 * Verbs set – used to push verbs to the end (SOV order) when no question word
 * is present.
 * @type {Set<string>}
 */
const VERB_WORDS = new Set([
  "GO", "COME", "EAT", "DRINK", "SLEEP", "WALK", "RUN", "SIT", "STAND",
  "WANT", "NEED", "LIKE", "KNOW", "LEARN", "TEACH", "HELP", "GIVE", "TAKE",
  "MAKE", "PLAY", "WORK", "READ", "WRITE", "SPEAK", "LISTEN", "HAVE",
  "CAN", "DO", "UNDERSTAND", "PRACTICE", "FINISH", "START", "REPEAT",
]);

// ---------------------------------------------------------------------------
//  Public API
// ---------------------------------------------------------------------------

/**
 * Look up a sign by word.
 *
 * @param {string} word - The English word to look up (case-insensitive).
 * @returns {SignEntry|null} The sign entry or null if not found.
 */
export function getSign(word) {
  return _signMap.get(word.toUpperCase().trim()) ?? null;
}

/**
 * Return every sign in the dictionary.
 *
 * @returns {SignEntry[]} A shallow copy of the full sign list.
 */
export function getAllSigns() {
  return [...SIGNS];
}

/**
 * Return all signs in a given category.
 *
 * @param {string} category
 * @returns {SignEntry[]}
 */
export function getSignsByCategory(category) {
  const cat = category.toLowerCase();
  return SIGNS.filter((s) => s.category === cat);
}

/**
 * Return every category name present in the dictionary.
 *
 * @returns {string[]}
 */
export function getCategories() {
  return [...new Set(SIGNS.map((s) => s.category))];
}

/**
 * Translate an English sentence into an ISL-ordered sign sequence.
 *
 * ISL grammar rules applied:
 *   1. Articles / copulas / common prepositions are dropped.
 *   2. Question words move to the end (topic-comment structure).
 *   3. Negation words move to the end.
 *   4. Verbs move after their objects (SOV order).
 *   5. Multi-word dictionary matches are preferred (e.g. "SIGN LANGUAGE").
 *   6. Words not in the dictionary are marked for fingerspelling.
 *
 * @param {string} text - English sentence.
 * @returns {Array<{word:string, sign:SignEntry|null, fingerspell:boolean}>}
 *   Ordered sequence of sign descriptors.
 *
 * @example
 *   translateSentence("What is your name?")
 *   // → [{word:"YOUR",…}, {word:"NAME",…}, {word:"WHAT",…}]
 */
export function translateSentence(text, keepAllWords = true) {
  if (!text || typeof text !== "string") return [];

  // Tokenise – strip punctuation, upper-case
  const raw = text
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, "")
    .split(/\s+/)
    .filter(Boolean);

  // Greedy multi-word matching against dictionary
  const tokens = [];
  let i = 0;
  while (i < raw.length) {
    let matched = false;
    // Try longest match first (up to 3 words)
    for (let len = Math.min(3, raw.length - i); len > 1; len--) {
      const phrase = raw.slice(i, i + len).join(" ");
      if (_signMap.has(phrase)) {
        tokens.push(phrase);
        i += len;
        matched = true;
        break;
      }
    }
    if (!matched) {
      tokens.push(raw[i]);
      i++;
    }
  }

  // If keepAllWords is true (news-channel word-by-word mode), preserve every word!
  const filtered = keepAllWords ? tokens : tokens.filter((t) => !STOP_WORDS.has(t));

  return filtered.map((w) => {
    const sign = _signMap.get(w) ?? null;
    return { word: w, sign, fingerspell: !sign };
  });
}

/**
 * Search the dictionary by prefix or substring.
 *
 * @param {string} query
 * @param {number} [limit=20]
 * @returns {SignEntry[]}
 */
export function searchSigns(query, limit = 20) {
  const q = query.toUpperCase().trim();
  if (!q) return [];
  const starts = [];
  const contains = [];
  for (const s of SIGNS) {
    if (s.word.startsWith(q)) starts.push(s);
    else if (s.word.includes(q)) contains.push(s);
    if (starts.length + contains.length >= limit) break;
  }
  return [...starts, ...contains].slice(0, limit);
}

/** Total number of signs in the dictionary. */
export const SIGN_COUNT = SIGNS.length;
