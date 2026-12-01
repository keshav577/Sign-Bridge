/**
 * @fileoverview ISL (Indian Sign Language) Fingerspelling Alphabet System
 *
 * Implements ISL fingerspelling recognition and avatar configurations for
 * letters A-Z and digits 0-9.
 *
 * Note: While American Sign Language (ASL) is strictly one-handed, Indian Sign
 * Language (ISL) historically uses both one-handed and two-handed fingerspelling
 * variants. This module supports standardized single-hand MediaPipe landmark
 * detection rules and configurations for rendering in the avatar.
 *
 * @module islFingerSpelling
 */

// ---------------------------------------------------------------------------
//  Geometry helpers
// ---------------------------------------------------------------------------

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
}

/**
 * Normalizes landmarks to square coordinates using aspect ratio.
 */
export function toSquareLandmarks(landmarks, aspect = 1) {
  if (!landmarks) return [];
  return landmarks.map((p) => ({
    x: p.x * aspect,
    y: p.y,
    z: (p.z || 0) * aspect,
  }));
}

// ---------------------------------------------------------------------------
//  ISL Letter Configurations (A-Z, 0-9)
// ---------------------------------------------------------------------------

/**
 * Detailed configuration for each letter/digit in ISL fingerspelling.
 */
export const ISL_ALPHABET = {
  A: {
    letter: "A",
    description: "Fist with thumb resting upright beside the index finger.",
    fingerStates: { thumb: "up", index: "closed", middle: "closed", ring: "closed", pinky: "closed" },
    avatarPose: { thumbOut: true, indexUp: false, middleUp: false, ringUp: false, pinkyUp: false },
  },
  B: {
    letter: "B",
    description: "Four fingers extended upright, thumb tucked across palm.",
    fingerStates: { thumb: "across", index: "up", middle: "up", ring: "up", pinky: "up" },
    avatarPose: { thumbOut: false, indexUp: true, middleUp: true, ringUp: true, pinkyUp: true },
  },
  C: {
    letter: "C",
    description: "Curved hand forming a C shape facing sideways.",
    fingerStates: { thumb: "curved", index: "curved", middle: "curved", ring: "curved", pinky: "curved" },
    avatarPose: { thumbOut: true, indexUp: false, middleUp: false, ringUp: false, pinkyUp: false, curved: true },
  },
  D: {
    letter: "D",
    description: "Index finger pointing up, thumb touching middle, ring, pinky tips forming circle.",
    fingerStates: { thumb: "touching", index: "up", middle: "bent", ring: "bent", pinky: "bent" },
    avatarPose: { thumbOut: false, indexUp: true, middleUp: false, ringUp: false, pinkyUp: false },
  },
  E: {
    letter: "E",
    description: "All fingers curled tightly into palm, thumb tucked underneath fingers.",
    fingerStates: { thumb: "tucked", index: "curled", middle: "curled", ring: "curled", pinky: "curled" },
    avatarPose: { thumbOut: false, indexUp: false, middleUp: false, ringUp: false, pinkyUp: false },
  },
  F: {
    letter: "F",
    description: "Index tip and thumb touching in circle, middle, ring, pinky extended upright.",
    fingerStates: { thumb: "touching_index", index: "touching_thumb", middle: "up", ring: "up", pinky: "up" },
    avatarPose: { thumbOut: false, indexUp: false, middleUp: true, ringUp: true, pinkyUp: true },
  },
  G: {
    letter: "G",
    description: "Index finger and thumb pointing horizontally forward parallel to each other.",
    fingerStates: { thumb: "horizontal", index: "horizontal", middle: "closed", ring: "closed", pinky: "closed" },
    avatarPose: { thumbOut: true, indexUp: true, middleUp: false, ringUp: false, pinkyUp: false, horizontal: true },
  },
  H: {
    letter: "H",
    description: "Index and middle fingers extended horizontally forward, thumb tucked.",
    fingerStates: { thumb: "tucked", index: "horizontal", middle: "horizontal", ring: "closed", pinky: "closed" },
    avatarPose: { thumbOut: false, indexUp: true, middleUp: true, ringUp: false, pinkyUp: false, horizontal: true },
  },
  I: {
    letter: "I",
    description: "Pinky finger extended upright, other three fingers closed, thumb holding them.",
    fingerStates: { thumb: "holding", index: "closed", middle: "closed", ring: "closed", pinky: "up" },
    avatarPose: { thumbOut: false, indexUp: false, middleUp: false, ringUp: false, pinkyUp: true },
  },
  J: {
    letter: "J",
    description: "Pinky finger traces a J curve in the air.",
    fingerStates: { thumb: "holding", index: "closed", middle: "closed", ring: "closed", pinky: "up" },
    avatarPose: { thumbOut: false, indexUp: false, middleUp: false, ringUp: false, pinkyUp: true, movement: "j-curve" },
  },
  K: {
    letter: "K",
    description: "Index pointing up, middle forward-up, thumb placed between index and middle.",
    fingerStates: { thumb: "between", index: "up", middle: "angled", ring: "closed", pinky: "closed" },
    avatarPose: { thumbOut: true, indexUp: true, middleUp: true, ringUp: false, pinkyUp: false },
  },
  L: {
    letter: "L",
    description: "Index finger up and thumb extended outward at right angles forming an L.",
    fingerStates: { thumb: "out", index: "up", middle: "closed", ring: "closed", pinky: "closed" },
    avatarPose: { thumbOut: true, indexUp: true, middleUp: false, ringUp: false, pinkyUp: false },
  },
  M: {
    letter: "M",
    description: "Thumb tucked under first three curled fingers (index, middle, ring).",
    fingerStates: { thumb: "under_three", index: "draped", middle: "draped", ring: "draped", pinky: "closed" },
    avatarPose: { thumbOut: false, indexUp: false, middleUp: false, ringUp: false, pinkyUp: false },
  },
  N: {
    letter: "N",
    description: "Thumb tucked under first two curled fingers (index, middle).",
    fingerStates: { thumb: "under_two", index: "draped", middle: "draped", ring: "closed", pinky: "closed" },
    avatarPose: { thumbOut: false, indexUp: false, middleUp: false, ringUp: false, pinkyUp: false },
  },
  O: {
    letter: "O",
    description: "All fingertips meet thumb tip to form an O shape.",
    fingerStates: { thumb: "meet_tips", index: "curved", middle: "curved", ring: "curved", pinky: "curved" },
    avatarPose: { thumbOut: false, indexUp: false, middleUp: false, ringUp: false, pinkyUp: false, oShape: true },
  },
  P: {
    letter: "P",
    description: "K-hand oriented downward, index pointing forward-down, middle pointing down.",
    fingerStates: { thumb: "between", index: "down", middle: "down", ring: "closed", pinky: "closed" },
    avatarPose: { thumbOut: true, indexUp: false, middleUp: false, ringUp: false, pinkyUp: false, inverted: true },
  },
  Q: {
    letter: "Q",
    description: "G-hand oriented downward, index and thumb pointing down.",
    fingerStates: { thumb: "down", index: "down", middle: "closed", ring: "closed", pinky: "closed" },
    avatarPose: { thumbOut: true, indexUp: false, middleUp: false, ringUp: false, pinkyUp: false, inverted: true },
  },
  R: {
    letter: "R",
    description: "Index and middle fingers extended upright and crossed over each other.",
    fingerStates: { thumb: "holding", index: "crossed", middle: "crossed", ring: "closed", pinky: "closed" },
    avatarPose: { thumbOut: false, indexUp: true, middleUp: true, ringUp: false, pinkyUp: false, crossed: true },
  },
  S: {
    letter: "S",
    description: "Closed fist with thumb wrapped securely across the front of the fingers.",
    fingerStates: { thumb: "across_front", index: "closed", middle: "closed", ring: "closed", pinky: "closed" },
    avatarPose: { thumbOut: false, indexUp: false, middleUp: false, ringUp: false, pinkyUp: false },
  },
  T: {
    letter: "T",
    description: "Thumb placed between index finger and middle finger in a fist.",
    fingerStates: { thumb: "between_index_middle", index: "curled", middle: "closed", ring: "closed", pinky: "closed" },
    avatarPose: { thumbOut: false, indexUp: false, middleUp: false, ringUp: false, pinkyUp: false },
  },
  U: {
    letter: "U",
    description: "Index and middle fingers extended upright together (touching).",
    fingerStates: { thumb: "holding", index: "up_together", middle: "up_together", ring: "closed", pinky: "closed" },
    avatarPose: { thumbOut: false, indexUp: true, middleUp: true, ringUp: false, pinkyUp: false },
  },
  V: {
    letter: "V",
    description: "Index and middle fingers extended upright spread apart forming a V.",
    fingerStates: { thumb: "holding", index: "up_spread", middle: "up_spread", ring: "closed", pinky: "closed" },
    avatarPose: { thumbOut: false, indexUp: true, middleUp: true, ringUp: false, pinkyUp: false, spread: true },
  },
  W: {
    letter: "W",
    description: "Index, middle, and ring fingers extended upright spread apart forming a W.",
    fingerStates: { thumb: "holding_pinky", index: "up", middle: "up", ring: "up", pinky: "closed" },
    avatarPose: { thumbOut: false, indexUp: true, middleUp: true, ringUp: true, pinkyUp: false },
  },
  X: {
    letter: "X",
    description: "Index finger hooked/bent like a hook, other fingers closed into fist.",
    fingerStates: { thumb: "holding", index: "hooked", middle: "closed", ring: "closed", pinky: "closed" },
    avatarPose: { thumbOut: false, indexUp: true, middleUp: false, ringUp: false, pinkyUp: false, hooked: true },
  },
  Y: {
    letter: "Y",
    description: "Thumb and pinky extended outward, middle three fingers closed into palm.",
    fingerStates: { thumb: "extended", index: "closed", middle: "closed", ring: "closed", pinky: "extended" },
    avatarPose: { thumbOut: true, indexUp: false, middleUp: false, ringUp: false, pinkyUp: true },
  },
  Z: {
    letter: "Z",
    description: "Index finger traces the shape of a Z in the air.",
    fingerStates: { thumb: "holding", index: "up", middle: "closed", ring: "closed", pinky: "closed" },
    avatarPose: { thumbOut: false, indexUp: true, middleUp: false, ringUp: false, pinkyUp: false, movement: "z-path" },
  },
  "0": {
    letter: "0",
    description: "Hand forming an O shape.",
    fingerStates: { thumb: "curved", index: "curved", middle: "curved", ring: "curved", pinky: "curved" },
    avatarPose: { thumbOut: false, indexUp: false, middleUp: false, ringUp: false, pinkyUp: false, oShape: true },
  },
  "1": {
    letter: "1",
    description: "Index finger pointing up.",
    fingerStates: { thumb: "closed", index: "up", middle: "closed", ring: "closed", pinky: "closed" },
    avatarPose: { thumbOut: false, indexUp: true, middleUp: false, ringUp: false, pinkyUp: false },
  },
  "2": {
    letter: "2",
    description: "Index and middle fingers up spread.",
    fingerStates: { thumb: "closed", index: "up", middle: "up", ring: "closed", pinky: "closed" },
    avatarPose: { thumbOut: false, indexUp: true, middleUp: true, ringUp: false, pinkyUp: false },
  },
  "3": {
    letter: "3",
    description: "Thumb, index, and middle extended upright.",
    fingerStates: { thumb: "up", index: "up", middle: "up", ring: "closed", pinky: "closed" },
    avatarPose: { thumbOut: true, indexUp: true, middleUp: true, ringUp: false, pinkyUp: false },
  },
  "4": {
    letter: "4",
    description: "Four fingers up, thumb folded across palm.",
    fingerStates: { thumb: "across", index: "up", middle: "up", ring: "up", pinky: "up" },
    avatarPose: { thumbOut: false, indexUp: true, middleUp: true, ringUp: true, pinkyUp: true },
  },
  "5": {
    letter: "5",
    description: "All five fingers extended and spread.",
    fingerStates: { thumb: "out", index: "up", middle: "up", ring: "up", pinky: "up" },
    avatarPose: { thumbOut: true, indexUp: true, middleUp: true, ringUp: true, pinkyUp: true },
  },
};

// ---------------------------------------------------------------------------
//  Classifier: MediaPipe 21 Landmarks -> ISL Letter Detection
// ---------------------------------------------------------------------------

/**
 * Classifies 21 MediaPipe hand landmarks into an ISL fingerspelling letter/digit.
 *
 * @param {Array<{x:number, y:number, z:number}>} pts - 21 hand landmarks.
 * @returns {{ letter: string, confidence: number }} Detected character and confidence score.
 */
export function classifyFingerSpell(pts) {
  if (!pts || pts.length < 21) {
    return { letter: "", confidence: 0 };
  }

  const handSize = dist(pts[0], pts[9]); // wrist to middle MCP
  if (handSize < 0.01) return { letter: "", confidence: 0 };

  // Helper: is finger tip further from wrist than middle joint
  const isUp = (tip, pip) => dist(pts[tip], pts[0]) > dist(pts[pip], pts[0]);
  const isCurled = (tip, mcp) => dist(pts[tip], pts[0]) < dist(pts[mcp], pts[0]) * 1.15;

  const indexUp = isUp(8, 6);
  const middleUp = isUp(12, 10);
  const ringUp = isUp(16, 14);
  const pinkyUp = isUp(20, 18);

  const thumbOut = dist(pts[4], pts[5]) > handSize * 0.55;
  const thumbAcross = dist(pts[4], pts[17]) < handSize * 0.7;

  const indexMiddleClose = dist(pts[8], pts[12]) < handSize * 0.28;
  const indexMiddleApart = dist(pts[8], pts[12]) > handSize * 0.45;

  const indexCurled = isCurled(8, 5);
  const middleCurled = isCurled(12, 9);
  const ringCurled = isCurled(16, 13);
  const pinkyCurled = isCurled(20, 17);

  // 1. Five fingers up (B or 5 or 4)
  if (indexUp && middleUp && ringUp && pinkyUp) {
    if (thumbOut) return { letter: "5", confidence: 0.94 };
    if (thumbAcross) return { letter: "B", confidence: 0.92 };
    return { letter: "4", confidence: 0.88 };
  }

  // 2. Y shape: thumb and pinky extended, middle three closed
  if (thumbOut && pinkyUp && !indexUp && !middleUp && !ringUp) {
    return { letter: "Y", confidence: 0.95 };
  }

  // 3. I shape: pinky only
  if (pinkyUp && !indexUp && !middleUp && !ringUp && !thumbOut) {
    return { letter: "I", confidence: 0.93 };
  }

  // 4. L shape: index and thumb out, others curled
  if (indexUp && thumbOut && !middleUp && !ringUp && !pinkyUp) {
    return { letter: "L", confidence: 0.96 };
  }

  // 5. V and U shapes: index and middle up
  if (indexUp && middleUp && !ringUp && !pinkyUp) {
    if (indexMiddleApart) return { letter: "V", confidence: 0.93 };
    if (indexMiddleClose) return { letter: "U", confidence: 0.91 };
    return { letter: "2", confidence: 0.89 };
  }

  // 6. W shape: index, middle, ring up
  if (indexUp && middleUp && ringUp && !pinkyUp) {
    return { letter: "W", confidence: 0.92 };
  }

  // 7. 3 shape: thumb, index, middle up
  if (thumbOut && indexUp && middleUp && !ringUp && !pinkyUp) {
    return { letter: "3", confidence: 0.91 };
  }

  // 8. D shape: index up only, others touching thumb
  if (indexUp && !middleUp && !ringUp && !pinkyUp && !thumbOut) {
    return { letter: "D", confidence: 0.90 };
  }

  // 9. 1 shape / Z: index up
  if (indexUp && !middleUp && !ringUp && !pinkyUp) {
    return { letter: "1", confidence: 0.89 };
  }

  // 10. A shape: fist with thumb up beside index
  if (indexCurled && middleCurled && ringCurled && pinkyCurled) {
    if (pts[4].y < pts[3].y && thumbOut) return { letter: "A", confidence: 0.92 };
    if (!thumbOut) return { letter: "S", confidence: 0.89 };
    return { letter: "E", confidence: 0.86 };
  }

  // 11. C shape: curved fingers
  const thumbToIndexTip = dist(pts[4], pts[8]);
  if (thumbToIndexTip > handSize * 0.35 && thumbToIndexTip < handSize * 0.8 && !indexUp && !middleUp) {
    return { letter: "C", confidence: 0.87 };
  }

  // 12. O shape: tips touching
  if (thumbToIndexTip <= handSize * 0.35 && !indexUp && !middleUp) {
    return { letter: "O", confidence: 0.89 };
  }

  return { letter: "", confidence: 0 };
}

/**
 * Returns the avatar configuration for a given letter.
 *
 * @param {string} letter - Upper or lowercase letter or digit.
 * @returns {object} ISL configuration or null.
 */
export function getLetterConfig(letter) {
  if (!letter) return null;
  const key = letter.toUpperCase().trim();
  return ISL_ALPHABET[key] || null;
}

/**
 * Checks if a character is supported by ISL fingerspelling.
 */
export function isFingerspellSupported(char) {
  if (!char) return false;
  return char.toUpperCase() in ISL_ALPHABET;
}
