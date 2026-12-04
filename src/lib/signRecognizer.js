/**
 * @fileoverview Real-time sign recognition pipeline for SignBridge.
 *
 * Every camera frame goes through these safety steps BEFORE a sign is accepted.
 * Each step removes one common cause of wrong guesses:
 *
 *   1. QUALITY GATE     - hand too small / too big / half outside the picture: do not guess.
 *   2. SMOOTHING        - the small shaking of the tracking points is removed.
 *   3. STEADY CHECK     - while the hand is travelling between signs it is NOT classified.
 *                         (This alone removes most "random letters" between two signs.)
 *   4. VOTING           - the sign must be the same in at least 80% of the frames
 *                         during the whole hold time.
 *   5. CONFIDENCE       - the sign must be close to the trained pose AND clearly better
 *                         than the second best sign.
 *   6. ONE SIGN, ONE TIME - a held sign is added once. To repeat it, lower or move the hand.
 *   7. MOVING SIGNS     - movements are cut out of the video and matched as a whole.
 *
 * The recognizer also records training samples for the Train panel.
 *
 * @module signRecognizer
 */

import {
  LandmarkSmoother,
  handQuality,
  makeFrameData,
  buildMotionSequence,
  shapeChange,
} from "./handFeatures.js";

export const DEFAULT_OPTIONS = {
  holdMs: 550, // how long a sign must be held still
  agreement: 0.8, // share of frames that must agree
  minConfidence: 0.6,
  minSeparation: 0.1, // best sign must be at least 10% closer than the second best
  steadySpeed: 1.0, // palm sizes per second: below this the hand counts as still
  moveSpeed: 1.8, // above this the hand counts as moving
  shapeSteady: 0.07,
  shapeMove: 0.12,
  releaseMs: 350, // hand away this long = ready for the next sign
  pauseMs: 2200, // no hand this long = end of sentence
  minSegmentFrames: 8,
  segmentQuietMs: 280,
  maxSegmentMs: 4500,
  postMotionFactor: 2.0, // the pose right after a movement must be held longer
  minVisibleMs: 300, // hand must be in view this long before the first sign
};

export const HINTS = {
  noHand: "Show your hand to the camera",
  "too-small": "Move your hand a little closer",
  "too-big": "Move your hand back a little",
  "partly-outside": "Keep your whole hand inside the picture",
  "low-score": "Hand is not clear. Add light and hold it still",
  moving: "Hold the sign still",
  recordingMove: "Recording the movement...",
  unsure: "Not sure about this sign. Adjust your hand a little",
  capturing: "Recording...",
};

// ---------------------------------------------------------------------------
//  Keeps track of the right and left hand over time
// ---------------------------------------------------------------------------
class SlotTracker {
  constructor() {
    this.smoother = new LandmarkSmoother();
    this.reset();
  }

  reset() {
    this.smoother.reset();
    this.last = { R: null, L: null };
    this.missing = { R: 0, L: 0 };
    this.seen = { R: 0, L: 0 };
  }

  /**
   * @param {Array<{label:string, score:number, image:Array, world:Array}>} hands from the tracker
   * @returns {{R:object|null, L:object|null, reason:string}}
   */
  update(hands, t, aspect) {
    const good = [];
    let reason = "";
    for (const h of hands || []) {
      const q = handQuality(h, aspect);
      if (q.ok) good.push(h);
      else if (!reason) reason = q.reason;
    }

    // Give every good hand a slot. MediaPipe's label can be wrong for one frame,
    // so when two hands claim the same label we use their position instead.
    const bySlot = { R: null, L: null };
    if (good.length === 1) {
      bySlot[good[0].label === "Left" ? "L" : "R"] = good[0];
    } else if (good.length >= 2) {
      const two = good.slice(0, 2).sort((a, b) => a.image[0].x - b.image[0].x);
      if (two[0].label !== two[1].label) {
        for (const h of two) bySlot[h.label === "Left" ? "L" : "R"] = h;
      } else {
        bySlot.L = two[0]; // smaller x = left side of the picture = "Left" label
        bySlot.R = two[1];
      }
    }

    const out = { R: null, L: null, reason };
    for (const slot of ["R", "L"]) {
      const hand = bySlot[slot];
      if (hand) {
        this.seen[slot]++;
        this.missing[slot] = 0;
        const smooth = this.smoother.smooth(slot, { ...hand, label: slot === "L" ? "Left" : "Right" }, t);
        this.last[slot] = smooth;
      } else {
        this.missing[slot]++;
        if (this.missing[slot] > 2) {
          this.last[slot] = null;
          this.seen[slot] = 0;
          this.smoother.reset(slot);
        }
      }
      // a hand only counts after it was seen in 2 frames in a row (ignores one-frame flickers)
      if (this.last[slot] && this.seen[slot] >= 2) out[slot] = this.last[slot];
    }
    if (out.R || out.L) out.reason = "";
    return out;
  }
}

// ---------------------------------------------------------------------------
//  The recognizer
// ---------------------------------------------------------------------------
export class SignRecognizer {
  /**
   * @param {object} options { model: SignModel, mode: "words"|"letters", ...DEFAULT_OPTIONS overrides }
   */
  constructor(options = {}) {
    this.model = options.model;
    this.mode = options.mode || "words";
    this.o = { ...DEFAULT_OPTIONS, ...options };
    this.slotTracker = new SlotTracker();
    this.capture = null;
    this.reset();
  }

  setMode(mode) {
    this.mode = mode;
    this.votes = [];
    this.seg = null;
  }

  reset() {
    this.slotTracker.reset();
    this.hist = [];
    this.votes = [];
    this.seg = null;
    this.movingCount = 0;
    this.isMoving = false;
    this.absentSince = null;
    this.goodSince = null;
    this.armed = true;
    this.lastCommit = null;
    this.postMotion = false;
    this.pendingForPause = false;
    this.lastActivity = 0;
  }

  // -------------------------------------------------------------------
  //  Training capture
  // -------------------------------------------------------------------
  /**
   * Starts recording training frames.
   * @param {{kind:"static"|"motion", maxMs?:number, targetFrames?:number,
   *          onProgress?:(p:number)=>void, onDone:(r:{frames:Array, timedOut:boolean})=>void}} opts
   */
  beginCapture(opts) {
    this.capture = {
      kind: opts.kind,
      maxMs: opts.maxMs || (opts.kind === "motion" ? 3500 : 8000),
      targetFrames: opts.targetFrames || 24,
      onProgress: opts.onProgress,
      onDone: opts.onDone,
      frames: [],
      start: null,
      moveSeen: false,
      quietSince: null,
    };
  }

  cancelCapture() {
    this.capture = null;
  }

  /** Ends a recording now (used by the Stop button for moving signs). */
  finishCapture(now) {
    this._finishCapture(now ?? performance.now(), false);
  }

  _finishCapture(now, timedOut) {
    const cap = this.capture;
    if (!cap) return;
    this.capture = null;
    let frames = cap.frames;
    if (cap.kind === "motion") {
      const first = frames.findIndex((f) => f.moving);
      let last = -1;
      frames.forEach((f, i) => {
        if (f.moving) last = i;
      });
      if (first >= 0 && last > first) frames = frames.slice(Math.max(0, first - 2), Math.min(frames.length, last + 3));
    }
    cap.onDone?.({ frames, timedOut });
  }

  _captureFrame(frame, moving, now) {
    const cap = this.capture;
    if (cap.start === null) cap.start = now;
    if (cap.kind === "static") {
      if (!moving) cap.frames.push(frame);
      cap.onProgress?.(Math.min(1, cap.frames.length / cap.targetFrames));
      if (cap.frames.length >= cap.targetFrames) this._finishCapture(now, false);
      else if (now - cap.start > cap.maxMs) this._finishCapture(now, true);
    } else {
      cap.frames.push(frame);
      if (moving) {
        cap.moveSeen = true;
        cap.quietSince = null;
      } else if (cap.moveSeen) {
        if (cap.quietSince === null) cap.quietSince = now;
        if (now - cap.quietSince > 650) return this._finishCapture(now, false);
      }
      cap.onProgress?.(Math.min(1, (now - cap.start) / cap.maxMs));
      if (now - cap.start > cap.maxMs) this._finishCapture(now, true);
    }
  }

  // -------------------------------------------------------------------
  //  Main entry: call once for every camera frame
  // -------------------------------------------------------------------
  /**
   * @param {{hands:Array, now:number, aspect:number}} input
   * @returns {{status:string, hint:string, candidate:object|null, closest:object|null,
   *            holdProgress:number, handCount:number, events:Array}}
   */
  processFrame({ hands, now, aspect = 4 / 3 }) {
    const events = [];
    const out = { status: "no-hand", hint: HINTS.noHand, candidate: null, closest: null, holdProgress: 0, handCount: 0, events };
    const slots = this.slotTracker.update(hands, now, aspect);

    // ---------- no usable hand ----------
    if (!slots.R && !slots.L) {
      this._handleNoHand(now, events);
      if (slots.reason) {
        out.status = "poor-hand";
        out.hint = HINTS[slots.reason] || HINTS.noHand;
      }
      if (this.capture && this.capture.kind === "motion" && this.capture.moveSeen) this._finishCapture(now, false);
      return out;
    }

    this.absentSince = null;
    if (this.goodSince === null) this.goodSince = now;
    out.handCount = (slots.R ? 1 : 0) + (slots.L ? 1 : 0);

    // ---------- measure how fast the hand moves ----------
    const frame = makeFrameData(slots, now);
    const ref = this._referenceFrame(now - 150);
    let speed = 0;
    if (ref) {
      for (const s of ["R", "L"]) {
        if (frame[s] && ref[s]) {
          const dt = Math.max(0.001, (frame.t - ref.t) / 1000);
          const v = Math.hypot(frame[s].center.x - ref[s].center.x, frame[s].center.y - ref[s].center.y) / (frame[s].scale || 0.1) / dt;
          speed = Math.max(speed, v);
        }
      }
    }
    // distance travelled since the previous frame (counts back-and-forth movement like a wave, too)
    const prev = this.hist[this.hist.length - 1];
    frame.step = 0;
    if (prev && frame.t - prev.t < 150) {
      for (const s of ["R", "L"]) {
        if (frame[s] && prev[s]) {
          frame.step = Math.max(frame.step, Math.hypot(frame[s].center.x - prev[s].center.x, frame[s].center.y - prev[s].center.y) / (frame[s].scale || 0.1));
        }
      }
    }
    if (ref) {
      let path = frame.step;
      for (const f of this.hist) if (f.t > ref.t) path += f.step || 0;
      const pathSpeed = path / Math.max(0.001, (frame.t - ref.t) / 1000);
      speed = Math.max(speed, 0.6 * pathSpeed);
    }
    const change = ref ? shapeChange(ref, frame) : 0;
    const o = this.o;
    const moving = this.isMoving ? !(speed < o.steadySpeed && change < o.shapeSteady) : speed > o.moveSpeed || change > o.shapeMove;
    this.isMoving = moving;
    frame.speed = speed;
    frame.change = change;
    frame.moving = moving;
    this.hist.push(frame);
    while (this.hist.length && now - this.hist[0].t > 700) this.hist.shift();

    // ---------- training capture takes over ----------
    if (this.capture) {
      this._captureFrame(frame, moving, now);
      out.status = "capturing";
      out.hint = HINTS.capturing;
      return out;
    }

    // ---------- re-arm after the hand travelled away from the last sign ----------
    if (!this.armed && this.lastCommit && moving) {
      const c = frame.R || frame.L;
      const d = Math.hypot(c.center.x - this.lastCommit.x, c.center.y - this.lastCommit.y) / (c.scale || 0.1);
      if (d > 1.0) this.armed = true;
    }

    // ---------- moving signs: cut the movement out of the video ----------
    const wantMotion = this.model.hasMotionSigns();
    if (wantMotion) {
      if (moving) {
        this.movingCount++;
        if (!this.seg && this.movingCount >= 3) this.seg = { frames: this.hist.slice(-8), start: now, quietSince: null };
        else if (this.seg) this.seg.frames.push(frame);
      } else {
        this.movingCount = 0;
        if (this.seg) this.seg.frames.push(frame);
      }
      if (this.seg) {
        if (moving) this.seg.quietSince = null;
        else if (this.seg.quietSince === null) this.seg.quietSince = now;
        if ((this.seg.quietSince !== null && now - this.seg.quietSince >= o.segmentQuietMs) || now - this.seg.start > o.maxSegmentMs) {
          this._endSegment(now, events);
        }
      }
    }

    // ---------- moving: do not classify, just wait ----------
    if (moving) {
      this.votes = [];
      out.status = "moving";
      out.hint = this.seg ? HINTS.recordingMove : HINTS.moving;
      return out;
    }

    // ---------- steady: classify and vote ----------
    const res = this.model.classifyStatic(frame, this.mode);
    const best = res.best;
    const label = best && best.accepted ? best.label : null;
    this.votes.push({ t: now, label, guess: !!(best && best.guess), conf: best ? best.confidence : 0, sep: best ? best.separation : 0 });
    const needMs = o.holdMs * (this.postMotion ? o.postMotionFactor : 1);
    // a guess must be held a bit longer than a clear match (so a passing shape is not read)
    const GUESS_HOLD = 1.3;
    while (this.votes.length && now - this.votes[0].t > needMs * GUESS_HOLD + 150) this.votes.shift();

    const tally = {};
    for (const v of this.votes) if (v.label) tally[v.label] = (tally[v.label] || 0) + 1;
    const top = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
    const span = this.votes.length ? now - this.votes[0].t : 0;

    if (top) {
      const [candLabel, count] = top;
      const mine = this.votes.filter((v) => v.label === candLabel);
      const agreement = count / this.votes.length;
      const meanConf = mine.reduce((s, v) => s + v.conf, 0) / mine.length;
      const meanSep = mine.reduce((s, v) => s + v.sep, 0) / mine.length;
      const isGuess = mine.filter((v) => v.guess).length > mine.length / 2;
      const needHere = isGuess ? needMs * GUESS_HOLD : needMs;
      this.lastActivity = now;
      out.status = "holding";
      out.hint = isGuess ? `Hold ${candLabel} still... (best guess)` : `Hold ${candLabel} still...`;
      out.candidate = { label: candLabel, confidence: meanConf, source: best?.source, guess: isGuess };
      out.holdProgress = agreement >= o.agreement * 0.75 ? Math.min(1, span / needHere) : 0;

      const canRepeat = this.armed || !this.lastCommit || this.lastCommit.label !== candLabel;
      const visibleOk = now - this.goodSince >= o.minVisibleMs;
      if (
        canRepeat &&
        visibleOk &&
        span >= needHere &&
        this.votes.length >= 5 &&
        agreement >= (isGuess ? 0.7 : o.agreement) &&
        (isGuess || (meanConf >= o.minConfidence && meanSep >= o.minSeparation))
      ) {
        const c = frame.R || frame.L;
        events.push({ type: "sign", label: candLabel, confidence: meanConf, kind: "static", letter: /^[A-Z0-9]$/.test(candLabel), guess: isGuess, t: now });
        this.armed = false;
        this.lastCommit = { label: candLabel, x: c.center.x, y: c.center.y };
        this.votes = [];
        this.postMotion = false;
        this.pendingForPause = true;
        this.lastActivity = now;
        out.holdProgress = 1;
      }
    } else {
      out.status = "unsure";
      out.hint = HINTS.unsure;
      if (res.top && res.top[0]) out.closest = { label: res.top[0].label, confidence: res.top[0].confidence };
    }

    // a long time with a visible hand but nothing recognised also ends the sentence
    if (this.pendingForPause && now - this.lastActivity >= o.pauseMs + 1500) {
      events.push({ type: "pause", t: now });
      this.pendingForPause = false;
    }
    return out;
  }

  // -------------------------------------------------------------------
  //  Helpers
  // -------------------------------------------------------------------
  _referenceFrame(targetT) {
    // the newest remembered frame that is at least ~100 ms old
    let pick = null;
    for (const f of this.hist) {
      if (f.t <= targetT + 50) pick = f;
      else break;
    }
    if (pick && this.hist.length && this.hist[this.hist.length - 1].t - pick.t >= 90) return pick;
    return null;
  }

  _handleNoHand(now, events) {
    if (this.absentSince === null) this.absentSince = now;
    const gone = now - this.absentSince;
    this.hist = [];
    this.votes = [];
    this.goodSince = null;
    this.isMoving = false;
    this.movingCount = 0;
    if (this.seg) this._endSegment(now, events);
    if (gone >= this.o.releaseMs) {
      this.armed = true;
      this.postMotion = false;
      this.lastCommit = null;
    }
    if (this.pendingForPause && gone >= this.o.pauseMs) {
      events.push({ type: "pause", t: now });
      this.pendingForPause = false;
    }
  }

  _endSegment(now, events) {
    const seg = this.seg;
    this.seg = null;
    this.movingCount = 0;
    if (!seg) return;
    let frames = seg.frames;
    const first = frames.findIndex((f) => f.moving);
    let last = -1;
    frames.forEach((f, i) => {
      if (f.moving) last = i;
    });
    if (first < 0 || last <= first) return;
    frames = frames.slice(Math.max(0, first - 2), Math.min(frames.length, last + 3));
    const duration = frames[frames.length - 1].t - frames[0].t;
    if (frames.length < this.o.minSegmentFrames || duration < 300) return;

    // The movement may include the hand arriving or leaving. Try several windows
    // of the clip and keep the one that matches a trained movement best.
    const windows = [[0, 1], [0.12, 1], [0.25, 1], [0, 0.88], [0.12, 0.88], [0.25, 0.88], [0, 0.75], [0.15, 0.75]];
    let b = null;
    for (const [a, z] of windows) {
      const part = frames.slice(Math.floor(frames.length * a), Math.ceil(frames.length * z));
      if (part.length < this.o.minSegmentFrames) continue;
      const seq = buildMotionSequence(part);
      if (!seq) continue;
      const cand = this.model.classifyMotion(seq).best;
      if (cand && cand.accepted && (!b || cand.confidence > b.confidence)) b = cand;
    }
    if (b && b.separation >= this.o.minSeparation * 0.8 && b.confidence >= this.o.minConfidence * 0.8) {
      events.push({ type: "sign", label: b.label, confidence: b.confidence, kind: "motion", letter: false, t: now });
      this.armed = false;
      this.postMotion = true;
      this.votes = [];
      this.pendingForPause = true;
      this.lastActivity = now;
      const lastF = frames[frames.length - 1];
      const c = lastF.R || lastF.L;
      this.lastCommit = c ? { label: b.label, x: c.center.x, y: c.center.y } : null;
    } else {
      events.push({ type: "unknown-motion", t: now });
    }
  }
}
