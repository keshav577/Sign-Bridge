/**
 * @fileoverview The SignBridge signing character (framework-free).
 *
 * The character keeps the face of the original artwork (public/character-head.png).
 * Its body, arms and hands are drawn here as SVG pieces that really move:
 *
 *   shoulder -> upper arm -> elbow -> forearm -> wrist -> palm -> 5 fingers
 *
 * Each frame the rig receives a pose (see signPoses.js): where each palm is,
 * how it is turned, and how much each finger is bent. It solves the arm so the
 * wrist reaches the hand, and bends every finger joint. Nothing else is drawn
 * on top: the character's own hands do the signing.
 *
 * Usage:
 *   const rig = createCharacter(containerElement, { headSrc: "/character-head.png" });
 *   rig.setPose(pose, offsets, clockSeconds);
 *   rig.destroy();
 */

import { CX, SHOULDER_Y, SHOULDER_DX, UPPER_ARM, FOREARM, PALM_OFFSET, HAND_SCALE, VIEWBOX } from "./characterLayout";

const NS = "http://www.w3.org/2000/svg";
const RAD = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

const SKIN = { light: "#FDD5B5", base: "#F7B890", dark: "#E39E78", line: "#BF7A52", nail: "#FDE6D8" };
const HOOD = { dark: "#101012", base: "#1b1b1f", mid: "#27272c", hi: "#34343a", cord: "#d5d5db", metal: "#a9acb5" };

function el(tag, attrs = {}, parent = null) {
  const node = document.createElementNS(NS, tag);
  for (const k in attrs) node.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(node);
  return node;
}
const f1 = (n) => Math.round(n * 10) / 10;

// ---------------------------------------------------------------------------
//  Two-bone solver (used for the arm and for the thumb reaching a fingertip)
// ---------------------------------------------------------------------------
function solveTwoBone(S, T, l1, l2, pickElbow) {
  const dx = T.x - S.x;
  const dy = T.y - S.y;
  const d0 = Math.hypot(dx, dy) || 0.001;
  const d = clamp(d0, Math.abs(l1 - l2) + 6, l1 + l2 - 0.6);
  const ang = Math.atan2(dy, dx);
  const A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const c1 = { x: S.x + l1 * Math.cos(ang + A), y: S.y + l1 * Math.sin(ang + A) };
  const c2 = { x: S.x + l1 * Math.cos(ang - A), y: S.y + l1 * Math.sin(ang - A) };
  const elbow = pickElbow(c1, c2);
  const end = { x: S.x + d * Math.cos(ang), y: S.y + d * Math.sin(ang) };
  return { elbow, end, reach: d0 };
}

// ---------------------------------------------------------------------------
//  Hand
// ---------------------------------------------------------------------------
const FINGER = [
  { len: [27, 19, 16], w: 13.6, x: 18.9 }, // index
  { len: [30, 21, 17], w: 13.8, x: 6.3 }, //  middle
  { len: [27, 19, 16], w: 13.0, x: -6.3 }, // ring
  { len: [21, 15, 14], w: 11.8, x: -18.9 }, // pinky
];
const THUMB = { len: [28, 24], w: [15.2, 13.6] };
const PALM_TOP = -60;

function buildHand(parent, side) {
  const g = el("g", {}, parent);
  const gBack = el("g", {}, g);
  const palm = el("path", { fill: "url(#skinGrad)", stroke: SKIN.line, "stroke-width": 2.4, "stroke-linejoin": "round" }, g);
  const detail = el("g", { fill: "none", "stroke-linecap": "round" }, g);
  const crease1 = el("path", { stroke: SKIN.dark, "stroke-width": 2.2 }, detail);
  const crease2 = el("path", { stroke: SKIN.dark, "stroke-width": 2 }, detail);
  const knuckles = [0, 1, 2, 3].map(() => el("circle", { r: 3.8, fill: SKIN.dark, opacity: 0.32 }, detail));
  const gFront = el("g", {}, g);

  // each layer has finger + thumb shapes (outline and fill)
  function limb(parentG, width) {
    const outline = el("path", { fill: "none", stroke: SKIN.line, "stroke-linecap": "round", "stroke-linejoin": "round" }, parentG);
    const fill = el("path", { fill: "none", stroke: SKIN.base, "stroke-linecap": "round", "stroke-linejoin": "round" }, parentG);
    const shine = el("path", { fill: "none", stroke: SKIN.light, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: 0.55 }, parentG);
    return { outline, fill, shine, width };
  }
  const mk = (parentG) => ({
    fingers: FINGER.map((f) => limb(parentG, f.w)),
    thumb: limb(parentG, THUMB.w[0]),
  });
  const back = mk(gBack);
  const front = mk(gFront);
  const nails = FINGER.map(() => el("ellipse", { rx: 4.2, ry: 5.2, fill: SKIN.nail, stroke: SKIN.dark, "stroke-width": 0.8, opacity: 0.95 }, gFront));
  const thumbNail = el("ellipse", { rx: 4.6, ry: 5.4, fill: SKIN.nail, stroke: SKIN.dark, "stroke-width": 0.8, opacity: 0.95 }, gFront);

  const sideSign = side === "R" ? 1 : -1;

  function setLimb(L, pts, width, show) {
    L.outline.style.display = L.fill.style.display = L.shine.style.display = show ? "" : "none";
    if (!show) return;
    const d = `M${f1(pts[0].x)} ${f1(pts[0].y)} ` + pts.slice(1).map((p) => `L${f1(p.x)} ${f1(p.y)}`).join(" ");
    L.outline.setAttribute("d", d);
    L.outline.setAttribute("stroke-width", f1(width + 3.4));
    L.fill.setAttribute("d", d);
    L.fill.setAttribute("stroke-width", f1(width));
    // a thin light line along the top of each finger gives it roundness
    L.shine.setAttribute("d", d);
    L.shine.setAttribute("stroke-width", f1(width * 0.28));
    L.shine.setAttribute("transform", "translate(-1.6 -0.8)");
  }

  /** h = hand pose; wrist = {x,y}; clock in seconds. */
  function update(h, clock, flutter) {
    const u = clamp(h.facing * 1.6, -1, 1); // -1 back of hand .. 1 palm
    const au = Math.abs(u);
    const palmSide = u >= 0; //                 palm towards the viewer
    const hw = lerp(12.5, 26, au); //           half width of the palm
    const dirX = sideSign * (u >= 0.0 ? 1 : -1); // which way the thumb side lies

    // ---- palm shape
    const d =
      `M-15 3 C${f1(-hw * 0.85)} -8 ${f1(-hw * 1.04)} -26 ${f1(-hw)} -45 ` +
      `Q${f1(-hw * 0.98)} -63 ${f1(-hw * 0.5)} -63 L${f1(hw * 0.5)} -63 ` +
      `Q${f1(hw * 0.98)} -63 ${f1(hw)} -45 C${f1(hw * 1.04)} -26 ${f1(hw * 0.85)} -8 15 3 Z`;
    palm.setAttribute("d", d);

    // ---- fingers: compute points
    const tips = [];
    const fingerPts = [];
    const spread = h.spread;
    // When the hand is seen from the side the fingers curl sideways (in the picture plane)
    // instead of towards the viewer, so C and O shapes show their curve.
    const lat = sideSign * clamp(1 - Math.abs(h.facing) / 0.6, 0, 1);
    for (let i = 0; i < 4; i++) {
      const F = FINGER[i];
      const bx = sideSign * u * F.x * (0.96 + 0.04 * au);
      const by = PALM_TOP + 3;
      // fan the fingers out around the base (index tilts to the thumb side)
      const tilt = (dirX * (1.5 - i) / 1.5) * (spread * 0.5) * au * RAD;
      const m = h.f[i * 3] + flutter * 36 * (0.5 + 0.5 * Math.sin(clock * 14 - i * 0.8));
      const p = h.f[i * 3 + 1] + flutter * 20 * (0.5 + 0.5 * Math.sin(clock * 14 - i * 0.8));
      const dd = h.f[i * 3 + 2];
      const cum = [m, m + p, m + p + dd];
      const pts = [{ x: bx, y: by }];
      let cx = bx;
      let cy = by;
      for (let k = 0; k < 3; k++) {
        const c = Math.cos(cum[k] * RAD);
        cx += F.len[k] * (Math.sin(tilt) * c + lat * Math.sin(cum[k] * RAD) * 0.9);
        cy -= F.len[k] * Math.cos(tilt) * c;
        pts.push({ x: cx, y: cy });
      }
      fingerPts.push(pts);
      tips.push({ x: cx, y: cy, ang: Math.atan2(pts[3].x - pts[2].x, -(pts[3].y - pts[2].y)), curl: cum[2] });
    }

    // ---- thumb
    const tbx = sideSign * u * (hw - 4);
    const tby = -15;
    const a0 = h.th[0] * RAD;
    const a1 = h.th[1] * RAD;
    const side = au < 0.12 ? sideSign : dirX;
    let t1 = { x: tbx + side * THUMB.len[0] * Math.sin(a0), y: tby - THUMB.len[0] * Math.cos(a0) };
    let t2 = { x: t1.x + side * THUMB.len[1] * Math.sin(a1), y: t1.y - THUMB.len[1] * Math.cos(a1) };
    if (h.tw > 0.01) {
      const tgt = tips[h.tf] || tips[0];
      const target = { x: tgt.x - side * 1.5, y: tgt.y + 5 };
      const sol = solveTwoBone({ x: tbx, y: tby }, target, THUMB.len[0], THUMB.len[1], (p, q) => (side * (p.x - q.x) < 0 ? p : q));
      t1 = { x: lerp(t1.x, sol.elbow.x, h.tw), y: lerp(t1.y, sol.elbow.y, h.tw) };
      t2 = { x: lerp(t2.x, sol.end.x, h.tw), y: lerp(t2.y, sol.end.y, h.tw) };
    }
    const thumbPts = [{ x: tbx, y: tby }, t1, t2];

    // ---- layering: palm view draws fingers over the palm, back view hides curled fingers behind it
    const fingersInFront = palmSide;
    const thumbInFront = h.thFront > 0.5 ? palmSide : false;
    const fLayer = fingersInFront ? front : back;
    const fOther = fingersInFront ? back : front;
    for (let i = 0; i < 4; i++) {
      setLimb(fLayer.fingers[i], fingerPts[i], FINGER[i].w, true);
      setLimb(fOther.fingers[i], fingerPts[i], FINGER[i].w, false);
    }
    const tLayer = thumbInFront ? front : back;
    const tOther = thumbInFront ? back : front;
    setLimb(tLayer.thumb, thumbPts, THUMB.w[0], true);
    setLimb(tOther.thumb, thumbPts, THUMB.w[0], false);

    // ---- details
    const showCreases = palmSide && au > 0.35;
    crease1.style.display = crease2.style.display = showCreases ? "" : "none";
    if (showCreases) {
      crease1.setAttribute("d", `M${f1(-hw * 0.65)} -26 Q0 -17 ${f1(hw * 0.7)} -30`);
      crease1.setAttribute("opacity", f1(au * 0.8));
      crease2.setAttribute("d", `M${f1(-hw * 0.5)} -14 Q${f1(hw * 0.1)} -8 ${f1(hw * 0.55)} -16`);
      crease2.setAttribute("opacity", f1(au * 0.6));
    }
    const showKnuckles = !palmSide && au > 0.3;
    knuckles.forEach((k, i) => {
      k.style.display = showKnuckles ? "" : "none";
      if (showKnuckles) {
        k.setAttribute("cx", f1(fingerPts[i][0].x));
        k.setAttribute("cy", f1(PALM_TOP + 10));
      }
    });
    nails.forEach((n, i) => {
      const show = !palmSide && au > 0.25 && tips[i].curl < 70;
      n.style.display = show ? "" : "none";
      if (show) {
        n.setAttribute("transform", `translate(${f1(tips[i].x)} ${f1(tips[i].y + 3.5 * Math.cos(tips[i].ang))}) rotate(${f1(tips[i].ang / RAD)})`);
      }
    });
    thumbNail.style.display = "none";
  }

  return { group: g, update };
}

// ---------------------------------------------------------------------------
//  Arm (sleeve + bare forearm) with its hand
// ---------------------------------------------------------------------------
function buildArm(parent, side) {
  const g = el("g", {}, parent);
  const sgn = side === "R" ? -1 : 1; // R arm is on the viewer's left
  const S = { x: CX + sgn * SHOULDER_DX, y: SHOULDER_Y };

  const skinOut = el("line", { stroke: SKIN.line, "stroke-linecap": "round" }, g);
  const skin = el("line", { stroke: SKIN.base, "stroke-linecap": "round" }, g);
  const skinHi = el("line", { stroke: SKIN.light, "stroke-linecap": "round", opacity: 0.5 }, g);
  const watch = side === "L" ? el("g", {}, g) : null;
  if (watch) {
    el("rect", { x: -19, y: -8, width: 38, height: 16, rx: 5, fill: "#26262b" }, watch);
    el("rect", { x: -12, y: -10.5, width: 24, height: 21, rx: 5.5, fill: "#0b0b0d", stroke: "#3b3b42", "stroke-width": 1.4 }, watch);
    el("rect", { x: -8.5, y: -7, width: 8, height: 4, rx: 2, fill: "#ffffff", opacity: 0.22 }, watch);
  }
  const upper = el("line", { stroke: HOOD.base, "stroke-width": 58, "stroke-linecap": "round" }, g);
  const upperHi = el("line", { stroke: HOOD.mid, "stroke-width": 16, "stroke-linecap": "round", opacity: 0.8 }, g);
  const elbow = el("circle", { r: 29, fill: HOOD.base }, g);
  const sleeve = el("line", { stroke: HOOD.base, "stroke-width": 52, "stroke-linecap": "round" }, g);
  const sleeveHi = el("line", { stroke: HOOD.mid, "stroke-width": 14, "stroke-linecap": "round", opacity: 0.8 }, g);
  const cuff = el("line", { stroke: "#2b2b30", "stroke-width": 45, "stroke-linecap": "butt" }, g);
  const cuffLine = el("line", { stroke: "#3d3d44", "stroke-width": 45, "stroke-linecap": "butt", "stroke-dasharray": "1.4 3.1" }, g);
  el("circle", { cx: S.x, cy: S.y, r: 33, fill: HOOD.base }, g);
  const hand = buildHand(g, side);

  /** h: hand pose with offsets already applied. */
  function update(h, clock, flutter) {
    const rot = h.rot * RAD;
    const dir = { x: Math.sin(rot), y: -Math.cos(rot) }; // direction the fingers point
    const off = PALM_OFFSET * HAND_SCALE * h.scale * h.fore;
    const target = { x: h.x - dir.x * off, y: h.y - dir.y * off };
    const sol = solveTwoBone(S, target, UPPER_ARM, FOREARM, (a, b) => {
      const score = (p) => p.y + 0.12 * (sgn * (p.x - S.x));
      return score(a) >= score(b) ? a : b;
    });
    const E = sol.elbow;
    const W = sol.end;

    const fdx = W.x - E.x;
    const fdy = W.y - E.y;
    const fl = Math.hypot(fdx, fdy) || 1;
    const fu = { x: fdx / fl, y: fdy / fl };
    const C = { x: E.x + fu.x * fl * 0.44, y: E.y + fu.y * fl * 0.44 }; // cuff position

    const set = (n, p, q) => {
      n.setAttribute("x1", f1(p.x));
      n.setAttribute("y1", f1(p.y));
      n.setAttribute("x2", f1(q.x));
      n.setAttribute("y2", f1(q.y));
    };
    const Wp = { x: W.x, y: W.y };
    set(skinOut, C, Wp);
    skinOut.setAttribute("stroke-width", 35);
    set(skin, C, Wp);
    skin.setAttribute("stroke-width", 31);
    const nrm = { x: -fu.y, y: fu.x };
    set(skinHi, { x: C.x + nrm.x * -6, y: C.y + nrm.y * -6 }, { x: Wp.x + nrm.x * -6, y: Wp.y + nrm.y * -6 });
    skinHi.setAttribute("stroke-width", 7);

    set(upper, S, E);
    const un = (() => {
      const dx = E.x - S.x, dy = E.y - S.y, l = Math.hypot(dx, dy) || 1;
      return { x: -dy / l, y: dx / l };
    })();
    set(upperHi, { x: S.x + un.x * -13, y: S.y + un.y * -13 }, { x: E.x + un.x * -13, y: E.y + un.y * -13 });
    elbow.setAttribute("cx", f1(E.x));
    elbow.setAttribute("cy", f1(E.y));
    set(sleeve, E, C);
    set(sleeveHi, { x: E.x + nrm.x * -11, y: E.y + nrm.y * -11 }, { x: C.x + nrm.x * -11, y: C.y + nrm.y * -11 });
    const c0 = { x: C.x - fu.x * 12, y: C.y - fu.y * 12 };
    const c1 = { x: C.x + fu.x * 3, y: C.y + fu.y * 3 };
    set(cuff, c0, c1);
    set(cuffLine, c0, c1);

    if (watch) {
      const wa = Math.atan2(fu.y, fu.x) / RAD + 90;
      watch.setAttribute("transform", `translate(${f1(W.x - fu.x * 20)} ${f1(W.y - fu.y * 20)}) rotate(${f1(wa)})`);
    }

    hand.group.setAttribute("transform", `translate(${f1(W.x)} ${f1(W.y)}) rotate(${f1(h.rot)}) scale(${f1(h.scale * HAND_SCALE * 1000) / 1000} ${f1(h.scale * HAND_SCALE * h.fore * 1000) / 1000})`);
    hand.update(h, clock, flutter);
  }
  return { update };
}

// ---------------------------------------------------------------------------
//  Whole character
// ---------------------------------------------------------------------------
export function createCharacter(container, { headSrc = "/character-head.png" } = {}) {
  const svg = el("svg", {
    viewBox: `${VIEWBOX.x} ${VIEWBOX.y} ${VIEWBOX.w} ${VIEWBOX.h}`,
    width: "100%",
    height: "100%",
    role: "img",
    "aria-label": "Animated character signing in Indian Sign Language",
    preserveAspectRatio: "xMidYMax meet",
  });
  svg.style.display = "block";
  svg.style.overflow = "visible";

  const defs = el("defs", {}, svg);
  const sg = el("linearGradient", { id: "skinGrad", x1: "0", y1: "0", x2: "0.9", y2: "1" }, defs);
  el("stop", { offset: "0", "stop-color": SKIN.light }, sg);
  el("stop", { offset: "0.55", "stop-color": SKIN.base }, sg);
  el("stop", { offset: "1", "stop-color": SKIN.dark }, sg);
  const tg = el("linearGradient", { id: "torsoGrad", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
  el("stop", { offset: "0", "stop-color": "#1d1d21" }, tg);
  el("stop", { offset: "1", "stop-color": "#17171a" }, tg);

  // ---------------- torso (hoodie) ----------------
  const torso = el("g", {}, svg);
  el("path", {
    d: "M400 250 C380 262 352 284 340 312 C326 346 328 440 330 612 L664 612 C666 440 668 346 654 312 C642 284 614 262 594 250 Z",
    fill: "url(#torsoGrad)",
  }, torso);
  // neck and the V of the neckline
  el("path", { d: "M456 236 L540 236 L540 266 L497 301 L456 266 Z", fill: SKIN.base }, torso);
  el("path", { d: "M456 236 L478 236 L478 290 L456 266 Z", fill: SKIN.dark, opacity: 0.45 }, torso);
  // hood edges that meet at the V
  el("path", { d: "M404 262 C432 284 462 292 497 304 C532 292 562 284 590 262", fill: "none", stroke: "#2c2c31", "stroke-width": 3.4, "stroke-linecap": "round" }, torso);
  el("path", { d: "M454 262 L497 303 L542 262 L542 250 C524 262 470 262 454 250 Z", fill: HOOD.dark, opacity: 0 }, torso);
  // drawstrings with metal tips
  for (const x of [472, 528]) {
    el("line", { x1: x, y1: 296, x2: x, y2: 420, stroke: "#0c0c0e", "stroke-width": 8, "stroke-linecap": "round" }, torso);
    el("line", { x1: x, y1: 298, x2: x, y2: 418, stroke: HOOD.cord, "stroke-width": 4.6, "stroke-linecap": "round" }, torso);
    el("rect", { x: x - 3.4, y: 410, width: 6.8, height: 14, rx: 2.4, fill: HOOD.metal }, torso);
  }
  el("circle", { cx: 528, cy: 296, r: 6, fill: "none", stroke: HOOD.metal, "stroke-width": 3 }, torso);
  // front pocket seam
  el("path", { d: "M398 520 C430 508 470 502 497 502 C524 502 564 508 596 520", fill: "none", stroke: "#2a2a2f", "stroke-width": 3, "stroke-linecap": "round" }, torso);

  // ---------------- head (original artwork) ----------------
  const head = el("g", {}, svg);
  el("image", { href: headSrc, x: 388, y: 0, width: 232, height: 276 }, head);
  // eyelids for blinking
  const skinLid = "#F9BC93";
  const lids = [
    { cx: 474, cy: 132 },
    { cx: 535, cy: 137 },
  ].map((p) => {
    const g = el("g", { transform: `translate(${p.cx} ${p.cy - 15})` }, head);
    const lid = el("path", { d: "M-22 0 Q0 -5 22 0 L22 27 Q0 33 -22 27 Z", fill: skinLid }, g);
    const lash = el("path", { d: "M-21 27 Q0 33 21 27", fill: "none", stroke: "#2a1a16", "stroke-width": 2.6, "stroke-linecap": "round" }, g);
    g.style.display = "none";
    return { g, lid, lash, p };
  });

  // ---------------- arms and hands ----------------
  const armR = buildArm(svg, "R");
  const armL = buildArm(svg, "L");

  container.appendChild(svg);

  function applyOffsets(h, off) {
    return { ...h, x: h.x + off.dx, y: h.y + off.dy, rot: h.rot + off.drot };
  }

  return {
    svg,
    /**
     * @param pose    { R, L } hand poses
     * @param offsets { R:{dx,dy,drot}, L:{...}, flutter } repeating movement
     * @param clock   seconds, for blinking, breathing and finger flutter
     */
    setPose(pose, offsets, clock = 0) {
      const off = offsets || { R: { dx: 0, dy: 0, drot: 0 }, L: { dx: 0, dy: 0, drot: 0 }, flutter: 0 };
      // breathing and a gentle head sway
      const breathe = Math.sin(clock * 1.7) * 0.004;
      torso.setAttribute("transform", `translate(0 ${f1(612 * -breathe)}) scale(1 ${f1((1 + breathe) * 1000) / 1000})`);
      const tilt = Math.sin(clock * 0.8) * 1.1;
      const nod = Math.sin(clock * 1.3) * 1.4;
      head.setAttribute("transform", `translate(0 ${f1(nod)}) rotate(${f1(tilt)} 497 262)`);
      // blink
      const ph = clock % 4.4;
      const closed = ph < 0.15 ? Math.sin((ph / 0.15) * Math.PI) : 0;
      lids.forEach((L) => {
        L.g.style.display = closed > 0.05 ? "" : "none";
        if (closed > 0.05) L.g.setAttribute("transform", `translate(${L.p.cx} ${L.p.cy - 15}) scale(1 ${f1(closed * 1000) / 1000})`);
      });
      armR.update(applyOffsets(pose.R, off.R), clock, off.flutter || 0);
      armL.update(applyOffsets(pose.L, off.L), clock, off.flutter || 0);
    },
    destroy() {
      if (svg.parentNode) svg.parentNode.removeChild(svg);
    },
  };
}
