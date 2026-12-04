"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { SpeechStabilizer } from "./speechStabilizer";

/**
 * useSpeechStream - microphone -> stream of stable words.
 *
 *   onWords({ key, words })  new stable words of one spoken sentence (each word is sent ONCE)
 *   onEnd({ key, text })     that sentence is finished (final result / pause / mic off)
 *
 * `key` identifies the sentence, so a second sentence gets a different key
 * and can be queued instead of replacing the first one.
 */

const ERRORS = {
  "not-allowed": "Microphone permission was denied. Please allow microphone access in your browser.",
  "service-not-allowed": "Speech recognition service blocked. Try Google Chrome or Microsoft Edge.",
  "audio-capture": "No microphone detected. Please connect an audio input device.",
  network: "Network connection required for speech recognition.",
};

export function useSpeechStream({ lang = "en-IN", onWords, onEnd, settleMs = 700 } = {}) {
  const [supported, setSupported] = useState(true);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");

  const recRef = useRef(null);
  const stabRef = useRef(null);
  const wantRef = useRef(false);
  const restartRef = useRef(null);
  const settleRef = useRef(null);
  const cbRef = useRef({});
  const langRef = useRef(lang);

  useEffect(() => {
    cbRef.current = { onWords, onEnd };
    langRef.current = lang;
  });

  const emit = useCallback((events) => {
    for (const e of events) {
      if (e.type === "words") cbRef.current.onWords?.(e);
      else cbRef.current.onEnd?.(e);
    }
  }, []);

  useEffect(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setSupported(false);
      return;
    }
    const stab = new SpeechStabilizer();
    stabRef.current = stab;

    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = langRef.current;

    // result indexes start again from 0 on every (re)start
    rec.onstart = () => stab.newSession();

    rec.onresult = (event) => {
      const items = [];
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const r = event.results[i];
        items.push({ isFinal: r.isFinal, transcript: r[0]?.transcript || "" });
      }
      const { out, interim: partial } = stab.ingest(event.resultIndex, items);
      emit(out);
      setInterim(partial);

      // speaker paused: release the last held-back word
      clearTimeout(settleRef.current);
      settleRef.current = setTimeout(() => emit(stab.settle()), settleMs);
    };

    rec.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      setError(ERRORS[event.error] || `Speech recognition error: ${event.error}`);
      wantRef.current = false;
      setListening(false);
    };

    rec.onend = () => {
      clearTimeout(settleRef.current);
      emit(stab.flushAll());
      setInterim("");
      if (wantRef.current) {
        restartRef.current = setTimeout(() => {
          if (!wantRef.current) return;
          try {
            rec.lang = langRef.current;
            rec.start();
          } catch {}
        }, 200);
      } else {
        setListening(false);
      }
    };

    recRef.current = rec;

    return () => {
      wantRef.current = false;
      clearTimeout(restartRef.current);
      clearTimeout(settleRef.current);
      rec.onstart = rec.onresult = rec.onerror = rec.onend = null;
      try {
        rec.abort();
      } catch {}
    };
  }, [emit, settleMs]);

  const start = useCallback(() => {
    setError("");
    if (!window.isSecureContext) {
      setError("Microphone requires HTTPS or localhost.");
      return;
    }
    const rec = recRef.current;
    if (!rec) return;
    clearTimeout(restartRef.current);
    wantRef.current = true;
    try {
      rec.lang = langRef.current;
      rec.start();
      setListening(true);
    } catch {
      // already running: restart cleanly
      try {
        rec.abort();
      } catch {}
      setTimeout(() => {
        if (!wantRef.current) return;
        try {
          rec.start();
          setListening(true);
        } catch {
          setError("Could not start microphone. Please try again.");
        }
      }, 150);
    }
  }, []);

  const stop = useCallback(() => {
    wantRef.current = false;
    clearTimeout(restartRef.current);
    clearTimeout(settleRef.current);
    // keep what was already heard: close the open sentence before cutting the mic
    if (stabRef.current) emit(stabRef.current.flushAll());
    try {
      recRef.current?.abort();
    } catch {}
    setListening(false);
    setInterim("");
  }, [emit]);

  return { supported, listening, interim, error, setError, start, stop };
}
