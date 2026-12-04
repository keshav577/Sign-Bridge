"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Camera, CameraOff, Volume2, ArrowRight, User, CircleDot } from "lucide-react";
import ISLAvatar from "./ISLAvatar";
import { processTextToISL } from "../lib/signLanguageAI";
import { buildSentence } from "../lib/sentenceBuilder";
import { useSignCamera } from "../lib/useSignCamera";
import { useSpeechStream } from "../lib/useSpeechStream";
import { useSignQueue } from "../lib/useSignQueue";
import SignQueuePanel from "./SignQueuePanel";
import AutoScrollBox from "./AutoScrollBox";

/* =====================================================================
   LiveCommunication
   Full two-way communication bridge uniting hearing and deaf users
   simultaneously on one real-time interface.

   SECTION A: Hearing Person (Mic -> Text -> ISL Avatar)
   SECTION B: Deaf Person (Webcam -> Sign Recognition -> Text -> TTS)

   Props:
     onMessage(source, text) - callback logging conversation turns
   ===================================================================== */

export default function LiveCommunication({ onMessage }) {
  const onMessageRef = useRef(onMessage);

  // Hearing section state
  const [hearingInput, setHearingInput] = useState("");
  const [hearingTranscript, setHearingTranscript] = useState("");
  const queue = useSignQueue();
  const { appendSigns, close, enqueue, complete, skip, remove, clear, setAutoAdvance } = queue;

  // Deaf section state
  const tokensRef = useRef([]);
  const lastSpokenRef = useRef("");
  const deafTtsMutedRef = useRef(false);

  const [tokens, setTokens] = useState([]);
  const [deafSentence, setDeafSentence] = useState("");
  const [deafTtsMuted, setDeafTtsMuted] = useState(false);

  useEffect(() => {
    onMessageRef.current = onMessage;
  });

  // -------------------------------------------------------------------
  // Hearing person: microphone -> stable words -> sentence queue -> avatar
  // Each word is signed once; a new sentence waits for the current one.
  // -------------------------------------------------------------------
  const handleWords = useCallback(
    ({ key, words }) => {
      const chunk = words.join(" ");
      appendSigns(key, chunk, processTextToISL(chunk, "en-IN").signs);
    },
    [appendSigns]
  );

  const handleEnd = useCallback(
    ({ key, text }) => {
      close(key, text);
      setHearingTranscript(text);
      const res = processTextToISL(text, "en-IN");
      onMessageRef.current?.("Hearing Person", `${text} → [ISL: ${res.islGloss}]`);
    },
    [close]
  );

  const speech = useSpeechStream({ lang: "en-IN", onWords: handleWords, onEnd: handleEnd });
  const micListening = speech.listening;
  const speechInterim = speech.interim;

  function toggleMic() {
    if (micListening) speech.stop();
    else speech.start();
  }

  // typed text: a complete sentence added to the end of the queue
  function translateHearingSpeech(text) {
    if (!text.trim()) return;
    const res = processTextToISL(text, "en-IN");
    if (res.signs.length) enqueue(text.trim(), res.signs);
    onMessageRef.current?.("Hearing Person", `${text} → [ISL: ${res.islGloss}]`);
  }

  // -------------------------------------------------------------------
  // Camera + sign recognition (shared hook, same engine as the Sign Recognition page)
  // Signs trained on the Sign Recognition page are used here automatically.
  // -------------------------------------------------------------------
  const cam = useSignCamera({ mode: "words", onEvents: handleSignEvents });
  const camRunning = cam.running;
  const camLoading = cam.loading;
  const startCamera = cam.start;
  const stopCamera = cam.stop;
  const currentSign = tokens.length ? tokens[tokens.length - 1] : "";

  function handleSignEvents(events) {
    for (const ev of events) {
      if (ev.type === "sign") {
        const next = [...tokensRef.current, { text: ev.label, kind: ev.letter ? "letter" : "word", t: ev.t }];
        tokensRef.current = next;
        setTokens(next.map((t) => t.text));
      } else if (ev.type === "pause" && tokensRef.current.length) {
        const built = buildSentence(tokensRef.current);
        tokensRef.current = [];
        setTokens([]);
        const sentence = built.english;
        if (sentence) {
          lastSpokenRef.current = sentence;
          setDeafSentence(sentence);
          speakDeafSentence(sentence);
          onMessageRef.current?.("Deaf Person", sentence);
        }
      }
    }
  }

  function speakDeafSentence(text) {
    if (deafTtsMutedRef.current) {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      return;
    }
    if (!("speechSynthesis" in window) || !text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-IN";
    utterance.rate = 1.0;
    window.speechSynthesis.speak(utterance);
  }

  function toggleDeafVoice() {
    const next = !deafTtsMutedRef.current;
    deafTtsMutedRef.current = next;
    setDeafTtsMuted(next);
    if (next) {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    } else {
      speakDeafSentence("Voice enabled");
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-2">
        {/* =============================================================
            SECTION A: HEARING PERSON (Microphone -> Sign Avatar)
            ============================================================= */}
        <section className="panel flex flex-col justify-between border-2 border-ink p-5 dark:border-fog sm:p-6">
          <div>
            <div className="flex items-center justify-between border-b border-fog pb-4 dark:border-white/10">
              <div className="flex items-center gap-2">
                <span className="chip chip-speech text-xs uppercase">Mode A</span>
                <h2 className="text-xl font-black">Hearing Person</h2>
              </div>
              <button
                onClick={toggleMic}
                className={`btn-sm ${micListening ? "btn-secondary !border-red-500 text-red-600" : "btn-primary"}`}
              >
                {micListening ? <MicOff size={16} /> : <Mic size={16} />}
                {micListening ? "Stop mic" : "Start mic"}
              </button>
            </div>

            <div className="well mt-4 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-ink/70 dark:text-fog">
                Spoken Voice Input
              </p>
              <AutoScrollBox watch={speechInterim || hearingTranscript} maxHeight="max-h-40" className="mt-1">
                <p className="min-h-12 text-lg font-medium leading-snug">
                  {speechInterim || hearingTranscript || (
                    <span className="text-ink/40 dark:text-fog/40">
                      {micListening ? "Listening to your voice..." : "Press 'Start mic' or type below."}
                    </span>
                  )}
                </p>
              </AutoScrollBox>
            </div>

            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={hearingInput}
                onChange={(e) => setHearingInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && hearingInput.trim()) {
                    translateHearingSpeech(hearingInput);
                    setHearingTranscript(hearingInput);
                    setHearingInput("");
                  }
                }}
                placeholder="Or type what you want to say..."
                className="field text-sm"
              />
              <button
                onClick={() => {
                  if (hearingInput.trim()) {
                    translateHearingSpeech(hearingInput);
                    setHearingTranscript(hearingInput);
                    setHearingInput("");
                  }
                }}
                className="btn-primary btn-sm"
              >
                <ArrowRight size={16} />
              </button>
            </div>

            <div className="mt-5">
              <p className="eyebrow mb-2">Sign Output (For Deaf Person)</p>
              <ISLAvatar
                signs={queue.active?.signs || []}
                sentenceKey={queue.active?.id ?? "none"}
                open={!!queue.active?.open}
                onComplete={complete}
                isPlaying={true}
                speed={1.1}
                liveWord={speechInterim}
              />
              <div className="mt-3">
                <SignQueuePanel
                  active={queue.active}
                  queued={queue.queued}
                  played={queue.played}
                  hold={queue.hold}
                  autoAdvance={queue.autoAdvance}
                  onToggleAuto={setAutoAdvance}
                  onSkip={skip}
                  onRemove={remove}
                  onClear={clear}
                  onReplay={(sn) => enqueue(sn.text, sn.signs)}
                />
              </div>
            </div>
          </div>
        </section>

        {/* =============================================================
            SECTION B: DEAF PERSON (Webcam -> Text & Audio)
            ============================================================= */}
        <section className="panel flex flex-col justify-between border-2 border-fog p-5 dark:border-white/20 sm:p-6">
          <div>
            <div className="flex items-center justify-between border-b border-fog pb-4 dark:border-white/10">
              <div className="flex items-center gap-2">
                <span className="chip chip-sign text-xs uppercase">Mode B</span>
                <h2 className="text-xl font-black">Deaf Person</h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={toggleDeafVoice}
                  className={`btn-sm flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    deafTtsMuted
                      ? "border-red-500 bg-red-50 text-red-700 dark:border-red-700 dark:bg-red-950/40 dark:text-red-300"
                      : "border-fog bg-white text-ink dark:border-white/20 dark:bg-ink dark:text-white"
                  }`}
                  title={deafTtsMuted ? "Click to turn voice on" : "Click to silence voice (speak off)"}
                >
                  <Volume2 size={14} className={deafTtsMuted ? "opacity-40" : ""} />
                  <span>{deafTtsMuted ? "Voice: OFF" : "Voice: ON"}</span>
                </button>

                <button
                  onClick={camRunning ? stopCamera : startCamera}
                  disabled={camLoading}
                  className={`btn-sm ${camRunning ? "btn-secondary !border-red-500 text-red-600" : "btn-primary"}`}
                >
                  {camRunning ? <CameraOff size={16} /> : <Camera size={16} />}
                  {camRunning ? "Stop camera" : camLoading ? "Starting..." : "Start camera"}
                </button>
              </div>
            </div>

            <div className="relative mt-4 aspect-video overflow-hidden rounded-2xl bg-ink">
              <video
                ref={cam.videoRef}
                muted
                playsInline
                className="absolute inset-0 h-full w-full -scale-x-100 object-cover"
              />
              <canvas
                ref={cam.canvasRef}
                className="absolute inset-0 h-full w-full -scale-x-100 object-cover"
              />
              {!camRunning && (
                <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-fog">
                  {camLoading ? cam.loadingText || "Accessing webcam..." : "Press 'Start camera' to sign"}
                </div>
              )}
              {camRunning && (
                <div className="absolute bottom-3 left-3 right-3 rounded-xl bg-ink/90 px-3 py-1.5 text-center text-xs font-bold text-white shadow-soft">
                  {tokens.length ? `Signs: ${tokens.join(" ")}` : cam.live.hint}
                </div>
              )}
            </div>

            <div className="well mt-4 p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-ink/70 dark:text-fog">
                  Recognized Speech (For Hearing Person)
                </p>
                {deafSentence && (
                  <button
                    onClick={() => speakDeafSentence(deafSentence)}
                    className="flex items-center gap-1 text-xs font-bold text-ink underline dark:text-fog"
                  >
                    <Volume2 size={13} /> Replay voice
                  </button>
                )}
              </div>
              <AutoScrollBox watch={deafSentence} maxHeight="max-h-48" className="mt-2">
                <p className="min-h-16 font-display text-2xl font-bold leading-relaxed text-ink dark:text-white">
                  {deafSentence || (
                    <span className="font-sans text-base font-normal text-ink/40 dark:text-fog/40">
                      Perform signs in front of the camera. Translated speech will automatically be spoken aloud.
                    </span>
                  )}
                </p>
              </AutoScrollBox>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
