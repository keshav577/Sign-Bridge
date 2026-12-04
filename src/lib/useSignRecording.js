"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { normalizeLabel, labelType } from "./signClassifier";

/* =====================================================================
   useSignRecording
   All the "record a training sample" logic in ONE place, so the Record
   button can sit at the top (next to Start / Stop camera) while the
   Train panel only has to show the name, the sign type and the saved list.

   Flow: Record -> 3-2-1 countdown -> capture -> save into the model.

   Returns everything the UI needs, including `remaining` (seconds left,
   a number while recording, otherwise null) for the small one-line timer.
   ===================================================================== */

const COUNTDOWN_FROM = 3;
const STATIC_MAX_MS = 8000; // same defaults as SignRecognizer.beginCapture
const MOTION_MAX_MS = 3500;

export function useSignRecording({ getModel, recognizerRef, running }) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState("static"); // "static" | "motion"
  const [countdown, setCountdown] = useState(0);
  const [recording, setRecording] = useState(false);
  const [progress, setProgress] = useState(0);
  const [remaining, setRemaining] = useState(null);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("info"); // "info" | "ok" | "error"

  const timerRef = useRef(null);
  const tickRef = useRef(null);
  const startedAtRef = useRef(0);
  const progressRef = useRef(0);
  const kindRef = useRef("static");

  useEffect(() => {
    kindRef.current = kind;
  }, [kind]);

  const label = normalizeLabel(name);
  const isLetter = labelType(label) === "letter";

  const say = useCallback((text, type = "info") => {
    setMessage(text);
    setMessageType(type);
  }, []);

  const stopTick = useCallback(() => {
    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = null;
    setRemaining(null);
  }, []);

  // clean up if the page is left while recording
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (tickRef.current) clearInterval(tickRef.current);
      recognizerRef?.current?.cancelCapture();
    };
  }, [recognizerRef]);

  // the camera was switched off in the middle of a recording
  useEffect(() => {
    if (!running && (countdown > 0 || recording)) cancelAll("Camera stopped.");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  // Seconds left, updated 10x per second while the capture is running
  const startTick = useCallback(() => {
    stopTick();
    startedAtRef.current = performance.now();
    tickRef.current = setInterval(() => {
      const elapsed = performance.now() - startedAtRef.current;
      const p = progressRef.current;
      let leftMs;
      if (kindRef.current === "motion") {
        leftMs = MOTION_MAX_MS - elapsed; // stops by itself after the time limit
      } else {
        // still sign: it finishes when enough steady frames are collected
        leftMs = p > 0.05 ? (elapsed * (1 - p)) / p : 1000;
        leftMs = Math.min(leftMs, STATIC_MAX_MS - elapsed);
      }
      setRemaining(Math.max(0, leftMs / 1000));
    }, 100);
  }, [stopTick]);

  function beginCapture() {
    const rec = recognizerRef?.current;
    const model = getModel();
    if (!rec || !model) return say("Camera is not ready yet.", "error");
    setRecording(true);
    setProgress(0);
    progressRef.current = 0;
    startTick();
    say(kind === "static" ? "Hold the sign still..." : "Do the movement now...", "info");
    rec.beginCapture({
      kind,
      onProgress: (p) => {
        progressRef.current = p;
        setProgress(p);
      },
      onDone: ({ frames, timedOut }) => {
        setRecording(false);
        setProgress(0);
        progressRef.current = 0;
        stopTick();
        const result = kind === "static" ? model.addStaticRecording(label, frames) : model.addMotionRecording(label, frames);
        if (!result.ok) {
          say(timedOut ? "No clear hand was seen. Keep your whole hand in view and try again." : result.error, "error");
          return;
        }
        const save = model.save();
        const s = model.getSummary().find((x) => x.label === label);
        const need = kind === "static" ? Math.max(0, 3 - (s?.recordings || 0)) : Math.max(0, 5 - (s?.count || 0));
        say(
          `Saved "${label}". ${need > 0 ? `Record it ${need} more time${need > 1 ? "s" : ""} - change the distance and angle a little each time.` : "Good. You can train the next sign."}${save.ok ? "" : " " + save.error}`,
          save.ok ? "ok" : "error"
        );
      },
    });
  }

  function startRecording() {
    if (!running) return say("Start the camera first.", "error");
    if (!label) return say("Type the name of the sign first.", "error");
    if (kind === "motion" && isLetter) return say("Single letters are still signs. Choose 'Still sign'.", "error");
    setCountdown(COUNTDOWN_FROM);
    say("Get ready...", "info");
    const tick = (n) => {
      if (n > 0) {
        setCountdown(n);
        timerRef.current = setTimeout(() => tick(n - 1), 1000);
      } else {
        setCountdown(0);
        beginCapture();
      }
    };
    tick(COUNTDOWN_FROM);
  }

  // Stop button for moving signs: finish the recording now
  function stopRecording() {
    recognizerRef?.current?.finishCapture();
  }

  function cancelAll(text = "Cancelled.") {
    if (timerRef.current) clearTimeout(timerRef.current);
    recognizerRef?.current?.cancelCapture();
    stopTick();
    setCountdown(0);
    setRecording(false);
    setProgress(0);
    progressRef.current = 0;
    say(text, "info");
  }

  return {
    name, setName, kind, setKind, label, isLetter,
    countdown, recording, busy: countdown > 0 || recording,
    progress, remaining,
    message, messageType, say,
    startRecording, stopRecording, cancelAll,
  };
}