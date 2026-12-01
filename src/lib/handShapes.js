/**
 * @fileoverview Hand shape library for the SignBridge character.
 *
 * A "hand shape" says how every finger of the character's hand is bent.
 * Finger bends are written as three angles in degrees: [knuckle, middle joint, tip joint].
 * 0 = straight finger, bigger numbers = more curled.
 *
 * Thumb is described by two direction angles (a0 = base segment, a1 = tip segment):
 *   0 = pointing straight up, positive = away from the palm, negative = across the palm.
 *
 * The names used here match the hand shape names in islDictionary.js
 * ("open", "flat", "fist", "point", "v-shape" ...) and the finger states of the
 * fingerspelling alphabet in islFingerSpelling.js ("up", "closed", "curved" ...).
 */

import { getLetterConfig } from "./islFingerSpelling";

// ---- Finger bend presets -------------------------------------------------
const STR = [0, 0, 0]; //     straight
const CUR = [80, 100, 55]; // fully curled into the palm
const HALF = [38, 52, 34]; // gently curved (C shape)
const BENT = [58, 74, 36]; // bent towards the thumb
const HOOK = [6, 92, 34]; //  hooked
const KNUCKLE = [62, 6, 6]; // bent only at the knuckles (flat "table" hand)

// ---- Thumb presets -------------------------------------------------------
const TH = {
  out: { a0: 40, a1: 34 },
  side: { a0: 16, a1: 8 }, //       resting beside a flat hand
  up: { a0: 8, a1: 2, front: 1 }, //  thumbs-up
  right: { a0: 82, a1: 76 }, //     L shape / thumb sticking straight out
  across: { a0: -68, a1: -52, front: 1 }, // folded across the palm
  tucked: { a0: -38, a1: -26, front: 0 }, // hidden behind the fingers
  curved: { a0: 58, a1: 14 }, //     thumb arcs up towards the fingertips (C shape, side view)
  pinchIndex: { a0: -10, a1: -30, touch: 0 },
};

const shape = (index, middle, ring, pinky, spread, thumb, extra = {}) => ({
  fingers: [index, middle, ring, pinky],
  spread,
  thumb: { front: 0, touch: -1, ...thumb, ...(thumb.touch >= 0 ? { front: 1 } : {}) },
  ...extra,
});

/** Shapes used by the word dictionary. */
const WORD_SHAPES = {
  open: shape(STR, STR, STR, STR, 16, TH.out),
  flat: shape(STR, STR, STR, STR, 2, TH.side),
  fist: shape(CUR, CUR, CUR, CUR, 0, TH.across),
  point: shape(STR, CUR, CUR, CUR, 0, TH.across),
  "a-hand": shape(CUR, CUR, CUR, CUR, 0, TH.up),
  "v-shape": shape(STR, STR, CUR, CUR, 26, TH.across),
  "h-hand": shape(STR, STR, CUR, CUR, 3, TH.across),
  "y-hand": shape(CUR, CUR, CUR, STR, 0, TH.right),
  "c-shape": shape(HALF, HALF, HALF, HALF, 6, TH.curved, { rot: 0, facing: 0.12 }),
  curved: shape([24, 38, 24], [24, 38, 24], [24, 38, 24], [24, 38, 24], 8, TH.curved),
  bunched: shape([34, 70, 40], [36, 72, 40], [36, 72, 40], [34, 70, 40], 0, { a0: -18, a1: -44, front: 1, touch: 1 }),
  bent: shape(KNUCKLE, KNUCKLE, KNUCKLE, KNUCKLE, 2, TH.side),
  pinch: shape([40, 58, 32], HALF, STR, STR, 14, TH.pinchIndex),
  "pinch-two": shape([40, 58, 32], [40, 58, 32], CUR, CUR, 6, TH.pinchIndex),
  "o-shape": shape([46, 62, 40], [46, 62, 40], [46, 62, 40], [46, 62, 40], 4, { ...TH.pinchIndex }),
  "f-hand": shape([46, 62, 36], STR, STR, STR, 16, TH.pinchIndex),
  "l-hand": shape(STR, CUR, CUR, CUR, 0, TH.right),
  "w-hand": shape(STR, STR, STR, CUR, 28, TH.across),
  "point-thumb": shape(STR, CUR, CUR, CUR, 0, TH.up),
  claw: shape([30, 56, 40], [30, 56, 40], [30, 56, 40], [30, 56, 40], 20, { a0: 34, a1: 6 }),
  hook: shape(HOOK, CUR, CUR, CUR, 0, TH.across),
  three: shape(STR, STR, STR, CUR, 22, TH.across),
  four: shape(STR, STR, STR, STR, 8, TH.across),
  // Indian number signs (approximate): thumb meets one fingertip, other fingers stay up.
  "six-isl": shape(STR, STR, STR, [40, 60, 34], 18, { a0: -6, a1: -30, touch: 3 }),
  "seven-isl": shape(STR, STR, [40, 60, 34], STR, 18, { a0: -6, a1: -30, touch: 2 }),
  "eight-isl": shape(STR, [40, 60, 34], STR, STR, 18, { a0: -6, a1: -30, touch: 1 }),
  "nine-isl": shape([44, 62, 36], STR, STR, STR, 18, { a0: -6, a1: -30, touch: 0 }),
};

/** Maps the finger words used in islFingerSpelling.js to bend presets. */
function fingerFromState(state) {
  switch (state) {
    case "up":
    case "extended":
    case "up_spread":
    case "up_together":
    case "horizontal":
    case "down":
    case "angled":
      return STR;
    case "curved":
      return HALF;
    case "bent":
      return BENT;
    case "hooked":
      return HOOK;
    case "touching_thumb":
      return [46, 62, 36];
    case "crossed":
      return STR;
    case "curled":
    case "closed":
    case "draped":
    case "holding":
    default:
      return CUR;
  }
}

function thumbFromState(state) {
  switch (state) {
    case "up":
      return TH.up;
    case "out":
    case "extended":
      return TH.out;
    case "horizontal":
      return TH.right;
    case "curved":
      return TH.curved;
    case "across":
    case "across_front":
      return TH.across;
    case "touching":
    case "touching_index":
      return { a0: -6, a1: -30, touch: 0 };
    case "meet_tips":
      return { a0: -6, a1: -30, touch: 0 };
    case "between":
    case "between_index_middle":
      return { a0: -30, a1: -20, front: 1 };
    case "down":
      return { a0: 150, a1: 160 };
    default:
      return TH.tucked; // tucked, holding, closed, under_*, draped ...
  }
}

/** Hand rotation hints for letters that are held sideways or pointing down. */
function letterOrientation(states) {
  const vals = Object.values(states);
  if (states.thumb === "curved" || states.thumb === "meet_tips") return { rot: 0, facing: 0.1 }; // C and O are shown from the side
  if (vals.includes("horizontal")) return { rot: 84, facing: 0.35 };
  if (states.index === "down" || states.thumb === "down") return { rot: 176, facing: 0.4 };
  return {};
}

function shapeFromLetter(letter) {
  const cfg = getLetterConfig(letter);
  if (!cfg) return WORD_SHAPES.open;
  const st = cfg.fingerStates;
  const fingers = [st.index, st.middle, st.ring, st.pinky].map(fingerFromState);
  let spread = 8;
  if (st.index === "up_spread") spread = 30;
  if (st.index === "up_together") spread = 0;
  if (st.index === "up" && st.middle === "up" && st.ring === "up" && st.pinky === "up") spread = 12;
  if (st.index === "up" && st.middle === "up" && st.ring === "up" && st.pinky !== "up") spread = 24;
  if (st.index === "crossed") spread = -6;
  if (st.thumb === "touching" || st.thumb === "meet_tips" || st.thumb === "touching_index") spread = 16;
  const th = { front: 0, touch: -1, ...thumbFromState(st.thumb) };
  if (th.touch >= 0) th.front = 1;
  const out = { fingers, spread, thumb: th, ...letterOrientation(st) };
  if (st.thumb === "meet_tips") {
    // O shape: all fingers curve in to meet the thumb
    out.fingers = [[46, 62, 40], [46, 62, 40], [46, 62, 40], [46, 62, 40]];
    out.spread = 3;
  }
  return out;
}

/**
 * Looks up a hand shape by dictionary name ("open", "fist", "letter-A" ...).
 * Always returns a complete shape, falling back to an open hand.
 */
export function resolveHandShape(name) {
  const key = String(name || "open").toLowerCase();
  if (key.startsWith("letter-")) return shapeFromLetter(key.slice(7).toUpperCase());
  return WORD_SHAPES[key] || WORD_SHAPES.open;
}

/** Relaxed, slightly curled hand used when the character is not signing. */
export const RELAXED_SHAPE = shape([22, 30, 18], [26, 34, 20], [30, 38, 22], [34, 42, 24], 6, { a0: 22, a1: 8, front: 0, touch: -1 });
