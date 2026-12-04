/**
 * @fileoverview Sign classifier for SignBridge.
 *
 * Two sources of knowledge work together:
 *
 *   1. TRAINED SIGNS (most accurate): the user records each sign a few times in the
 *      Train panel. We store the hand descriptions and match new camera frames against
 *      them with a nearest-neighbour search. A sign is only accepted when it is
 *      (a) close enough to what was trained and (b) clearly better than the next best sign.
 *
 *   2. BUILT-IN STARTER SIGNS: a few easy hand shapes (B, V, L, Y, Peace, Good ...)
 *      that work without training. Shapes that cannot be told apart reliably from
 *      geometry alone (A/S/E/M/N/T ...) are NOT guessed; they need training.
 *
 * Moving signs (like "Thank you" or "Water") are matched with Dynamic Time Warping.
 *
 * @module signClassifier
 */

import {
  FEATURE_VERSION,
  STATIC_SLOT_DIM,
  FULL_SLOT_DIM,
  extendSlotVector,
  staticDescriptor,
  staticDistance,
  motionDistance,
  makeFrameData,
  packVec,
  unpackVec,
  buildMotionSequence,
} from "./handFeatures.js";

export const STORAGE_KEY = "signbridge-model-v1";
export const STATIC_MIN_SAMPLES = 28; // a still sign needs 2 recordings (14 poses each) before it is used
export const MOTION_MIN_SEQS = 3; // a moving sign needs at least this many recordings
const STATIC_MAX_SAMPLES = 120;
const STATIC_PER_RECORDING = 14;
const GUESS_MIN_RULE_SCORE = 0.2; // a built-in rule must fit at least this well to be offered as a guess
const BUILTIN_MIN_SEPARATION = 0.25; // built-in guesses must beat the runner-up by 25%
const MIN_SEPARATION = 0.12; // the best sign must be at least 12% closer than the second best

// ---------------------------------------------------------------------------
//  Small helpers
// ---------------------------------------------------------------------------
const clamp01 = (v) => Math.min(1, Math.max(0, v));

export function normalizeLabel(text) {
  return String(text || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");
}

/** "A".."Z" and "0".."9" are letters, everything else is a word. */
export function labelType(label) {
  return /^[A-Z0-9]$/.test(label) ? "letter" : "word";
}

function makeRecId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function percentile(values, p) {
  if (!values.length) return 0;
  const a = [...values].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(p * (a.length - 1) + 0.5))];
}

function meanOfSmallest(values, k) {
  const a = [...values].sort((x, y) => x - y).slice(0, k);
  return a.reduce((s, v) => s + v, 0) / (a.length || 1);
}

// ---------------------------------------------------------------------------
//  Built-in starter signs (geometry rules with soft scores)
// ---------------------------------------------------------------------------
// Each rule is [feature, target, weight]. Features come from computeHandFeatures:
//   e1..e4 = openness of index, middle, ring, pinky (0 curled .. 1 straight)
//   thumbOut, pinch (thumb touches index), thumbMiddle (thumb touches middle),
//   spreadIM (index and middle apart), thumbUp
const ALL_EXT = (v, w = 1) => [
  ["e1", v, w],
  ["e2", v, w],
  ["e3", v, w],
  ["e4", v, w],
];
const EXT = (a, b, c, d, w = 1) => [
  ["e1", a, w],
  ["e2", b, w],
  ["e3", c, w],
  ["e4", d, w],
];

// "UP" = the fingers point up the screen. Letters like G and H look like L and V,
// but the hand is turned sideways, so being upright tells them apart.
const UP = ["axisUp", 0.9, 0.9];

export const BUILTIN_LETTERS = {
  B: [...ALL_EXT(1), ["thumbOut", 0, 1], ["spreadIM", 0, 1], UP],
  "5": [...ALL_EXT(1), ["thumbOut", 1, 1], ["spreadIM", 1, 1], UP],
  "4": [...ALL_EXT(1), ["thumbOut", 0, 1], ["spreadIM", 1, 1], UP],
  W: [...EXT(1, 1, 1, 0), ["thumbOut", 0, 0.7], ["spreadIM", 1, 0.8], UP],
  V: [...EXT(1, 1, 0, 0), ["thumbOut", 0, 0.7], ["spreadIM", 1, 1], ["thumbMiddle", 0, 0.5], ["crossIM", 0, 0.5], UP],
  U: [...EXT(1, 1, 0, 0), ["thumbOut", 0, 0.7], ["spreadIM", 0, 1], ["thumbMiddle", 0, 0.5], ["crossIM", 0, 0.7], UP],
  L: [...EXT(1, 0, 0, 0), ["thumbOut", 1, 1.2], UP],
  Y: [...EXT(0, 0, 0, 1), ["thumbOut", 1, 1.2]],
  I: [...EXT(0, 0, 0, 1), ["thumbOut", 0, 0.7], UP],
  "1": [...EXT(1, 0, 0, 0), ["thumbOut", 0, 0.7], ["thumbMiddle", 0, 0.8], UP],
  D: [...EXT(1, 0, 0, 0), ["thumbOut", 0, 0.7], ["thumbMiddle", 1, 1.2], UP],
  F: [...EXT(0, 1, 1, 1), ["pinch", 1, 1.5]],
  O: [...ALL_EXT(0.45, 0.8), ["pinch", 1, 1.3]],
  C: [...ALL_EXT(0.6, 0.8), ["thumbOut", 0.7, 0.7], ["pinch", 0, 1]],
  "3": [...EXT(1, 1, 0, 0), ["thumbOut", 1, 1], ["spreadIM", 1, 0.8], UP],

  // ---- the remaining letters (ASL-style one-hand shapes, like the ones above) ----
  // These are best-effort geometry rules. They have NOT been checked on real hands. Look-alike
  // fists (A S E M N T) are the weakest: when two letters score almost the same the app refuses to
  // guess. Training a letter always replaces its built-in rule.
  // J and Z are drawn in the air (a movement) so they cannot be read from one still picture.
  R: [...EXT(1, 1, 0, 0), ["spreadIM", 0, 0.8], ["crossIM", 1, 1.5], ["thumbOut", 0, 0.5], UP],
  K: [...EXT(1, 1, 0, 0), ["spreadIM", 1, 0.9], ["thumbMiddle", 1, 1.4], UP],
  G: [...EXT(1, 0, 0, 0), ["thumbOut", 0.8, 1], ["axisUp", 0, 1.3]],
  H: [...EXT(1, 1, 0, 0), ["spreadIM", 0, 0.8], ["thumbMiddle", 0.6, 0.6], ["axisUp", 0, 1.3]],
  P: [...EXT(1, 1, 0, 0), ["spreadIM", 1, 0.7], ["thumbMiddle", 1, 1.2], ["axisUp", -0.6, 1.3]],
  Q: [...EXT(1, 0, 0, 0), ["thumbOut", 0.8, 1], ["axisUp", -0.6, 1.3]],
  X: [["e1", 0.45, 1.3], ["e2", 0, 1], ["e3", 0, 1], ["e4", 0, 1], ["thumbOut", 0, 0.7], ["thumbUp", 0, 0.5], UP],
  A: [...ALL_EXT(0, 1.1), ["thumbOut", 0.7, 1], ["thumbUp", 0.8, 1], UP],
  S: [...ALL_EXT(0, 1.1), ["thumbOut", 0, 1], ["thumbUp", 0, 0.8], ["tIdx", 0.45, 1], ["tMid", 0.45, 1], ["tRing", 0.15, 1], ["tPinky", 0, 1], UP],
  E: [...ALL_EXT(0.3, 1.2), ["thumbOut", 0, 1], ["thumbUp", 0, 0.8], ["tIdx", 0.3, 0.5], UP],
  T: [...ALL_EXT(0, 1), ["thumbOut", 0, 0.8], ["tIdx", 1, 2.2], ["tMid", 0.3, 1.5], ["tRing", 0, 1.2], ["tPinky", 0, 1], UP],
  N: [...ALL_EXT(0, 1), ["thumbOut", 0, 0.8], ["tIdx", 0.15, 1.5], ["tMid", 1, 2.2], ["tRing", 0.5, 1.5], ["tPinky", 0, 1], UP],
  M: [...ALL_EXT(0, 1), ["thumbOut", 0, 0.8], ["tIdx", 0, 1], ["tMid", 0.25, 1.5], ["tRing", 1, 2.2], ["tPinky", 0.6, 1.5], UP],
};

export const BUILTIN_WORDS = {
  HELLO: [...ALL_EXT(1)],
  PEACE: [...EXT(1, 1, 0, 0), ["thumbOut", 0, 0.5], ["spreadIM", 1, 1], UP],
  GOOD: [...ALL_EXT(0), ["thumbUp", 1, 1.5], ["thumbOut", 1, 0.7]],
  HELP: [...ALL_EXT(0), ["thumbOut", 0, 1], ["thumbUp", 0, 0.8]],
  // "I LOVE YOU": [...EXT(1, 0, 0, 1), ["thumbOut", 1, 1]],
  YOU: [...EXT(1, 0, 0, 0), ["thumbOut", 0, 0.5]],
  OKAY: [...EXT(0, 1, 1, 1), ["pinch", 1, 1.5]],
};

/** Letters that cannot be read from one still picture at all (J and Z are drawn in the air) and numbers without a rule. */
export const NEEDS_TRAINING_LETTERS = "J Z 0 2 6 7 8 9".split(" ");

/** Built-in letters that exist but are the least reliable (look-alike fists, small finger differences). Training them improves them. */
export const APPROXIMATE_LETTERS = "A E G H K M N P Q R S T X".split(" ");

/** For testing: how well do the built-in rules fit a set of hand numbers? Returns [{label, s}] best first. */
export function rankBuiltIn(features, mode = "letters") {
  const table = mode === "letters" ? BUILTIN_LETTERS : BUILTIN_WORDS;
  return Object.entries(table)
    .map(([label, rules]) => ({ label, s: ruleScore(features, rules) }))
    .sort((a, b) => b.s - a.s);
}

function featureValue(f, name) {
  switch (name) {
    case "e1":
      return f.ext[0];
    case "e2":
      return f.ext[1];
    case "e3":
      return f.ext[2];
    case "e4":
      return f.ext[3];
    default:
      return f[name];
  }
}

function ruleScore(f, rules) {
  const sigma = 0.45;
  let sum = 0;
  for (const [name, target, w] of rules) {
    const d = featureValue(f, name) - target;
    sum += w * d * d;
  }
  return Math.exp(-sum / (2 * sigma * sigma));
}

// ---------------------------------------------------------------------------
//  Learned weights: which hand numbers matter for THIS user's signs?
// ---------------------------------------------------------------------------
// A number that stays the same every time a sign is shown (e.g. "the thumb is
// across the palm") is trusted. A number that changes a lot between two
// recordings of the same sign (e.g. how the whole hand is turned) is trusted less.
const WEIGHT_FLOOR = 0.35; // share of the average spread that is always added (stops tiny spreads from dominating)

function learnWeights(signs) {
  const dim = FULL_SLOT_DIM;
  const sum = new Float64Array(dim);
  let used = 0;
  const classMeans = [];
  for (const sign of signs) {
    // average pose of each recording, then the spread of those averages around the sign's own average
    const byRec = new Map();
    for (const it of sign.items) {
      for (const slot of ["R", "L"]) {
        const v = it.d[slot];
        if (!v) continue;
        let g = byRec.get(it.rec);
        if (!g) byRec.set(it.rec, (g = { n: 0, m: new Float64Array(dim) }));
        g.n++;
        for (let i = 0; i < dim; i++) g.m[i] += v[i];
      }
    }
    const recMeans = [...byRec.values()].map((g) => g.m.map((x) => x / g.n));
    if (!recMeans.length) continue;
    const mean = new Float64Array(dim);
    for (const m of recMeans) for (let i = 0; i < dim; i++) mean[i] += m[i] / recMeans.length;
    classMeans.push(mean);
    if (recMeans.length < 2) continue;
    for (const m of recMeans) for (let i = 0; i < dim; i++) sum[i] += (m[i] - mean[i]) ** 2 / (recMeans.length - 1);
    used++;
  }
  const w = new Float32Array(dim).fill(1);
  if (!used) return w;
  const within = Array.from(sum, (x) => x / used);
  const avg = within.reduce((a, b) => a + b, 0) / dim;
  const floor = WEIGHT_FLOOR * avg + 1e-5;
  // numbers that really tell the signs apart (they differ between signs) get a small extra boost
  let between = null;
  if (classMeans.length >= 2) {
    between = new Float64Array(dim);
    const grand = new Float64Array(dim);
    for (const m of classMeans) for (let i = 0; i < dim; i++) grand[i] += m[i] / classMeans.length;
    for (const m of classMeans) for (let i = 0; i < dim; i++) between[i] += (m[i] - grand[i]) ** 2 / classMeans.length;
  }
  const bAvg = between ? between.reduce((a, b) => a + b, 0) / dim : 0;
  let total = 0;
  for (let i = 0; i < dim; i++) {
    const boost = between ? 0.6 + 0.4 * Math.min(2.5, between[i] / (bAvg + 1e-9)) : 1;
    w[i] = boost / (within[i] + floor);
    total += w[i];
  }
  const norm = dim / total; // average weight = 1, so distances keep their old size
  for (let i = 0; i < dim; i++) w[i] *= norm;
  return w;
}

// ---------------------------------------------------------------------------
//  The model
// ---------------------------------------------------------------------------

export class SignModel {
  constructor() {
    this.signs = new Map(); // label -> { label, kind, type, items: [] }
    this.settings = {
      useBuiltIn: true, // use the built-in starter signs too
      guessWhenUnsure: true, // when nothing is a clear match, still give the closest sign (marked as a guess)
      sensitivity: 1, // 0.7 strict .. 1.4 relaxed
    };
    this.listeners = new Set();
    this.statsCache = new Map();
    this.version = 0;
  }

  // ---- change notifications (so the camera screen sees new training at once) ----
  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  _changed() {
    this.statsCache.clear();
    this.version++;
    this.listeners.forEach((fn) => {
      try {
        fn(this);
      } catch {}
    });
  }

  setSettings(patch) {
    this.settings = { ...this.settings, ...patch };
    this._changed();
  }

  // ---- adding training data ----
  /**
   * Saves one recording of a still sign.
   * @param {string} labelText the word or letter
   * @param {Array} frames frame data captured while the user held the sign
   * @returns {{ok:boolean, added:number, error?:string}}
   */
  addStaticRecording(labelText, frames) {
    const label = normalizeLabel(labelText);
    if (!label) return { ok: false, added: 0, error: "Please enter the sign name." };
    const good = frames.filter((f) => f.R || f.L);
    if (good.length < 6) return { ok: false, added: 0, error: "Not enough clear frames. Keep your hand in view and try again." };

    let sign = this.signs.get(label);
    if (sign && sign.kind !== "static") return { ok: false, added: 0, error: `"${label}" is already saved as a moving sign.` };
    if (!sign) {
      sign = { label, kind: "static", type: labelType(label), items: [] };
      this.signs.set(label, sign);
    }
    const rec = makeRecId();
    const picked = [];
    const n = Math.min(STATIC_PER_RECORDING, good.length);
    for (let i = 0; i < n; i++) picked.push(good[Math.floor((i * (good.length - 1)) / Math.max(1, n - 1))]);
    for (const fr of picked) sign.items.push({ rec, d: staticDescriptor(fr) });
    this._thin(sign);
    this._changed();
    return { ok: true, added: picked.length };
  }

  /**
   * Saves one recording of a moving sign.
   * @param {string} labelText
   * @param {Array} frames frame data from the start to the end of the movement
   */
  addMotionRecording(labelText, frames) {
    const label = normalizeLabel(labelText);
    if (!label) return { ok: false, added: 0, error: "Please enter the sign name." };
    const seq = buildMotionSequence(frames);
    if (!seq) return { ok: false, added: 0, error: "The movement was too short. Move your hand clearly and try again." };

    let sign = this.signs.get(label);
    if (sign && sign.kind !== "motion") return { ok: false, added: 0, error: `"${label}" is already saved as a still sign.` };
    if (!sign) {
      sign = { label, kind: "motion", type: "word", items: [] };
      this.signs.set(label, sign);
    }
    sign.items.push({ rec: makeRecId(), seq });
    if (sign.items.length > 30) sign.items.shift();
    this._changed();
    return { ok: true, added: 1 };
  }

  _thin(sign) {
    if (sign.items.length <= STATIC_MAX_SAMPLES) return;
    const recs = [...new Set(sign.items.map((i) => i.rec))];
    const keepPer = Math.floor(STATIC_MAX_SAMPLES / recs.length);
    const out = [];
    for (const r of recs) {
      const group = sign.items.filter((i) => i.rec === r);
      if (group.length <= keepPer) out.push(...group);
      else for (let i = 0; i < keepPer; i++) out.push(group[Math.floor((i * (group.length - 1)) / Math.max(1, keepPer - 1))]);
    }
    sign.items = out;
  }

  removeSign(labelText) {
    this.signs.delete(normalizeLabel(labelText));
    this._changed();
  }

  /** Removes the newest recording of a sign (useful when a recording went wrong). */
  removeLastRecording(labelText) {
    const sign = this.signs.get(normalizeLabel(labelText));
    if (!sign || !sign.items.length) return;
    const lastRec = sign.items[sign.items.length - 1].rec;
    sign.items = sign.items.filter((i) => i.rec !== lastRec);
    if (!sign.items.length) this.signs.delete(sign.label);
    this._changed();
  }

  clearAll() {
    this.signs.clear();
    this._changed();
  }

  // ---- information for the screen ----
  getSummary() {
    return [...this.signs.values()]
      .map((s) => {
        const recs = new Set(s.items.map((i) => i.rec)).size;
        const ready = s.kind === "static" ? s.items.length >= STATIC_MIN_SAMPLES : s.items.length >= MOTION_MIN_SEQS;
        return { label: s.label, kind: s.kind, type: s.type, count: s.items.length, recordings: recs, ready };
      })
      .sort((a, b) => a.label.localeCompare(b.label));
  }

  hasMotionSigns() {
    for (const s of this.signs.values()) if (s.kind === "motion" && s.items.length >= MOTION_MIN_SEQS) return true;
    return false;
  }

  // ---- learned weights for one group of still signs ("letter" or "word") ----
  _weights(type) {
    const key = "w:" + type;
    let w = this.statsCache.get(key);
    if (!w) {
      const group = [...this.signs.values()].filter((s) => s.kind === "static" && s.type === type && s.items.length >= STATIC_MIN_SAMPLES);
      w = learnWeights(group);
      this.statsCache.set(key, w);
    }
    return w;
  }

  // ---- per-sign accepted distance ("how far may a new pose be and still count?") ----
  _radius(sign) {
    const cached = this.statsCache.get(sign.label);
    if (cached) return cached;
    let r;
    if (sign.kind === "static") {
      const w = this._weights(sign.type);
      const items = sign.items;
      const recs = new Set(items.map((i) => i.rec));
      const stride = Math.max(1, Math.floor(items.length / 40));
      const vals = [];
      for (let idx = 0; idx < items.length; idx += stride) {
        const me = items[idx];
        let pool;
        let inflate = 1;
        if (recs.size >= 2) pool = items.filter((o) => o.rec !== me.rec);
        else {
          pool = items.filter((o, j) => Math.abs(j - idx) > 2); // skip near-identical neighbours
          inflate = 1.3;
        }
        if (!pool.length) continue;
        vals.push(meanOfSmallest(pool.map((o) => staticDistance(me.d, o.d, w)), 3) * inflate);
      }
      r = Math.max(0.02, percentile(vals, 0.9));
    } else {
      const items = sign.items;
      const vals = items.map((me, idx) => {
        let best = Infinity;
        items.forEach((o, j) => {
          if (j !== idx) best = Math.min(best, motionDistance(me.seq, o.seq));
        });
        return best;
      });
      r = Math.max(0.06, Math.max(...vals) * 1.15);
    }
    this.statsCache.set(sign.label, r);
    return r;
  }

  // ---- recognising ----
  /**
   * Classify one still pose.
   * @param {object} frame frame data (makeFrameData)
   * @param {"words"|"letters"} mode
   * @returns {{best:null|{label,confidence,separation,source,accepted}, top:Array}}
   */
  classifyStatic(frame, mode = "words") {
    const wantType = mode === "letters" ? "letter" : "word";
    const R = 1.4 * this.settings.sensitivity;
    const q = staticDescriptor(frame);

    // 1. trained signs
    const trained = [];
    const w = this._weights(wantType);
    for (const sign of this.signs.values()) {
      if (sign.kind !== "static" || sign.type !== wantType || sign.items.length < STATIC_MIN_SAMPLES) continue;
      const dc = meanOfSmallest(sign.items.map((it) => staticDistance(q, it.d, w)), 3);
      const r = this._radius(sign);
      trained.push({ label: sign.label, d: dc, u: dc / (R * r) });
    }
    trained.sort((a, b) => a.d - b.d);
    let bestTrained = null;
    if (trained.length) {
      const a = trained[0];
      const d2 = trained.length > 1 ? trained[1].d : Infinity;
      const sep = Number.isFinite(d2) ? clamp01(1 - a.d / d2) : 1;
      const closeness = clamp01(1 - 0.5 * a.u);
      bestTrained = {
        label: a.label,
        confidence: closeness * (0.5 + 0.5 * Math.min(1, sep / 0.3)),
        separation: sep,
        source: "trained",
        u: a.u,
        // close enough to the trained pose AND clearly closer than every other trained sign
        accepted: a.u <= 1 && sep >= MIN_SEPARATION,
      };
    }

    // 2. built-in starter signs (only when exactly one hand is visible)
    let bestBuiltIn = null;
    const hand = frame.R && !frame.L ? frame.R : frame.L && !frame.R ? frame.L : null;
    if (this.settings.useBuiltIn && hand) {
      const table = mode === "letters" ? BUILTIN_LETTERS : BUILTIN_WORDS;
      const scores = [];
      for (const [label, rules] of Object.entries(table)) {
        if (this.signs.has(label)) continue; // a trained sign replaces the built-in one
        scores.push({ label, s: ruleScore(hand.feat, rules) });
      }
      scores.sort((a, b) => b.s - a.s);
      if (scores.length) {
        const a = scores[0];
        const b = scores[1];
        const sep = b ? clamp01((a.s - b.s) / a.s) : 1;
        // a built-in guess must match well AND be clearly better than the next one (e.g. U and V are close)
        bestBuiltIn = { label: a.label, confidence: a.s * (0.6 + 0.4 * Math.min(1, sep / 0.25)), separation: sep, source: "built-in", score: a.s, accepted: a.s >= 0.62 && sep >= BUILTIN_MIN_SEPARATION };
      }
    }

    const top = [];
    if (bestTrained) top.push(bestTrained);
    if (bestBuiltIn) top.push(bestBuiltIn);
    top.sort((a, b) => Number(b.accepted) - Number(a.accepted) || b.confidence - a.confidence);
    // trained signs win when they are accepted
    if (bestTrained && bestTrained.accepted) return { best: bestTrained, top };
    if (bestBuiltIn && bestBuiltIn.accepted) return { best: bestBuiltIn, top };
    // Nothing is a CLEAR match. If "guess when unsure" is on, give the closest sign anyway,
    // marked as a guess (shown with "?" so the person can correct it). A floor keeps a hand
    // that looks like nothing at all from producing an answer.
    if (this.settings.guessWhenUnsure !== false && top.length) {
      const g = top.find((c) => (c.source === "trained" ? c.u <= 2.5 : c.score >= GUESS_MIN_RULE_SCORE));
      if (g) return { best: { ...g, accepted: true, guess: true }, top };
    }
    return { best: top[0] ? { ...top[0], accepted: false } : null, top };
  }

  /**
   * Classify a finished movement.
   * @param {object} seq from buildMotionSequence
   */
  classifyMotion(seq) {
    const R = 1.4 * this.settings.sensitivity;
    const list = [];
    for (const sign of this.signs.values()) {
      if (sign.kind !== "motion" || sign.items.length < MOTION_MIN_SEQS) continue;
      let d = Infinity;
      for (const it of sign.items) d = Math.min(d, motionDistance(seq, it.seq));
      const r = this._radius(sign);
      list.push({ label: sign.label, d, u: d / (R * r) });
    }
    list.sort((a, b) => a.d - b.d);
    if (!list.length) return { best: null, top: [] };
    const a = list[0];
    const d2 = list.length > 1 ? list[1].d : Infinity;
    const sep = Number.isFinite(d2) ? clamp01(1 - a.d / d2) : 1;
    const best = {
      label: a.label,
      confidence: clamp01(1 - 0.5 * a.u) * (0.5 + 0.5 * Math.min(1, sep / 0.3)),
      separation: sep,
      source: "trained",
      accepted: a.u <= 1,
    };
    return { best, top: list.slice(0, 3).map((x) => ({ label: x.label, confidence: clamp01(1 - 0.5 * x.u) })) };
  }

  // ---- quality check: "how well will my signs be recognised?" ----
  /**
   * Leave-one-recording-out test. Shows which signs are mixed up.
   * @returns {{overall:number|null, perSign:Array, warnings:string[]}}
   */
  evaluate() {
    const perSign = [];
    const warnings = [];
    const staticSigns = [...this.signs.values()].filter((s) => s.kind === "static" && s.items.length >= STATIC_MIN_SAMPLES);
    const motionSigns = [...this.signs.values()].filter((s) => s.kind === "motion" && s.items.length >= MOTION_MIN_SEQS);

    // --- still signs ---
    for (const type of ["letter", "word"]) {
      const group = staticSigns.filter((s) => s.type === type);
      const w = this._weights(type);
      for (const sign of group) {
        const recs = [...new Set(sign.items.map((i) => i.rec))];
        if (recs.length < 2) {
          perSign.push({ label: sign.label, kind: "static", accuracy: null, tested: 0, confusedWith: null, note: "Record it again (2+ recordings) to test it" });
          continue;
        }
        let ok = 0;
        let tested = 0;
        const confusion = {};
        const stride = Math.max(1, Math.floor(sign.items.length / 24));
        for (let idx = 0; idx < sign.items.length; idx += stride) {
          const me = sign.items[idx];
          let bestLabel = null;
          let bestD = Infinity;
          for (const other of group) {
            const pool = other.label === sign.label ? other.items.filter((o) => o.rec !== me.rec) : other.items;
            if (pool.length < 3) continue;
            const d = meanOfSmallest(pool.map((o) => staticDistance(me.d, o.d, w)), 3);
            if (d < bestD) {
              bestD = d;
              bestLabel = other.label;
            }
          }
          tested++;
          if (bestLabel === sign.label) ok++;
          else if (bestLabel) confusion[bestLabel] = (confusion[bestLabel] || 0) + 1;
        }
        const worst = Object.entries(confusion).sort((a, b) => b[1] - a[1])[0];
        const accuracy = tested ? ok / tested : null;
        perSign.push({ label: sign.label, kind: "static", accuracy, tested, confusedWith: worst ? worst[0] : null });
        if (accuracy !== null && accuracy < 0.9 && worst) {
          warnings.push(`"${sign.label}" is often mistaken for "${worst[0]}". Record both again with clearer, different hand shapes.`);
        }
      }
    }

    // --- moving signs ---
    for (const sign of motionSigns) {
      let ok = 0;
      const confusion = {};
      sign.items.forEach((me, idx) => {
        let bestLabel = null;
        let bestD = Infinity;
        for (const other of motionSigns) {
          for (let j = 0; j < other.items.length; j++) {
            if (other === sign && j === idx) continue;
            const d = motionDistance(me.seq, other.items[j].seq);
            if (d < bestD) {
              bestD = d;
              bestLabel = other.label;
            }
          }
        }
        if (bestLabel === sign.label) ok++;
        else if (bestLabel) confusion[bestLabel] = (confusion[bestLabel] || 0) + 1;
      });
      const worst = Object.entries(confusion).sort((a, b) => b[1] - a[1])[0];
      const accuracy = ok / sign.items.length;
      perSign.push({ label: sign.label, kind: "motion", accuracy, tested: sign.items.length, confusedWith: worst ? worst[0] : null });
      if (accuracy < 0.9 && worst) warnings.push(`The movement "${sign.label}" is often mistaken for "${worst[0]}". Record it again with a clearer movement.`);
    }

    const scored = perSign.filter((p) => p.accuracy !== null);
    const overall = scored.length ? scored.reduce((s, p) => s + p.accuracy * p.tested, 0) / scored.reduce((s, p) => s + p.tested, 0) : null;

    // --- signs that sit too close together (even if no test mistakes yet) ---
    for (const type of ["letter", "word"]) {
      const group = staticSigns.filter((s) => s.type === type);
      const w = this._weights(type);
      for (const a of group) {
        const ra = this._radius(a);
        for (const b of group) {
          if (a.label >= b.label) continue;
          const stride = Math.max(1, Math.floor(a.items.length / 12));
          const ds = [];
          for (let i = 0; i < a.items.length; i += stride) {
            ds.push(meanOfSmallest(b.items.map((o) => staticDistance(a.items[i].d, o.d, w)), 3));
          }
          const cross = percentile(ds, 0.2);
          if (cross < 1.3 * Math.max(ra, this._radius(b))) {
            warnings.push(`"${a.label}" and "${b.label}" look very similar to the camera. Make the two hand shapes more different.`);
          }
        }
      }
    }
    return { overall, perSign, warnings: [...new Set(warnings)] };
  }

  // ---- saving and loading ----
  toJSON() {
    return {
      v: FEATURE_VERSION,
      settings: this.settings,
      signs: [...this.signs.values()].map((s) => ({
        label: s.label,
        kind: s.kind,
        items:
          s.kind === "static"
            ? s.items.map((it) => ({ rec: it.rec, R: it.d.R ? packVec(it.d.R.subarray(0, STATIC_SLOT_DIM)) : null, L: it.d.L ? packVec(it.d.L.subarray(0, STATIC_SLOT_DIM)) : null, rel: it.d.rel }))
            : s.items.map((it) => ({ rec: it.rec, T: it.seq.T, has: it.seq.has, data: packVec(it.seq.data) })),
      })),
    };
  }

  /** @returns {{ok:boolean, error?:string}} */
  loadJSON(data) {
    try {
      if (!data || data.v !== FEATURE_VERSION) return { ok: false, error: "This training file was made by a different version and cannot be used." };
      const signs = new Map();
      for (const s of data.signs || []) {
        const label = normalizeLabel(s.label);
        if (!label) continue;
        const items =
          s.kind === "static"
            ? s.items.map((it) => ({ rec: it.rec, d: { R: it.R ? extendSlotVector(unpackVec(it.R)) : null, L: it.L ? extendSlotVector(unpackVec(it.L)) : null, rel: it.rel || null } }))
            : s.items.map((it) => ({ rec: it.rec, seq: { T: it.T, has: it.has, data: unpackVec(it.data) } }));
        signs.set(label, { label, kind: s.kind, type: s.kind === "static" ? labelType(label) : "word", items });
      }
      this.signs = signs;
      if (data.settings) this.settings = { ...this.settings, ...data.settings };
      this._changed();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: "The training file could not be read." };
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.toJSON()));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: "The browser storage is full. Delete some signs or export your training first." };
    }
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ok: true, empty: true };
      return this.loadJSON(JSON.parse(raw));
    } catch {
      return { ok: false, error: "Saved training could not be read." };
    }
  }
}

// One shared model for the whole app, so training done on the Sign Recognition page
// is used immediately on the Live page as well.
let sharedModel = null;
export function getSharedModel() {
  if (!sharedModel) {
    sharedModel = new SignModel();
    if (typeof window !== "undefined") sharedModel.load();
  }
  return sharedModel;
}

export { makeFrameData };
