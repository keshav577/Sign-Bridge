"use client";
import { useMemo, useReducer, useRef } from "react";
import { initialQueueState, queueReducer } from "./signQueueState";

/**
 * useSignQueue - the list of sentences waiting to be signed.
 * See signQueueState.js for the rules.
 */
export function useSignQueue() {
  const [state, dispatch] = useReducer(queueReducer, initialQueueState);
  const counter = useRef(0);

  const api = useMemo(
    () => ({
      /** add signs to a sentence that is still being spoken (creates it on first call) */
      appendSigns: (id, text, signs) => dispatch({ type: "APPEND", id, text, signs }),
      /** the sentence is finished, no more words will come */
      close: (id, text) => dispatch({ type: "CLOSE", id, text }),
      /** add a complete sentence (typed text, presets, "sign again") */
      enqueue: (text, signs) => {
        counter.current += 1;
        dispatch({ type: "ENQUEUE", id: `t${counter.current}-${Date.now()}`, text, signs });
      },
      /** the avatar finished signing this sentence */
      complete: (id) => dispatch({ type: "COMPLETE", id }),
      /** end the current sentence now and start the next one */
      skip: () => dispatch({ type: "SKIP" }),
      remove: (id) => dispatch({ type: "REMOVE", id }),
      clear: () => dispatch({ type: "CLEAR" }),
      setAutoAdvance: (value) => dispatch({ type: "AUTO", value }),
    }),
    []
  );

  const active = state.sentences.find((s) => s.status === "playing") || null;
  const queued = state.sentences.filter((s) => s.status === "queued");
  const played = state.sentences.filter((s) => s.status === "done" || s.status === "skipped");

  return { active, queued, played, hold: state.hold, autoAdvance: state.autoAdvance, ...api };
}
