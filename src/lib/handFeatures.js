/**
 * @fileoverview Hand feature extraction for SignBridge sign recognition.
 *
 * Turns the 21 MediaPipe hand points into numbers that describe the HAND SHAPE
 * in a way that does not change when:
 *   - the hand is closer to / further from the camera   (size is divided out)
 *   - the hand moves around the picture                  (position is removed)
 *   - the person is left- or right-handed                (left hand is mirrored)
 *   - the person has a bigger or smaller hand            (palm size is divided out)
 *
 * It keeps the things that really matter for a sign:
 *   - how bent each finger is                (joint angles)
 *   - which fingertips touch / are apart     (tip distances)
 *   - which way the palm faces               (orientation)
 *
 * Everything here is plain JavaScript (no React, no browser APIs), so it can be
 * tested with Node.
 *
 * @module handFeatures
 */

/** Change this number whenever the features change. Old saved training is then ignored. */
export const FEATURE_VERSION = 1;

export const SHAPE_DIM = 42;
export const ORIENT_DIM = 6;
export const COORD_DIM = 63;
export const STATIC_SLOT_DIM = SHAPE_DIM + ORIENT_DIM + COORD_DIM; // 111 (this is what is saved)
export const LOC_DIM = 63; // hand-local coordinates: do not change when the hand is turned
export const FULL_SLOT_DIM = STATIC_SLOT_DIM + LOC_DIM; // 174 (used in memory for matching)
export const MOTION_SLOT_DIM = SHAPE_DIM + ORIENT_DIM + 4; // + 2 relative + 2 absolute position

// How much each group counts when two hand poses are compared
const W_SHAPE = 1.0;
const W_ORIENT = 0.9;
const W_COORD = 0.45;
const W_LOC = 0.6;

// ---------------------------------------------------------------------------
//  Tiny 3D helpers
// ---------------------------------------------------------------------------
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const clamp01 = (v) => clamp(v, 0, 1);

function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: (a.z || 0) - (b.z || 0) };
}
function norm(v) {
  return Math.hypot(v.x, v.y, v.z || 0);
}
function dot(a, b) {
  return a.x * b.x + a.y * b.y + (a.z || 0) * (b.z || 0);
}
function cross(a, b) {
  return {
    x: a.y * (b.z || 0) - (a.z || 0) * b.y,
    y: (a.z || 0) * b.x - a.x * (b.z || 0),
    z: a.x * b.y - a.y * b.x,
  };
}
function unit(v) {
  const n = norm(v) || 1;
  return { x: v.x / n, y: v.y / n, z: (v.z || 0) / n };
}
function dist(a, b) {
  return norm(sub(a, b));
}
/** Angle at point b (between a-b and c-b) as a fraction of PI: 1 = straight line, 0 = folded flat. */
function angleAt(a, b, c) {
  const u = sub(a, b);
  const v = sub(c, b);
  const nu = norm(u);
  const nv = norm(v);
  if (!nu || !nv) return 1;
  return Math.acos(clamp(dot(u, v) / (nu * nv), -1, 1)) / Math.PI;
}

/**
 * Re-draws the 21 points in the hand's OWN frame (side / finger direction / palm normal).
 * Turning the whole hand does not change these numbers, only the finger and thumb
 * positions do. This is what separates look-alike letters (A S T N M E).
 * @param {Array<{x,y,z}>} q points relative to the wrist, divided by palm size
 */
function localCoords(q) {
  const ax = unit(sub(q[9], q[0]));
  let nm = cross(sub(q[5], q[0]), sub(q[17], q[0]));
  const k = dot(nm, ax);
  nm = unit({ x: nm.x - k * ax.x, y: nm.y - k * ax.y, z: nm.z - k * ax.z });
  const side = unit(cross(nm, ax));
  const out = new Float32Array(LOC_DIM);
  for (let i = 0; i < 21; i++) {
    out[i * 3] = dot(q[i], side) * W_LOC;
    out[i * 3 + 1] = dot(q[i], ax) * W_LOC;
    out[i * 3 + 2] = dot(q[i], nm) * W_LOC;
  }
  return out;
}

/**
 * Old saved signs only stored 111 numbers. The hand-local numbers can be worked out
 * from them again, so old training keeps working.
 * @param {Float32Array} v 111 (or already 174) numbers
 */
export function extendSlotVector(v) {
  if (v.length >= FULL_SLOT_DIM) return v;
  const q = [];
  const o = SHAPE_DIM + ORIENT_DIM;
  for (let i = 0; i < 21; i++) q.push({ x: v[o + i * 3] / W_COORD, y: v[o + i * 3 + 1] / W_COORD, z: v[o + i * 3 + 2] / W_COORD });
  const out = new Float32Array(FULL_SLOT_DIM);
  out.set(v.subarray(0, STATIC_SLOT_DIM), 0);
  out.set(localCoords(q), STATIC_SLOT_DIM);
  return out;
}

const TIPS = [4, 8, 12, 16, 20];
const FINGER_JOINTS = [
  [1, 2, 3, 4], // thumb
  [5, 6, 7, 8], // index
  [9, 10, 11, 12], // middle
  [13, 14, 15, 16], // ring
  [17, 18, 19, 20], // pinky
];

/** Size of the palm: average distance from the wrist to the four finger knuckles. */
export function palmScale(pts) {
  return (norm(sub(pts[5], pts[0])) + norm(sub(pts[9], pts[0])) + norm(sub(pts[13], pts[0])) + norm(sub(pts[17], pts[0]))) / 4;
}

/** Centre of the palm in the picture (average of wrist and the 4 knuckles). */
export function handCenter(img) {
  const ids = [0, 5, 9, 13, 17];
  let x = 0;
  let y = 0;
  for (const i of ids) {
    x += img[i].x;
    y += img[i].y;
  }
  return { x: x / ids.length, y: y / ids.length };
}

/** Palm size measured in the picture (2D only, depth is too noisy for this). */
export function imageScale(img) {
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  return (d(img[5], img[0]) + d(img[9], img[0]) + d(img[13], img[0]) + d(img[17], img[0])) / 4;
}

// ---------------------------------------------------------------------------
//  Per-hand features
// ---------------------------------------------------------------------------

/**
 * @param {{label:string, world:Array<{x,y,z}>}} hand
 *   world = MediaPipe "world landmarks" (metric 3D, not stretched by the camera shape)
 * @returns {object} shape / orient / coords vectors + a few easy-to-read numbers
 */
export function computeHandFeatures(hand) {
  const flip = hand.label === "Left" ? -1 : 1; // mirror left hands so one model fits both
  const w = hand.world.map((p) => ({ x: p.x * flip, y: p.y, z: p.z || 0 }));
  const scale = palmScale(w) || 0.08;
  const wrist = w[0];
  const q = w.map((p) => ({
    x: (p.x - wrist.x) / scale,
    y: (p.y - wrist.y) / scale,
    z: (p.z - wrist.z) / scale,
  }));

  // 15 joint angles (3 per finger)
  const angles = [];
  for (const [a, b, c, d] of FINGER_JOINTS) {
    angles.push(angleAt(q[0], q[a], q[b]), angleAt(q[a], q[b], q[c]), angleAt(q[b], q[c], q[d]));
  }

  // finger "openness": 0 = fully curled, 1 = fully straight (index, middle, ring, pinky)
  const ext = [];
  for (let i = 1; i < 5; i++) {
    const aMcp = angles[i * 3];
    const aPip = angles[i * 3 + 1];
    ext.push(0.7 * clamp01((aPip - 0.4) / 0.55) + 0.3 * clamp01((aMcp - 0.5) / 0.45));
  }
  // thumb sticking out SIDEWAYS past the index knuckle (a thumb tucked across the palm is NOT "out")
  const toIndexSide = unit(sub(q[5], q[17]));
  const thumbOut = clamp01((dot(sub(q[4], q[5]), toIndexSide) - 0.05) / 0.55);
  const thumbExt = clamp01((angles[2] - 0.62) / 0.33); // thumb straight

  const shape = new Float32Array(SHAPE_DIM);
  let k = 0;
  for (const a of angles) shape[k++] = a;
  for (const t of TIPS) shape[k++] = dist(q[t], q[0]) / 2.2;
  for (let i = 0; i < 5; i++) {
    for (let j = i + 1; j < 5; j++) shape[k++] = dist(q[TIPS[i]], q[TIPS[j]]) / 2;
  }
  const dir = (i) => unit(sub(q[FINGER_JOINTS[i][3]], q[FINGER_JOINTS[i][0]]));
  const spreadAngle = (i, j) => Math.acos(clamp(dot(dir(i), dir(j)), -1, 1));
  shape[k++] = spreadAngle(0, 1) / (Math.PI / 3);
  shape[k++] = spreadAngle(1, 2) / (Math.PI / 3);
  shape[k++] = spreadAngle(2, 3) / (Math.PI / 3);
  shape[k++] = spreadAngle(3, 4) / (Math.PI / 3);
  for (const m of [5, 9, 13, 17, 6, 10, 14, 18]) shape[k++] = dist(q[4], q[m]) / 2;
  for (let i = 0; i < SHAPE_DIM; i++) shape[i] *= W_SHAPE;

  // orientation: which way the fingers point and which way the palm faces
  const axis = unit(sub(q[9], q[0]));
  const normal = unit(cross(sub(q[5], q[0]), sub(q[17], q[0])));
  const orient = new Float32Array([axis.x, axis.y, axis.z, normal.x, normal.y, normal.z].map((v) => v * W_ORIENT));

  const coords = new Float32Array(COORD_DIM);
  for (let i = 0; i < 21; i++) {
    coords[i * 3] = q[i].x * W_COORD;
    coords[i * 3 + 1] = q[i].y * W_COORD;
    coords[i * 3 + 2] = q[i].z * W_COORD;
  }

  const loc = localCoords(q);

  // easy-to-read numbers used by the built-in starter signs
  const thumbDir = unit(sub(q[4], q[2]));
  const imIndexDir = dir(1);
  const imMiddleDir = dir(2);
  return {
    shape,
    orient,
    coords,
    loc,
    ext,
    thumbOut,
    thumbExt,
    pinch: clamp01(1 - (dist(q[4], q[8]) - 0.15) / 0.75), // thumb tip touches index tip
    thumbMiddle: clamp01(1 - (dist(q[4], q[12]) - 0.15) / 0.75), // thumb tip touches middle tip
    spreadIM: clamp01((Math.acos(clamp(dot(imIndexDir, imMiddleDir), -1, 1)) - 0.06) / 0.25),
    thumbUp: clamp01((-thumbDir.y - 0.35) / 0.55),
    axisUp: -axis.y, // 1 = fingers point up the screen
    // --- extra numbers used ONLY by the built-in letter rules (not by training / matching) ---
    // index and middle fingertips crossed over each other (letter R)
    crossIM: clamp01((-(q[8].x - q[12].x) * Math.sign(q[5].x - q[9].x) + 0.05) / 0.25),
    // where the thumb tip sits: near the index / middle / ring / pinky knuckle (letters S, T, N, M, A, E)
    tIdx: clamp01(1 - (dist(q[4], q[5]) - 0.15) / 0.75),
    tMid: clamp01(1 - (dist(q[4], q[9]) - 0.15) / 0.75),
    tRing: clamp01(1 - (dist(q[4], q[13]) - 0.15) / 0.75),
    tPinky: clamp01(1 - (dist(q[4], q[17]) - 0.15) / 0.75),
  };
}

// ---------------------------------------------------------------------------
//  Hand quality gate: do not guess from bad pictures
// ---------------------------------------------------------------------------

/**
 * @param {{score:number, image:Array<{x,y}>}} hand image coordinates already multiplied by aspect
 * @param {number} aspect video width / height
 * @returns {{ok:boolean, reason:string}}
 */
export function handQuality(hand, aspect = 1.333, opts = {}) {
  const minScore = opts.minScore ?? 0.55;
  const minScale = opts.minScale ?? 0.05;
  const maxScale = opts.maxScale ?? 0.6;
  if (!hand || !hand.image || hand.image.length < 21) return { ok: false, reason: "no-hand" };
  if ((hand.score ?? 1) < minScore) return { ok: false, reason: "low-score" };
  const s = imageScale(hand.image);
  if (s < minScale) return { ok: false, reason: "too-small" };
  if (s > maxScale) return { ok: false, reason: "too-big" };
  const m = 0.02;
  for (const p of hand.image) {
    if (p.x < -m || p.x > aspect + m || p.y < -m || p.y > 1 + m) return { ok: false, reason: "partly-outside" };
  }
  return { ok: true, reason: "" };
}

// ---------------------------------------------------------------------------
//  Landmark smoothing: removes the small shaking of the points
// ---------------------------------------------------------------------------

export class LandmarkSmoother {
  constructor() {
    this.state = {};
  }

  reset(slot) {
    if (slot) delete this.state[slot];
    else this.state = {};
  }

  /** Returns a smoothed copy of the hand. Fast movement is followed quickly, a still hand is made calm. */
  smooth(slot, hand, t) {
    const prev = this.state[slot];
    const center = handCenter(hand.image);
    const scale = imageScale(hand.image) || 0.1;
    if (!prev || t - prev.t > 400) {
      this.state[slot] = { t, image: hand.image.map((p) => ({ ...p })), world: hand.world.map((p) => ({ ...p })), center, scale };
      return { ...hand, image: this.state[slot].image.map((p) => ({ ...p })), world: this.state[slot].world.map((p) => ({ ...p })) };
    }
    const dt = Math.max(0.001, (t - prev.t) / 1000);
    const speed = Math.hypot(center.x - prev.center.x, center.y - prev.center.y) / scale / dt; // palms per second
    const aImg = clamp(0.4 + 0.1 * speed, 0.4, 0.95);
    const aWorld = clamp(0.45 + 0.05 * speed, 0.45, 0.9);
    const mix = (old, cur, a) => ({
      x: old.x + (cur.x - old.x) * a,
      y: old.y + (cur.y - old.y) * a,
      z: (old.z || 0) + ((cur.z || 0) - (old.z || 0)) * a,
    });
    const image = hand.image.map((p, i) => mix(prev.image[i], p, aImg));
    const world = hand.world.map((p, i) => mix(prev.world[i], p, aWorld));
    this.state[slot] = { t, image, world, center: handCenter(image), scale: imageScale(image) || scale };
    return { ...hand, image: image.map((p) => ({ ...p })), world: world.map((p) => ({ ...p })) };
  }
}

// ---------------------------------------------------------------------------
//  Frame data: everything we remember about one camera frame
// ---------------------------------------------------------------------------

/**
 * @param {{R:object|null, L:object|null}} hands smoothed hands by slot
 * @param {number} t time in ms
 */
export function makeFrameData(hands, t) {
  const slotData = (h) =>
    h
      ? {
          feat: computeHandFeatures(h),
          center: handCenter(h.image),
          scale: imageScale(h.image),
        }
      : null;
  return { t, R: slotData(hands.R), L: slotData(hands.L) };
}

/** Number vector for one hand used in still-sign matching. */
function staticSlotVector(feat) {
  const v = new Float32Array(FULL_SLOT_DIM);
  v.set(feat.shape, 0);
  v.set(feat.orient, SHAPE_DIM);
  v.set(feat.coords, SHAPE_DIM + ORIENT_DIM);
  v.set(feat.loc, STATIC_SLOT_DIM);
  return v;
}

/**
 * Descriptor of a still pose (one or two hands).
 * @returns {{R:Float32Array|null, L:Float32Array|null, rel:number[]|null}}
 */
export function staticDescriptor(frame) {
  const R = frame.R ? staticSlotVector(frame.R.feat) : null;
  const L = frame.L ? staticSlotVector(frame.L.feat) : null;
  let rel = null;
  if (frame.R && frame.L) {
    const s = (frame.R.scale + frame.L.scale) / 2 || 0.1;
    rel = [clamp((frame.L.center.x - frame.R.center.x) / s, -8, 8), clamp((frame.L.center.y - frame.R.center.y) / s, -8, 8)];
  }
  return { R, L, rel };
}

const MISSING_SLOT_PENALTY = 0.6; // the sign needs a hand that is not there
const EXTRA_SLOT_PENALTY = 0.06; // an extra hand that the sign does not use
const REL_WEIGHT = 0.08;

function rms(a, b, w) {
  let s = 0;
  if (w) {
    for (let i = 0; i < a.length; i++) {
      const d = a[i] - b[i];
      s += w[i] * d * d;
    }
  } else {
    for (let i = 0; i < a.length; i++) {
      const d = a[i] - b[i];
      s += d * d;
    }
  }
  return Math.sqrt(s / a.length);
}

/**
 * Distance between a live pose (q) and a saved pose (t). Small = similar.
 * Only the hands that the saved sign uses are compared.
 * @param {Float32Array} [w] how much each number counts (learned from the user's own training).
 *   Numbers that change a lot between recordings of the same sign count less.
 */
export function staticDistance(q, t, w) {
  let sum = 0;
  let n = 0;
  for (const slot of ["R", "L"]) {
    if (t[slot]) {
      const d = q[slot] ? rms(q[slot], t[slot], w) : MISSING_SLOT_PENALTY;
      sum += d * d;
      n++;
    } else if (q[slot]) {
      sum += EXTRA_SLOT_PENALTY * EXTRA_SLOT_PENALTY;
      n++;
    }
  }
  if (!n) return Infinity;
  let d = Math.sqrt(sum / n);
  if (q.rel && t.rel) {
    const dr = Math.hypot(q.rel[0] - t.rel[0], q.rel[1] - t.rel[1]);
    d = Math.sqrt(d * d + (REL_WEIGHT * dr) ** 2);
  }
  return d;
}

// ---------------------------------------------------------------------------
//  Moving signs: a short video clip of the hand turned into a fixed-size table
// ---------------------------------------------------------------------------

export const MOTION_STEPS = 14;
const MOTION_VEC = MOTION_SLOT_DIM; // per hand per step

/**
 * Builds the fixed-size description of a moving sign.
 * @param {Array} frames list of frame data (see makeFrameData)
 * @returns {{T:number, has:[boolean,boolean], data:Float32Array}|null}
 */
export function buildMotionSequence(frames, T = MOTION_STEPS) {
  if (!frames || frames.length < 6) return null;
  const n = frames.length;
  const slots = ["R", "L"];
  const has = slots.map((s) => frames.filter((f) => f[s]).length / n >= 0.5);
  if (!has[0] && !has[1]) return null;

  const info = slots.map((s, si) => {
    if (!has[si]) return null;
    const present = frames.filter((f) => f[s]);
    const scaleMean = present.reduce((a, f) => a + f[s].scale, 0) / present.length || 0.1;
    return { scaleMean, c0: present[0][s].center };
  });

  const nearestPresent = (idx, s) => {
    for (let d = 0; d < n; d++) {
      if (idx - d >= 0 && frames[idx - d][s]) return idx - d;
      if (idx + d < n && frames[idx + d][s]) return idx + d;
    }
    return idx;
  };

  const data = new Float32Array(T * 2 * MOTION_VEC);
  for (let i = 0; i < T; i++) {
    const pos = (i * (n - 1)) / (T - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(n - 1, lo + 1);
    const fr = pos - lo;
    for (let si = 0; si < 2; si++) {
      if (!has[si]) continue;
      const s = slots[si];
      const a = frames[nearestPresent(lo, s)][s];
      const b = frames[nearestPresent(hi, s)][s];
      const base = (i * 2 + si) * MOTION_VEC;
      for (let j = 0; j < SHAPE_DIM; j++) data[base + j] = a.feat.shape[j] + (b.feat.shape[j] - a.feat.shape[j]) * fr;
      for (let j = 0; j < ORIENT_DIM; j++) data[base + SHAPE_DIM + j] = a.feat.orient[j] + (b.feat.orient[j] - a.feat.orient[j]) * fr;
      const cx = a.center.x + (b.center.x - a.center.x) * fr;
      const cy = a.center.y + (b.center.y - a.center.y) * fr;
      const o = base + SHAPE_DIM + ORIENT_DIM;
      data[o] = clamp((cx - info[si].c0.x) / info[si].scaleMean, -8, 8) * 1.3; // movement, relative to the start
      data[o + 1] = clamp((cy - info[si].c0.y) / info[si].scaleMean, -8, 8) * 1.3;
      data[o + 2] = cx * 0.3; // where in the picture (weak)
      data[o + 3] = cy * 0.3;
    }
  }
  return { T, has, data };
}

/**
 * Distance between two moving signs using Dynamic Time Warping:
 * the same movement done a bit faster or slower still counts as the same.
 */
export function motionDistance(q, t) {
  const T = q.T;
  const band = 4;
  const common = [0, 1].filter((si) => q.has[si] && t.has[si]);
  let penalty = 0;
  for (let si = 0; si < 2; si++) {
    if (t.has[si] && !q.has[si]) penalty += MISSING_SLOT_PENALTY;
    else if (q.has[si] && !t.has[si]) penalty += EXTRA_SLOT_PENALTY;
  }
  if (!common.length) return Infinity;

  const step = (i, j) => {
    let s = 0;
    for (const si of common) {
      const qa = (i * 2 + si) * MOTION_VEC;
      const tb = (j * 2 + si) * MOTION_VEC;
      let e = 0;
      for (let k = 0; k < MOTION_VEC; k++) {
        const d = q.data[qa + k] - t.data[tb + k];
        e += d * d;
      }
      s += e / MOTION_VEC;
    }
    return Math.sqrt(s / common.length);
  };

  const INF = 1e9;
  let prev = new Float64Array(T).fill(INF);
  let cur = new Float64Array(T).fill(INF);
  for (let i = 0; i < T; i++) {
    cur.fill(INF);
    for (let j = Math.max(0, i - band); j <= Math.min(T - 1, i + band); j++) {
      const c = step(i, j);
      if (i === 0 && j === 0) cur[j] = c;
      else {
        let best = INF;
        if (i > 0 && prev[j] < best) best = prev[j];
        if (j > 0 && cur[j - 1] < best) best = cur[j - 1];
        if (i > 0 && j > 0 && prev[j - 1] < best) best = prev[j - 1];
        cur[j] = best + c;
      }
    }
    [prev, cur] = [cur, prev];
  }
  return prev[T - 1] / (2 * T) + penalty;
}

/** Speed of a hand in "palm sizes per second", measured between two remembered positions. */
export function handSpeed(a, b) {
  if (!a || !b) return 0;
  const dt = Math.max(0.001, (b.t - a.t) / 1000);
  return Math.hypot(b.center.x - a.center.x, b.center.y - a.center.y) / (b.scale || 0.1) / dt;
}

/** How much the finger shape changed between two frames (0 = same). */
export function shapeChange(fa, fb) {
  if (!fa || !fb) return 0;
  let worst = 0;
  for (const s of ["R", "L"]) {
    if (fa[s] && fb[s]) worst = Math.max(worst, rms(fa[s].feat.shape, fb[s].feat.shape));
  }
  return worst;
}

// ---------------------------------------------------------------------------
//  Saving vectors compactly (so LocalStorage does not fill up)
// ---------------------------------------------------------------------------

export function packVec(vec) {
  const i16 = new Int16Array(vec.length);
  for (let i = 0; i < vec.length; i++) i16[i] = clamp(Math.round(vec[i] * 2000), -32000, 32000);
  const bytes = new Uint8Array(i16.buffer);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export function unpackVec(str) {
  const bin = atob(str);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const i16 = new Int16Array(bytes.buffer);
  const out = new Float32Array(i16.length);
  for (let i = 0; i < i16.length; i++) out[i] = i16[i] / 2000;
  return out;
}
