/**
 * @fileoverview State for the sentence queue that feeds the signing character.
 *
 * A "sentence" is one spoken or typed utterance:
 *   { id, text, signs[], open, status }
 *   open   = true while words are still arriving from the microphone
 *   status = "queued" | "playing" | "done" | "skipped"
 *
 * Exactly one sentence is "playing" at a time. The rest wait in order and start
 * when the current one finishes (auto-play) or when the user presses the button.
 *
 * Pure reducer, no React, so it can be unit tested.
 */

export const MAX_FINISHED = 6;

export const initialQueueState = {
  sentences: [],
  hold: false, //        manual mode: the last sentence ended, waiting for "Play next"
  autoAdvance: true,
  ignored: {}, //        ids whose late-arriving words must be dropped (skipped / removed)
};

const isFinished = (s) => s.status === "done" || s.status === "skipped";

function patch(state, id, changes) {
  return { ...state, sentences: state.sentences.map((s) => (s.id === id ? { ...s, ...changes } : s)) };
}

function prune(state) {
  const finished = state.sentences.filter(isFinished);
  if (finished.length <= MAX_FINISHED) return state;
  const drop = new Set(finished.slice(0, finished.length - MAX_FINISHED).map((s) => s.id));
  return { ...state, sentences: state.sentences.filter((s) => !drop.has(s.id)) };
}

/** Starts the next sentence when nothing is playing, and finishes empty sentences. */
function normalize(state) {
  let s = state;
  for (let guard = 0; guard < 200; guard++) {
    const playing = s.sentences.find((x) => x.status === "playing");
    if (playing) {
      // A closed sentence with no signs can never finish by itself, so finish it now.
      if (!playing.open && playing.signs.length === 0) {
        s = patch(s, playing.id, { status: "done" });
        continue;
      }
      break;
    }
    if (s.hold) break;
    const next = s.sentences.find((x) => x.status === "queued");
    if (!next) break;
    s = patch(s, next.id, { status: "playing" });
  }
  return prune(s);
}

export function queueReducer(state, a) {
  switch (a.type) {
    case "APPEND": {
      if (state.ignored[a.id]) return state;
      const cur = state.sentences.find((x) => x.id === a.id);
      if (!cur) {
        return normalize({
          ...state,
          sentences: [
            ...state.sentences,
            { id: a.id, text: a.text || "", signs: [...a.signs], open: true, status: "queued" },
          ],
        });
      }
      if (!cur.open) return state; // closed sentences take no more words
      return normalize(
        patch(state, a.id, {
          text: `${cur.text} ${a.text || ""}`.trim(),
          // existing sign objects keep their identity so the avatar never restarts a sign
          signs: [...cur.signs, ...a.signs],
        })
      );
    }

    case "CLOSE": {
      const cur = state.sentences.find((x) => x.id === a.id);
      if (!cur || !cur.open) return state;
      return normalize(patch(state, a.id, { open: false, text: a.text || cur.text }));
    }

    case "ENQUEUE":
      return normalize({
        ...state,
        sentences: [
          ...state.sentences,
          { id: a.id, text: a.text || "", signs: [...a.signs], open: false, status: "queued" },
        ],
      });

    case "COMPLETE": {
      const cur = state.sentences.find((x) => x.id === a.id);
      if (!cur || cur.status !== "playing") return state;
      let next = patch(state, a.id, { status: "done" });
      const moreWaiting = next.sentences.some((x) => x.status === "queued");
      next = { ...next, hold: !state.autoAdvance && moreWaiting };
      return normalize(next);
    }

    // "End current sentence" and "Play next" are the same action.
    case "SKIP": {
      const cur = state.sentences.find((x) => x.status === "playing");
      let next = { ...state, hold: false };
      if (cur) {
        next = patch(next, cur.id, { status: "skipped" });
        if (cur.open) next = { ...next, ignored: { ...next.ignored, [cur.id]: true } };
      }
      return normalize(next);
    }

    case "REMOVE": {
      const cur = state.sentences.find((x) => x.id === a.id);
      if (!cur || cur.status !== "queued") return state;
      return normalize({
        ...state,
        sentences: state.sentences.filter((x) => x.id !== a.id),
        ignored: { ...state.ignored, [a.id]: true },
      });
    }

    case "CLEAR": {
      const gone = state.sentences.filter((x) => x.status === "queued");
      const ignored = { ...state.ignored };
      gone.forEach((x) => (ignored[x.id] = true));
      return normalize({
        ...state,
        hold: false,
        ignored,
        sentences: state.sentences.filter((x) => x.status !== "queued"),
      });
    }

    case "AUTO":
      return normalize({ ...state, autoAdvance: !!a.value, hold: a.value ? false : state.hold });

    case "RESET":
      return initialQueueState;

    default:
      return state;
  }
}
