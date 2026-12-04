/**
 * @fileoverview Turns the noisy, constantly-revised output of the browser's
 * SpeechRecognition into a clean stream of "stable" words.
 *
 * The problem it solves: while someone talks, the browser keeps rewriting the
 * whole interim sentence ("I" -> "I am" -> "I am go" -> "I am going"). If every
 * rewrite is turned into signs, the avatar keeps restarting from the first
 * sign. Here each word is sent out ONCE, as soon as it is stable:
 *
 *   - every word except the last one of an interim result is stable
 *   - the last word is held back until the next word arrives, the result
 *     becomes final, or the speaker pauses (call settle())
 *
 * Pure JavaScript (no React, no browser APIs) so it can be unit tested.
 */

const split = (t) => String(t || "").trim().split(/\s+/).filter(Boolean);

export class SpeechStabilizer {
  constructor() {
    this.session = 0;
    this._clear();
  }

  _clear() {
    this.sent = new Map(); //        result index -> number of words already sent
    this.open = new Map(); //        result index -> words of an interim (not final) result
    this.finalized = new Set(); //   result indexes that already ended
  }

  /** Call whenever recognition (re)starts: result indexes begin from 0 again. */
  newSession() {
    this.session += 1;
    this._clear();
  }

  key(i) {
    return `s${this.session}-${i}`;
  }

  _emitUpTo(i, words, count, out) {
    const done = this.sent.get(i) || 0;
    if (count > done) {
      out.push({ type: "words", key: this.key(i), words: words.slice(done, count) });
      this.sent.set(i, count);
    }
  }

  /**
   * @param {number} startIndex  event.resultIndex
   * @param {Array<{isFinal:boolean, transcript:string}>} items  results from startIndex onwards
   * @returns {{ out: Array, interim: string }}
   *   out entries: { type:"words", key, words } | { type:"end", key, text }
   */
  ingest(startIndex, items) {
    const out = [];
    let interim = "";
    items.forEach((r, k) => {
      const i = startIndex + k;
      if (this.finalized.has(i)) return;
      const words = split(r.transcript);
      if (r.isFinal) {
        this._emitUpTo(i, words, words.length, out);
        this.open.delete(i);
        this.finalized.add(i);
        if (this.sent.get(i)) out.push({ type: "end", key: this.key(i), text: words.join(" ") });
      } else {
        this._emitUpTo(i, words, Math.max(0, words.length - 1), out);
        this.open.set(i, words);
        if (words.length) interim += (interim ? " " : "") + words.join(" ");
      }
    });
    return { out, interim };
  }

  /** The speaker paused: release the held-back last word of every interim result. */
  settle() {
    const out = [];
    for (const [i, words] of this.open) this._emitUpTo(i, words, words.length, out);
    return out;
  }

  /** Recognition ended / mic turned off: release everything and close the sentences. */
  flushAll() {
    const out = [];
    for (const [i, words] of this.open) {
      this._emitUpTo(i, words, words.length, out);
      this.finalized.add(i);
      if (this.sent.get(i)) out.push({ type: "end", key: this.key(i), text: words.join(" ") });
    }
    this.open.clear();
    return out;
  }
}
