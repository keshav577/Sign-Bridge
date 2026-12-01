/**
 * @fileoverview Turns a sign (from islDictionary.js / signLanguageAI.js)
 * into poses for the character.
 *
 * A "pose" says where each of the character's two hands is, how it is turned,
 * and how every finger is bent. The character's arms are then solved from
 * those hand positions (see characterRig.js), so only the character's own
 * arms and hands move. There is no separate floating hand.
 *
 * Input sign shape (already produced by processTextToISL):
 *   { word, type: "word" | "fingerspell", signingInstructions,
 *     animationKeyframes: [{ time, handShape, rightHand:{x,y,z}, leftHand?, movement }] }
 */

import { CX, MAP, REST_POS } from "./characterLayout";
import { resolveHandShape, RELAXED_SHAPE } from "./handShapes";

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const smooth = (t) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------------------
//  Hand pose
// ---------------------------------------------------------------------------

/**
 * Builds one complete hand pose.
 * x, y   = centre of the palm on screen
 * rot    = hand rotation in degrees (0 = fingers up, positive = clockwise)
 * facing = 1 palm towards viewer, 0 edge-on, -1 back of the hand towards viewer
 */
function buildHand(shape, x, y, rot, facing, scale = 1, fore = 1) {
  const fingers = [];
  shape.fingers.forEach((f) => fingers.push(f[0], f[1], f[2]));
  const touching = shape.thumb.touch >= 0;
  return {
    x,
    y,
    rot,
    facing,
    scale,
    fore,
    f: fingers,
    spread: shape.spread,
    th: [shape.thumb.a0, shape.thumb.a1],
    thFront: shape.thumb.front ? 1 : 0,
    tw: touching ? 1 : 0, //            how strongly the thumb reaches for a fingertip
    tf: touching ? shape.thumb.touch : 0, // which fingertip (0 = index ... 3 = pinky)
    flutter: 0,
  };
}

function restHand(side) {
  const s = side === "R" ? 1 : -1;
  const p = REST_POS[side];
  return buildHand(RELAXED_SHAPE, p.x, p.y, s * 50, 0.35 * s, 1, 1);
}

export const REST_POSE = { R: restHand("R"), L: restHand("L") };

function lerpHand(a, b, t) {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    rot: lerp(a.rot, b.rot, t),
    facing: lerp(a.facing, b.facing, t),
    scale: lerp(a.scale, b.scale, t),
    fore: lerp(a.fore, b.fore, t),
    f: a.f.map((v, i) => lerp(v, b.f[i], t)),
    spread: lerp(a.spread, b.spread, t),
    th: [lerp(a.th[0], b.th[0], t), lerp(a.th[1], b.th[1], t)],
    thFront: lerp(a.thFront, b.thFront, t),
    tw: lerp(a.tw, b.tw, t),
    tf: b.tw > 0.5 ? b.tf : a.tf,
    flutter: lerp(a.flutter, b.flutter, t),
  };
}

export function lerpPose(a, b, t) {
  return { R: lerpHand(a.R, b.R, t), L: lerpHand(a.L, b.L, t) };
}

export const clonePose = (p) => lerpPose(p, p, 0);

// ---------------------------------------------------------------------------
//  Dictionary position -> screen position
// ---------------------------------------------------------------------------

function toScreen(p, side, txt, isLetter) {
  let x = p?.x ?? 0;
  let y = p?.y ?? 0;
  const z = p?.z ?? 0;
  if (isLetter) {
    // fingerspelling is shown in front of the shoulder, palm towards the viewer
    x = 0.14;
    y = -0.08;
  }
  let sx = CX - x * MAP.kx;
  const sy = MAP.chestY + y * MAP.ky + z * MAP.zDrop;
  let yy = sy;
  // Keep the hand beside the face (not on top of it) for signs near the head.
  if (yy < 335 && !txt.includes("cover face")) {
    const amount = clamp((335 - yy) / 110, 0, 1) * 112;
    sx += side === "R" ? -amount : amount;
  }
  return { x: sx, y: yy, scale: 1 + z * MAP.zScale };
}

// ---------------------------------------------------------------------------
//  Orientation (how the hand is turned) from the sign description
// ---------------------------------------------------------------------------

function orient(shapeName, shape, side, txt, isLetter) {
  const s = side === "R" ? 1 : -1; // s * rot turns the fingers towards the body
  const name = String(shapeName || "").toLowerCase();
  const has = (...words) => words.some((w) => txt.includes(w));
  const isPointer = ["point", "point-thumb", "hook"].includes(name);
  const isFistLike = ["fist", "a-hand", "y-hand"].includes(name);

  let rot = s * 4;
  let facing = isFistLike ? 0.55 : 0.85;
  let fore = 1;

  if (has("palms up", "palm up")) {
    rot = s * 54;
    facing = 0.3;
  }
  if (has("on chest", "touch chest", "palm in", "hand on chest", "circular on chest", "thumb on chest", "palm on chest")) {
    rot = s * 64;
    facing = -0.85;
  }
  if (has("palm forward", "palm out", "facing out", "wave")) {
    rot = s * 6;
    facing = 1;
  }
  if (has("forehead", "temple")) {
    rot = s * 14;
    facing = -0.7;
  }
  if (has("chin", "mouth")) {
    rot = s * 16;
    facing = -0.5;
  }
  if (has("cover face")) {
    rot = 0;
    facing = -0.9;
  }
  if (has("forearm")) {
    rot = s * 70;
    facing = 0.4;
  }
  if (isPointer) {
    facing = 0.3;
    if (has("point to chest", "point to self", "point self", "point self")) {
      rot = s * 138;
      facing = -0.35;
    } else if (has("point right")) {
      rot = -88;
    } else if (has("point left")) {
      rot = 88;
    } else if (has("point down")) {
      rot = s * 168;
    } else if (has("point forward", "point far forward")) {
      rot = s * 6;
      fore = 0.72;
    }
  }
  if (isLetter) {
    rot = s * 4;
    facing = 0.9;
  }
  // Shapes (like some letters) may force a sideways or downward direction.
  if (shape.rot !== undefined) rot = s * shape.rot;
  if (shape.facing !== undefined) facing = shape.facing * (side === "R" ? 1 : 1);
  return { rot, facing, fore };
}

function makeHand(shapeName, pos, side, txt, isLetter) {
  const shape = resolveHandShape(shapeName);
  const sc = toScreen(pos, side, txt, isLetter);
  const o = orient(shapeName, shape, side, txt, isLetter);
  return buildHand(shape, sc.x, sc.y, o.rot, o.facing, sc.scale, o.fore);
}

// ---------------------------------------------------------------------------
//  Timeline for one sign
// ---------------------------------------------------------------------------

/**
 * Prepares everything needed to animate one sign.
 * @returns {{ frames: Array, motion: object, twoHanded: boolean }}
 */
export function buildTimeline(sign) {
  const isLetter = sign?.type === "fingerspell";
  let kfs = Array.isArray(sign?.animationKeyframes) && sign.animationKeyframes.length ? sign.animationKeyframes : null;
  if (!kfs) kfs = [{ time: 0, handShape: isLetter ? `letter-${sign?.word}` : "open", rightHand: { x: 0, y: 0, z: 0.1 } }];

  const txt = [sign?.signingInstructions || "", ...kfs.map((k) => k.movement || "")].join(" ").toLowerCase();

  const palmsTogether = txt.includes("press palms together") || txt.includes("palms together");
  const leftIsFlatBase = /left (flat )?(hand|palm)|on left palm/.test(txt);

  const frames = kfs.map((kf, i) => {
    const t = kf.time ?? (kfs.length > 1 ? i / (kfs.length - 1) : 0);
    const R = makeHand(kf.handShape, kf.rightHand, "R", txt, isLetter);
    let L = null;
    if (kf.leftHand) {
      const leftShape = leftIsFlatBase ? "flat" : kf.handShape;
      L = makeHand(leftShape, kf.leftHand, "L", txt, false);
      if (leftIsFlatBase) {
        L.rot = -54;
        L.facing = 0.3;
      }
    }
    if (palmsTogether && L) {
      R.x = CX - 9;
      L.x = CX + 9;
      R.y = L.y = MAP.chestY - 40;
      R.rot = L.rot = 0;
      R.facing = 0.16;
      L.facing = -0.16;
    }
    return { t, R, L };
  });

  // Two-handed signs: if the dictionary only gives the left hand for a later step,
  // start both hands together (left hand mirrors the right) instead of the left one appearing late.
  const firstL = frames.findIndex((f) => f.L);
  if (firstL > 0) {
    for (let i = 0; i < firstL; i++) {
      const r = frames[i].R;
      frames[i].L = { ...r, f: [...r.f], th: [...r.th], x: 2 * CX - r.x, rot: -r.rot, facing: -r.facing };
    }
  }

  // Keep two hands from lying exactly on top of each other.
  frames.forEach((f) => {
    if (f.L && !palmsTogether && Math.abs(f.R.x - f.L.x) < 34) {
      f.R.x -= 17;
      f.L.x += 17;
    }
  });

  const has = (...w) => w.some((x) => txt.includes(x));
  const flutter = has("fingers wave", "wave fingers");
  const motion = {
    wave: !flutter && has("wave"),
    shake: has("shake"),
    circle: has("circular", "circle"),
    tap: has("tap", "repeatedly", "repeat"),
    alt: has("alternate"),
    flutter,
  };
  return { frames, motion, twoHanded: frames.some((f) => f.L) };
}

/** Base pose of a sign at progress u (0..1), without the repeating motion. */
export function poseAt(tl, u) {
  const fr = tl.frames;
  const withLeft = (f) => ({ R: f.R, L: f.L || REST_POSE.L });
  if (fr.length === 1) return withLeft(fr[0]);
  // hold the start shape a moment, travel, then hold the end shape
  const k = smooth((u - 0.12) / 0.55);
  const a = withLeft(fr[0]);
  const b = withLeft(fr[fr.length - 1]);
  return lerpPose(a, b, k);
}

/** Repeating movement (wave, circle, tap ...) added on top of the base pose. */
export function motionOffsets(tl, u, clock) {
  const out = { R: { dx: 0, dy: 0, drot: 0 }, L: { dx: 0, dy: 0, drot: 0 }, flutter: 0 };
  const env = smooth(u / 0.18) * smooth((1 - u) / 0.18);
  const m = tl.motion;
  if (m.wave) {
    const ph = Math.sin(u * TAU * 2.6) * env;
    out.R.dx += 14 * ph;
    out.R.drot += 15 * ph;
    if (tl.twoHanded) {
      out.L.dx -= 14 * ph;
      out.L.drot -= 15 * ph;
    }
  }
  if (m.shake) {
    const ph = Math.sin(u * TAU * 3) * env;
    out.R.dx += 9 * ph;
    if (tl.twoHanded) out.L.dx -= 9 * ph;
  }
  if (m.circle) {
    const a = u * TAU * 1.4;
    const cx = Math.sin(a) * env;
    const cy = (1 - Math.cos(a)) * env;
    out.R.dx += 17 * cx;
    out.R.dy += 17 * cy - 8;
    if (tl.twoHanded) {
      out.L.dx -= 17 * cx;
      out.L.dy += 17 * cy - 8;
    }
  }
  if (m.tap) {
    const ph = Math.sin(u * TAU * 2.5) * env;
    out.R.dy += 9 * ph;
    if (tl.twoHanded) out.L.dy += 9 * ph;
  }
  if (m.alt) {
    const ph = Math.sin(u * TAU * 1.5) * env;
    out.R.dy += 20 * ph;
    out.L.dy -= 20 * ph;
  }
  if (m.flutter) out.flutter = env;
  return out;
}

/** Duration of a sign in milliseconds at normal speed. */
export function signDuration(sign) {
  if (sign?.type === "fingerspell") return 1100;
  const kfs = sign?.animationKeyframes?.length || 1;
  return kfs > 1 ? 1700 : 1500;
}
