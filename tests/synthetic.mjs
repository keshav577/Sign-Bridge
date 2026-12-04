/**
 * Synthetic hands for testing the recognition LOGIC without a camera.
 *
 * These are artificial 21-point hands (finger curl, size, position, noise). They prove that the
 * pipeline (training -> gating -> voting -> segmentation -> sentence) behaves as designed.
 * They say NOTHING about accuracy on real people: that must be measured with the in-app
 * Test mode using real recordings.
 */
import { makeFrameData } from "../src/lib/handFeatures.js";
import { SignRecognizer } from "../src/lib/signRecognizer.js";

export const ASPECT = 16 / 9;

export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const FINGER = [
  { base: [0.03, -0.085], spread: 0.12 },
  { base: [0.008, -0.09], spread: 0.0 },
  { base: [-0.012, -0.085], spread: -0.1 },
  { base: [-0.03, -0.075], spread: -0.22 },
];
const SEG = [0.045, 0.027, 0.02];

/** curl = [thumb, index, middle, ring, pinky], each 0 (straight) .. 1 (fully curled) */
export function makeHand({ curl = [0, 0, 0, 0, 0], cx = 1.0, cy = 0.55, k = 1.4, label = "Right", yaw = 0, noise = 0.0015, rnd = Math.random } = {}) {
  const pts = new Array(21);
  pts[0] = [0, 0, 0];
  for (let f = 0; f < 4; f++) {
    const { base, spread } = FINGER[f];
    const c = curl[f + 1];
    const a = [c * 1.3, c * 1.3 + c * 1.6, c * 1.3 + c * 1.6 + c * 1.0];
    let p = [base[0], base[1], 0];
    pts[5 + f * 4] = p;
    for (let j = 0; j < 3; j++) {
      const al = a[j];
      const d = [Math.sin(spread) * Math.cos(al), -Math.cos(spread) * Math.cos(al), Math.sin(al)];
      p = [p[0] + d[0] * SEG[j], p[1] + d[1] * SEG[j], p[2] + d[2] * SEG[j]];
      pts[6 + f * 4 + j] = p;
    }
  }
  const tc = curl[0];
  let p = [0.025, -0.02, 0];
  pts[1] = p;
  const ang = 0.95 - tc * 2.9; // a curled thumb lies across the palm
  const tSeg = [0.035, 0.03, 0.025];
  for (let j = 0; j < 3; j++) {
    const d = [Math.cos(ang), -Math.sin(ang) * 0.9, tc * 0.6];
    p = [p[0] + d[0] * tSeg[j], p[1] + d[1] * tSeg[j], p[2] + d[2] * tSeg[j]];
    pts[2 + j] = p;
  }
  const cs = Math.cos(yaw);
  const sn = Math.sin(yaw);
  const flip = label === "Left" ? -1 : 1; // a physical left hand is the mirror image
  const world = pts.map((q) => {
    const x = q[0] * flip;
    return { x: x * cs - q[1] * sn + (rnd() - 0.5) * 2 * noise, y: x * sn + q[1] * cs + (rnd() - 0.5) * 2 * noise, z: q[2] + (rnd() - 0.5) * 2 * noise };
  });
  const image = world.map((q) => ({ x: cx + q.x * k, y: cy + q.y * k, z: q.z * k }));
  return { label, score: 0.95, image, world };
}

export const SHAPES = {
  FLAT: [0, 0, 0, 0, 0],
  FIST: [1, 1, 1, 1, 1],
  V: [1, 0, 0, 1, 1],
  L: [0, 0, 1, 1, 1],
  Y: [0, 1, 1, 1, 0],
};

export const BODY = { ox: 1.0, oy: 0.72, unit: 0.5, noseY: 0.35 };

const slotOf = (hand) => (hand.label === "Left" ? "L" : "R");

/** Frames for training: n frames, jittered a little. */
export function trainingFrames(shape, { k = 1.4, cx = 1.0, cy = 0.55, label = "Right", n = 30, seed = 1, jitter = 0.04, body = BODY, brightness = 120 } = {}) {
  const rnd = rng(seed);
  const frames = [];
  for (let i = 0; i < n; i++) {
    const curl = SHAPES[shape].map((c) => Math.min(1, Math.max(0, c + (rnd() - 0.5) * jitter * 2)));
    const h = makeHand({ curl, k, cx: cx + (rnd() - 0.5) * 0.02, cy: cy + (rnd() - 0.5) * 0.02, label, yaw: (rnd() - 0.5) * 0.1, rnd });
    frames.push(makeFrameData({ [slotOf(h)]: h }, i * 33, body));
  }
  return frames;
}

/** Frames for a moving training recording. path(t01) -> {dx, dy} in picture units. */
export function motionFrames(shape, path, { k = 1.4, cx = 1.0, cy = 0.55, label = "Right", durMs = 1200, seed = 1, body = BODY } = {}) {
  const rnd = rng(seed);
  const n = Math.round(durMs / 33);
  const frames = [];
  for (let i = 0; i < n; i++) {
    const t01 = i / (n - 1);
    const { dx, dy } = path(t01);
    const h = makeHand({ curl: SHAPES[shape], k, cx: cx + dx, cy: cy + dy, label, rnd });
    const b = { ...body, ox: body.ox, oy: body.oy };
    frames.push(makeFrameData({ [slotOf(h)]: h }, i * 33, b));
    frames[i].moving = true;
  }
  return frames;
}

/** Drives a recognizer with a hand over time. handAt(tMs) -> hand | null | [hands]. Returns all events. */
export function drive(rec, handAt, t0, durMs, { fps = 30, body = BODY } = {}) {
  const events = [];
  let out = null;
  const step = 1000 / fps;
  for (let t = t0; t < t0 + durMs; t += step) {
    const h = handAt(t - t0);
    const hands = !h ? [] : Array.isArray(h) ? h : [h];
    out = rec.processFrame({ hands, now: t, aspect: ASPECT, bodyFrame: h ? body : null });
    for (const e of out.events) events.push({ ...e, at: Math.round(t) });
  }
  return { events, out, tEnd: t0 + durMs };
}

export { SignRecognizer };
