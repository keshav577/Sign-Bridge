"use client";
import { useEffect, useRef, useState } from "react";
import { Play, Pause, RotateCcw, SkipForward, SkipBack, Tv, Maximize2, Minimize2, Radio } from "lucide-react";
import { createCharacter } from "../lib/characterRig";
import { buildTimeline, poseAt, motionOffsets, lerpPose, clonePose, REST_POSE, signDuration } from "../lib/signPoses";

/* =====================================================================
   ISLAvatar
   A signing character. The character's OWN arms, wrists and fingers move to
   form every sign. There is no separate hand floating over the picture.

   How it works
     signs (from processTextToISL)
        -> signPoses.js   turns each sign into hand positions + finger bends
        -> characterRig.js solves the shoulder-elbow-wrist chain and bends
                           every finger joint of the drawn character

   Props
     signs      array of sign items { word, type, signingInstructions, animationKeyframes }
     isPlaying  optional. When false the character holds still
     onComplete called when the last sign has been shown. Receives the sentenceKey.
     sentenceKey identifies the sentence being signed. Signs may be APPENDED to the
                same sentenceKey while it plays (live speech) without restarting.
                A new key starts a new sentence from the first sign.
                When omitted, any change of the `signs` array restarts (old behaviour).
     open       true while more signs may still arrive for this sentence. The character
                waits (and relaxes) instead of finishing, then carries on with the new sign.
     speed      starting playback speed (default 1)
     liveWord   word currently heard from the microphone (shown while waiting)
   ===================================================================== */

const SPEEDS = [
  { label: "0.75x", value: 0.75 },
  { label: "1x", value: 1.0 },
  { label: "1.25x", value: 1.25 },
  { label: "1.5x", value: 1.5 },
];

export default function ISLAvatar({ signs = [], isPlaying: externalPlaying, onComplete, speed: initialSpeed = 1, liveWord = "", sentenceKey, open = false }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [internalPlaying, setInternalPlaying] = useState(true);
  const [finished, setFinished] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(initialSpeed);
  const [isTheater, setIsTheater] = useState(false);

  const stageRef = useRef(null);
  const stripRef = useRef(null); // scrollable word list
  const chipRefs = useRef({});
  const onCompleteRef = useRef(onComplete);
  const indexRef = useRef(0);
  const signsRef = useRef(signs);
  const openRef = useRef(open);
  const keyRef = useRef(sentenceKey);

  // Everything the animation loop needs lives in one ref, so React re-renders never disturb it.
  const live = useRef({
    timeline: null,
    u: 0, //              progress through the current sign, 0..1
    duration: 1500,
    speed: 1,
    playing: false,
    resting: true,
    waiting: false, //    true once we asked React to move to the next sign
    stalled: false, //    true while waiting for more words of an open sentence
    stallT: 0, //         seconds spent waiting
    clock: 0,
    pose: clonePose(REST_POSE),
    advance: () => {},
  });

  const hasSigns = signs && signs.length > 0;
  const currentSign = hasSigns ? signs[Math.min(currentIndex, signs.length - 1)] : null;

  // Long sentences: keep the sign being played centred inside the scrollable word list
  useEffect(() => {
    const box = stripRef.current;
    const chip = chipRefs.current[currentIndex];
    if (!box || !chip) return;
    const top = chip.offsetTop - box.clientHeight / 2 + chip.offsetHeight / 2;
    box.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }, [currentIndex, signs.length]);
  const playing = externalPlaying !== false && internalPlaying && hasSigns && !finished;

  // keep refs in step with props/state
  useEffect(() => {
    onCompleteRef.current = onComplete;
  });
  indexRef.current = currentIndex;
  signsRef.current = signs;
  openRef.current = open;
  keyRef.current = sentenceKey;
  live.current.playing = playing;
  live.current.speed = playbackSpeed;
  live.current.resting = !hasSigns || finished;
  live.current.advance = () => {
    const L = live.current;
    if (L.waiting) return;
    L.waiting = true;
    const idx = indexRef.current;
    if (idx + 1 >= signsRef.current.length) {
      if (openRef.current) {
        // more words are still coming: hold here (do NOT restart), resume when they arrive
        L.stalled = true;
        L.stallT = 0;
        return;
      }
      setInternalPlaying(false);
      setFinished(true);
      onCompleteRef.current?.(keyRef.current);
    } else {
      setCurrentIndex(idx + 1);
    }
  };

  // New sentence -> start again from the first sign.
  // With a sentenceKey, words appended to the SAME sentence never restart the character.
  const resetKey = sentenceKey !== undefined ? sentenceKey : signs;
  useEffect(() => {
    setCurrentIndex(0);
    setInternalPlaying(true);
    setFinished(false);
    live.current.u = 0;
    live.current.waiting = false;
    live.current.stalled = false;
    live.current.stallT = 0;
  }, [resetKey]);

  // More signs arrived (or the sentence ended) while the character was waiting
  useEffect(() => {
    const L = live.current;
    if (!L.stalled) return;
    if (signsRef.current.length > indexRef.current + 1) {
      L.stalled = false;
      L.stallT = 0;
      setCurrentIndex(indexRef.current + 1); // the new-sign effect below clears `waiting`
    } else if (!open) {
      L.stalled = false;
      setInternalPlaying(false);
      setFinished(true);
      onCompleteRef.current?.(keyRef.current);
    }
  }, [signs.length, open]);

  // New sign -> prepare its movements
  useEffect(() => {
    const L = live.current;
    L.timeline = currentSign ? buildTimeline(currentSign) : null;
    L.duration = currentSign ? signDuration(currentSign) : 1500;
    L.u = 0;
    L.waiting = false;
  }, [currentSign]);

  // Create the character and run the animation loop
  useEffect(() => {
    const rig = createCharacter(stageRef.current, { headSrc: "/character-head.png" });
    const L = live.current;
    let raf = 0;
    let last = performance.now();

    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      L.clock += dt;

      if (L.playing && L.timeline) {
        L.u += (dt * 1000 * L.speed) / L.duration;
        if (L.u >= 1) {
          L.u = 1;
          L.advance();
        }
      }

      if (L.stalled) L.stallT += dt;
      const relaxed = L.stalled && L.stallT > 0.9; // waiting a while -> arms glide back to rest

      let target = REST_POSE;
      let offsets = null;
      if (L.timeline && !L.resting && !relaxed) {
        target = poseAt(L.timeline, L.u);
        offsets = motionOffsets(L.timeline, L.u, L.clock);
        if (!L.playing) offsets.flutter = 0; // paused: hold still
      }
      // glide towards the target so one sign flows into the next
      L.pose = lerpPose(L.pose, target, 1 - Math.exp(-dt * 9));
      rig.setPose(L.pose, offsets, L.clock);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      rig.destroy();
    };
  }, []);

  // ---- controls --------------------------------------------------------
  function goTo(index) {
    live.current.u = 0;
    live.current.waiting = false;
    setCurrentIndex(index);
    setFinished(false);
    setInternalPlaying(true);
  }
  function handlePlay() {
    if (finished || currentIndex >= signs.length - 1) {
      goTo(finished ? 0 : currentIndex);
    } else {
      setInternalPlaying(true);
    }
  }
  function handlePause() {
    setInternalPlaying(false);
  }
  function handleReplay() {
    goTo(0);
  }
  function handleSkipForward() {
    if (currentIndex < signs.length - 1) goTo(currentIndex + 1);
  }
  function handleSkipBack() {
    if (currentIndex > 0) goTo(currentIndex - 1);
  }

  return (
    <div
      className={`panel overflow-hidden transition-all duration-300 ${
        isTheater ? "fixed inset-4 z-50 flex flex-col bg-ink/95 shadow-2xl backdrop-blur-md" : ""
      }`}
    >
      {/* ---------- header bar ---------- */}
      <div className="flex flex-wrap items-center justify-between border-b border-fog bg-ink px-4 py-3 text-white dark:border-white/10">
        <div className="flex items-center gap-2.5">
          <span className="flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-0.5 text-xs font-black uppercase tracking-wider text-white">
            <Radio size={12} className={playing ? "animate-pulse" : ""} /> LIVE ISL
          </span>
          <span className="font-display text-sm font-bold tracking-tight text-white sm:text-base">Indian Sign Language Interpreter</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl bg-white/10 p-0.5 text-xs font-bold text-white" role="group" aria-label="Playback speed">
            {SPEEDS.map((s) => (
              <button
                key={s.value}
                onClick={() => setPlaybackSpeed(s.value)}
                aria-pressed={playbackSpeed === s.value}
                className={`rounded-lg px-2 py-1 transition ${playbackSpeed === s.value ? "bg-white text-ink" : "text-fog hover:text-white"}`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => setIsTheater(!isTheater)}
            aria-label={isTheater ? "Exit theater mode" : "Enter theater mode"}
            className="rounded-xl border border-white/20 p-1.5 text-fog transition hover:bg-white/10 hover:text-white"
          >
            {isTheater ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        </div>
      </div>

      {/* ---------- stage: only the character, nothing drawn over its hands ---------- */}
      <div
        className={`relative flex flex-1 items-end justify-center overflow-hidden bg-gradient-to-b from-[#eef0f4] via-[#dde1e8] to-[#bfc5cf] dark:from-[#5b606c] dark:via-[#444956] dark:to-[#2a2d36] ${
          isTheater ? "min-h-0" : "h-[420px] sm:h-[480px]"
        }`}
      >
        <div className="pointer-events-none absolute top-6 h-72 w-72 rounded-full bg-white/50 blur-3xl dark:bg-white/10" />

        <div className="absolute right-3 top-3 z-20 flex items-center gap-2 rounded-xl bg-ink/80 px-3 py-1.5 text-xs font-bold text-fog backdrop-blur-md">
          <Tv size={14} />
          <span>SIGNBRIDGE</span>
        </div>

        {/* the character */}
        <div ref={stageRef} className="relative z-10 h-full w-full max-w-[560px]" />

        {/* name of the current sign, kept to the side so it never covers the hands */}
        <div className="absolute left-3 top-3 z-20 max-w-[44%] sm:max-w-[34%]" aria-live="polite">
          {currentSign && !finished ? (
            <div className="rounded-2xl bg-ink/85 p-3 text-white shadow-lg backdrop-blur-md">
              <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-black uppercase text-ink">
                {currentSign.type === "fingerspell" ? "Fingerspell" : "ISL sign"}
              </span>
              <p className="mt-1.5 font-display text-2xl font-black leading-tight text-white">{currentSign.word}</p>
              <p className="mt-1 hidden text-[11px] leading-snug text-fog sm:block">{currentSign.signingInstructions}</p>
            </div>
          ) : (
            <div className="rounded-2xl bg-ink/70 px-3 py-2 text-white backdrop-blur-md">
              <p className="text-xs font-bold">{finished ? "Finished. Press Replay to watch again." : open ? "Listening…" : "Ready to sign"}</p>
              {!hasSigns && <p className="mt-0.5 text-[11px] text-fog">Speak or type a sentence and the character will sign it.</p>}
            </div>
          )}
        </div>
      </div>

      {/* ---------- word-by-word strip and controls ---------- */}
      <div className="border-t border-fog bg-white p-4 dark:border-white/10 dark:bg-ink">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-full bg-red-600 ${playing ? "animate-ping" : ""}`} />
            <span className="text-xs font-black uppercase tracking-wider text-ink dark:text-white">Signs in this sentence</span>
          </div>
          {hasSigns && (
            <span className="text-xs font-bold text-ink/70 dark:text-fog">
              Sign {Math.min(currentIndex + 1, signs.length)} of {signs.length}
            </span>
          )}
        </div>

        <div ref={stripRef} className="well relative flex max-h-40 min-h-16 flex-wrap content-start items-center gap-2 overflow-y-auto overscroll-contain p-3">
          {hasSigns ? (
            signs.map((item, idx) => {
              const isCurrent = idx === currentIndex && !finished;
              const isPast = idx < currentIndex || finished;
              return (
                <button
                  key={`${item.word}-${idx}`}
                  ref={(el) => {
                    if (el) chipRefs.current[idx] = el;
                    else delete chipRefs.current[idx];
                  }}
                  onClick={() => goTo(idx)}
                  className={`rounded-xl px-3 py-1.5 text-sm font-bold transition-all ${
                    isCurrent
                      ? "scale-110 bg-ink text-white shadow-lg ring-2 ring-ink/30 dark:bg-white dark:text-ink dark:ring-white/40"
                      : isPast
                      ? "bg-fog/50 text-ink/60 dark:bg-white/10 dark:text-fog/60"
                      : "bg-white text-ink hover:bg-fog dark:bg-ink-soft dark:text-white"
                  }`}
                >
                  {item.word}
                  {item.type === "fingerspell" && <span className="ml-1 text-[10px] opacity-70">abc</span>}
                </button>
              );
            })
          ) : (
            <p className="text-sm italic text-ink/50 dark:text-fog/50">
              {liveWord ? `Listening: "${liveWord}"...` : "The words of your sentence will appear here, one for each sign."}
            </p>
          )}
        </div>

        {hasSigns && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <button onClick={handleSkipBack} disabled={currentIndex === 0} aria-label="Previous sign" className="btn-secondary btn-sm !px-2.5">
                <SkipBack size={15} />
              </button>

              {playing ? (
                <button onClick={handlePause} className="btn-secondary btn-sm">
                  <Pause size={15} /> Pause
                </button>
              ) : (
                <button onClick={handlePlay} className="btn-primary btn-sm">
                  <Play size={15} /> Play
                </button>
              )}

              <button onClick={handleSkipForward} disabled={currentIndex >= signs.length - 1} aria-label="Next sign" className="btn-secondary btn-sm !px-2.5">
                <SkipForward size={15} />
              </button>

              <button onClick={handleReplay} className="btn-secondary btn-sm">
                <RotateCcw size={15} /> Replay
              </button>
            </div>

            <p className="text-xs text-ink/60 dark:text-fog/60">Click any word above to jump to that sign</p>
          </div>
        )}
      </div>
    </div>
  );
}
