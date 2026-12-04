"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Mic, MicOff, CircleAlert, ArrowRight } from "lucide-react";
import ISLAvatar from "./ISLAvatar";
import SignQueuePanel from "./SignQueuePanel";
import AutoScrollBox from "./AutoScrollBox";
import { processTextToISL } from "../lib/signLanguageAI";
import { useSpeechStream } from "../lib/useSpeechStream";
import { useSignQueue } from "../lib/useSignQueue";

/* =====================================================================
   SpeechToSign
   Speech (or typed text) -> Indian Sign Language, signed by the character.

   How it works now
     microphone -> useSpeechStream   each word is sent ONCE, as soon as it is stable
                -> useSignQueue      every spoken/typed sentence is one queue item
                -> ISLAvatar         signs the first item; new words of that same sentence
                                     are added to it without restarting; the next sentence
                                     waits its turn (or press "End & play next").

   Props:
     onTranslated(resultText) - called when a sentence has been fully heard/typed
   ===================================================================== */

const LANGUAGES = [
  { code: "en-IN", label: "English (India)" },
  { code: "en-US", label: "English (US)" },
  { code: "hi-IN", label: "Hindi (हिंदी)" },
];

export default function SpeechToSign({ onTranslated }) {
  const langId = useId();
  const onTranslatedRef = useRef(onTranslated);
  const langRef = useRef("en-IN");
  const baseRef = useRef(""); // text already in the box before the sentence being spoken

  const [lang, setLang] = useState("en-IN");
  const [inputText, setInputText] = useState("");
  const [heard, setHeard] = useState("");
  const [notice, setNotice] = useState("");

  const queue = useSignQueue();
  const { enqueue, complete, skip, remove, clear, setAutoAdvance } = queue;

  useEffect(() => {
    onTranslatedRef.current = onTranslated;
    langRef.current = lang;
  });

  // A spoken sentence is finished: put it in the sentence box so it can be edited.
  // Nothing is signed until the user presses Sign / Enter.
  const handleEnd = useCallback(({ text }) => {
    baseRef.current = `${baseRef.current} ${text}`.trim();
    setInputText(baseRef.current);
    setHeard(text);
  }, []);

  const speech = useSpeechStream({ lang, onEnd: handleEnd });
  const { supported, listening, interim, error, start, stop } = speech;

  // While speaking, show the words in the sentence box as they come in
  useEffect(() => {
    if (!interim) return;
    setInputText(`${baseRef.current} ${interim}`.trim());
  }, [interim]);

  // Typed text / presets: always a complete sentence, added to the end of the queue
  function submitText(text) {
    const t = (text || "").trim();
    if (!t) return;
    const res = processTextToISL(t, lang);
    if (!res.signs.length) {
      setNotice("No signs found for that text.");
      return;
    }
    setNotice("");
    enqueue(t, res.signs);
    setHeard(t);
    setInputText("");
    baseRef.current = "";
    onTranslatedRef.current?.(t); // history keeps the normal sentence only
  }

  function replay(sentence) {
    enqueue(sentence.text, sentence.signs);
  }

  return (
    <div className="space-y-6">
      {(error || notice) && (
        <p role="alert" className="error-box">
          <CircleAlert size={17} className="mt-0.5 shrink-0" />
          {error || notice}
        </p>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        {/* LEFT SIDE: speech capture */}
        <section className="panel p-5 sm:p-6">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">News Voice Input</h2>
                <p className="muted text-sm">
                  Your spoken words appear in the sentence box. Edit them if needed, then press Sign. Each sentence waits in the queue until the one before it is done.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button onClick={start} disabled={!supported || listening} className="btn-primary">
                  <Mic size={17} /> {listening ? "Mic Active" : "Start Mic"}
                </button>
                <button
                  onClick={stop}
                  disabled={!listening}
                  className={`btn-secondary transition-all ${
                    listening ? "border-red-500 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30" : ""
                  }`}
                >
                  <MicOff size={17} /> Turn Off Mic
                </button>
              </div>
            </div>

            {/* Language */}
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
              <div className="flex items-center gap-3">
                <label htmlFor={langId} className="muted text-sm font-semibold">
                  Language
                </label>
                <select
                  id={langId}
                  value={lang}
                  onChange={(e) => setLang(e.target.value)}
                  disabled={listening}
                  className="field !w-auto !py-1.5 text-sm"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>

            </div>

            {/* Live speech feedback */}
            <div className="well mt-4 p-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-ink/70 dark:text-fog">
                  {listening ? (
                    <>
                      <span className="live-dot bg-red-600" />
                      <span className="font-extrabold text-red-600 dark:text-red-400">ON AIR • LISTENING</span>
                    </>
                  ) : (
                    <span>Microphone is OFF</span>
                  )}
                </p>
              </div>

              <AutoScrollBox watch={interim || heard} maxHeight="max-h-56">
                <p className="min-h-12 text-xl font-medium leading-relaxed">
                  {interim || heard || (
                    <span className="text-ink/40 dark:text-fog/40">
                      {listening ? "Speak now — watching every word..." : "Press 'Start Mic' or type below."}
                    </span>
                  )}
                </p>
              </AutoScrollBox>
            </div>

            {/* Manual text input: nothing is signed until you press Enter / Sign */}
            <div className="mt-4">
              <label className="text-xs font-bold uppercase tracking-wider text-ink/70 dark:text-fog">
                Your sentence (spoken words appear here, edit them, then press Sign)
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => {
                    setInputText(e.target.value);
                    baseRef.current = e.target.value.trim(); // your edits are kept when more speech arrives
                  }}
                  onKeyDown={(e) => e.key === "Enter" && submitText(inputText)}
                  placeholder="e.g. What is your name and what are you doing here?"
                  className="field flex-1 text-sm sm:text-base"
                />
                <button onClick={() => submitText(inputText)} disabled={!inputText.trim()} className="btn-primary">
                  Sign <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </div>

          <div className="mt-5 border-t border-fog pt-4 dark:border-white/10">
            <p className="muted text-xs font-semibold">Try news broadcast statements (each one joins the queue):</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {[
                "Good morning everyone",
                "What is your name?",
                "I am here to meet my teacher",
                "Please open your book to page twelve",
                "Today the weather is very good",
                "Thank you for watching the news",
              ].map((example) => (
                <button
                  key={example}
                  onClick={() => submitText(example)}
                  className="rounded-xl border border-fog bg-white px-3 py-1.5 text-xs font-medium text-ink transition hover:border-ink dark:border-white/15 dark:bg-ink-soft dark:text-fog dark:hover:border-white"
                >
                  {example}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* RIGHT SIDE: character + queue */}
        <section className="space-y-4">
          <ISLAvatar
            signs={queue.active?.signs || []}
            sentenceKey={queue.active?.id ?? "none"}
            open={!!queue.active?.open}
            onComplete={complete}
            isPlaying={true}
            speed={1}
            liveWord={interim}
          />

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
            onReplay={replay}
          />
        </section>
      </div>
    </div>
  );
}
