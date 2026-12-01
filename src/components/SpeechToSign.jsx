"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Mic, MicOff, CircleAlert, Languages, ArrowRight, Radio, Volume2 } from "lucide-react";
import ISLAvatar from "./ISLAvatar";
import { processTextToISL } from "../lib/signLanguageAI";

/* =====================================================================
   SpeechToSign
   News-Channel Style Word-by-Word Speech to ISL Translation.
   Captures voice input, translates in real-time word by word, and displays
   the fictional character interpreter signing each word in sync.

   Props:
     onTranslated(resultText) - callback triggered when translation completes
   ===================================================================== */

const LANGUAGES = [
  { code: "en-IN", label: "English (India)" },
  { code: "en-US", label: "English (US)" },
  { code: "hi-IN", label: "Hindi (हिंदी)" },
];

export default function SpeechToSign({ onTranslated }) {
  const langId = useId();
  const recognitionRef = useRef(null);
  const wantListeningRef = useRef(false);
  const restartTimerRef = useRef(null);
  const onTranslatedRef = useRef(onTranslated);
  const lastProcessedTextRef = useRef("");

  const [supported, setSupported] = useState(true);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [inputText, setInputText] = useState("");
  const [lang, setLang] = useState("en-IN");
  const [error, setError] = useState("");
  const [translationResult, setTranslationResult] = useState(null);

  useEffect(() => {
    onTranslatedRef.current = onTranslated;
  });

  // Initialize SpeechRecognition
  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setSupported(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      let partial = "";
      let finalSentence = "";

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result[0].transcript;
        if (result.isFinal) {
          finalSentence += text;
        } else {
          partial += text;
        }
      }

      const activeText = (finalSentence || partial).trim();
      setInterim(partial);

      // Real-time word-by-word translation stream (news channel style!)
      if (activeText && activeText !== lastProcessedTextRef.current) {
        lastProcessedTextRef.current = activeText;
        handleTranslate(activeText, lang, false);
      }

      if (finalSentence.trim()) {
        const formatted = finalSentence.trim();
        setInputText(formatted);
        handleTranslate(formatted, lang, true);
      }
    };

    recognition.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      const messages = {
        "not-allowed": "Microphone permission was denied. Please allow microphone access in your browser.",
        "service-not-allowed": "Speech recognition service blocked. Try Google Chrome or Microsoft Edge.",
        "audio-capture": "No microphone detected. Please connect an audio input device.",
        network: "Network connection required for speech recognition.",
      };
      setError(messages[event.error] || `Speech recognition error: ${event.error}`);
      stopListening();
    };

    recognition.onend = () => {
      setInterim("");
      if (wantListeningRef.current) {
        // Only restart if the user still actively wants listening
        restartTimerRef.current = setTimeout(() => {
          if (wantListeningRef.current) {
            try {
              recognition.start();
            } catch {}
          }
        }, 200);
      } else {
        setListening(false);
      }
    };

    recognitionRef.current = recognition;

    return () => {
      stopListening();
      recognition.onend = null;
      try {
        recognition.abort();
      } catch {}
    };
  }, [lang]);

  function startListening() {
    setError("");
    if (!window.isSecureContext) {
      setError("Microphone requires HTTPS or localhost.");
      return;
    }

    // Cancel any pending restart
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }

    try {
      wantListeningRef.current = true;
      recognitionRef.current.lang = lang;
      recognitionRef.current.start();
      setListening(true);
    } catch {
      // If already started, force abort then start fresh
      try {
        recognitionRef.current?.abort();
        setTimeout(() => {
          if (wantListeningRef.current) {
            recognitionRef.current?.start();
            setListening(true);
          }
        }, 100);
      } catch {
        setError("Could not start microphone. Please try again.");
      }
    }
  }

  // BULLETPROOF MIC OFF SYSTEM
  function stopListening() {
    wantListeningRef.current = false;

    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort(); // Cuts hardware recording immediately
      } catch {}
      try {
        recognitionRef.current.stop();
      } catch {}
    }

    setListening(false);
    setInterim("");
  }

  function handleTranslate(textToTranslate, language = lang, isFinalCommit = false) {
    const text = (textToTranslate || inputText).trim();
    if (!text) return;

    try {
      const result = processTextToISL(text, language);
      setTranslationResult(result);

      if (isFinalCommit) {
        onTranslatedRef.current?.(`${result.originalText} → [ISL: ${result.islGloss}]`);
      }
    } catch (err) {
      setError("Translation failed: " + (err?.message || "Unknown error"));
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="error-box">
          <CircleAlert size={17} className="mt-0.5 shrink-0" />
          {error}
        </p>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        {/* LEFT SIDE: Speech Capture & Teleprompter Controls */}
        <section className="panel p-5 sm:p-6">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">News Voice Input</h2>
                <p className="muted text-sm">
                  Words are translated live word-by-word into Indian Sign Language.
                </p>
              </div>

              {/* Instant ON / OFF Mic Controls */}
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={startListening}
                  disabled={!supported || listening}
                  className="btn-primary"
                >
                  <Mic size={17} /> {listening ? "Mic Active" : "Start Mic"}
                </button>
                <button
                  onClick={stopListening}
                  disabled={!listening}
                  className={`btn-secondary transition-all ${
                    listening ? "border-red-500 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30" : ""
                  }`}
                >
                  <MicOff size={17} /> Turn Off Mic
                </button>
              </div>
            </div>

            {/* Language Selector */}
            <div className="mt-4 flex items-center gap-3">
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

            {/* Live speech feedback well with real-time news ticker feel */}
            <div className="well mt-4 p-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-ink/70 dark:text-fog">
                  {listening ? (
                    <>
                      <span className="live-dot bg-red-600" />
                      <span className="text-red-600 dark:text-red-400 font-extrabold">
                        ON AIR • LISTENING
                      </span>
                    </>
                  ) : (
                    <span>Microphone is OFF</span>
                  )}
                </p>
                {listening && (
                  <span className="text-xs font-semibold text-ink/60 dark:text-fog/60">
                    Live word-by-word streaming
                  </span>
                )}
              </div>

              <p className="min-h-12 text-xl font-medium leading-relaxed">
                {interim || inputText || (
                  <span className="text-ink/40 dark:text-fog/40">
                    {listening ? "Speak now — watching every word..." : "Press 'Start Mic' or type below."}
                  </span>
                )}
              </p>
            </div>

            {/* Manual text input */}
            <div className="mt-4">
              <label className="text-xs font-bold uppercase tracking-wider text-ink/70 dark:text-fog">
                Or type a sentence
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => {
                    setInputText(e.target.value);
                    if (e.target.value.trim()) {
                      handleTranslate(e.target.value, lang, false);
                    }
                  }}
                  onKeyDown={(e) => e.key === "Enter" && handleTranslate(inputText, lang, true)}
                  placeholder="e.g. What is your name and what are you doing here?"
                  className="field flex-1 text-sm sm:text-base"
                />
                <button
                  onClick={() => handleTranslate(inputText, lang, true)}
                  disabled={!inputText.trim()}
                  className="btn-primary"
                >
                  Sign <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </div>

          {/* Quick preset examples (sits right under the input, no empty gap) */}
          <div className="mt-5 border-t border-fog pt-4 dark:border-white/10">
            <p className="muted text-xs font-semibold">Try news broadcast statements:</p>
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
                  onClick={() => {
                    setInputText(example);
                    handleTranslate(example, lang, true);
                  }}
                  className="rounded-xl border border-fog bg-white px-3 py-1.5 text-xs font-medium text-ink transition hover:border-ink dark:border-white/15 dark:bg-ink-soft dark:text-fog dark:hover:border-white"
                >
                  {example}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* RIGHT SIDE: 3D Fictional Character News Interpreter */}
        <section className="space-y-4">
          <ISLAvatar
            signs={translationResult?.signs || []}
            isPlaying={true}
            speed={1}
            liveWord={interim}
          />

          {translationResult && (
            <div className="panel p-5">
              <p className="eyebrow">Sign Language Sequence (ISL)</p>
              <div className="mt-3 space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {translationResult.signs.map((s, idx) => (
                    <span
                      key={idx}
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                        s.type === "word"
                          ? "bg-ink text-white dark:bg-white dark:text-ink"
                          : "bg-fog text-ink"
                      }`}
                      title={s.signingInstructions}
                    >
                      {s.word}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
