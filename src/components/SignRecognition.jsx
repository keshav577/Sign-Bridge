"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, CameraOff, Circle, Timer, Volume2, VolumeX, Trash2, CircleAlert, Undo2, X, Sun, GraduationCap, Send } from "lucide-react";
import { useSignCamera } from "../lib/useSignCamera";
import { useSignRecording } from "../lib/useSignRecording";
import { buildSentence } from "../lib/sentenceBuilder";
import SignTrainer from "./SignTrainer";

/* =====================================================================
   SignRecognition
   Webcam -> recognised signs -> correct sentence -> spoken aloud.

   What happens, step by step:
     1. useSignCamera reads the webcam and finds your hands (MediaPipe).
     2. The recognizer only accepts a sign when your hand is HELD STILL
        and the match is clear (no guessing while your hand is moving).
     3. Every accepted sign is added to the "word chips" list.
     4. buildSentence() puts the words into a correct English / Hindi sentence.
     5. When you stop signing for ~2 seconds, the sentence is spoken.
        You can also edit it, pick another meaning, or press Speak.

   Props:
     onRecognized(text) - called each time a sentence is spoken / sent
   ===================================================================== */

const PAUSE_NOTE = "Lower your hand for 2 seconds to finish the sentence.";

export default function SignRecognition({ onRecognized }) {
  const [mode, setMode] = useState("words"); // "words" | "letters"
  const [tokens, setTokens] = useState([]);
  const [edited, setEdited] = useState(null); // text typed by the user
  const [speechLang, setSpeechLang] = useState("en-IN");
  const [ttsMuted, setTtsMuted] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [speakEach, setSpeakEach] = useState(false);
  const [showTrainer, setShowTrainer] = useState(false);
  const [spoken, setSpoken] = useState([]);
  const [notice, setNotice] = useState("");
  const [flash, setFlash] = useState(false);

  // refs so the camera loop always sees the newest values
  const tokensRef = useRef([]);
  const ttsMutedRef = useRef(false);
  const autoSpeakRef = useRef(true);
  const speakEachRef = useRef(false);
  const langRef = useRef("en-IN");
  const editedRef = useRef(null);
  const onRecognizedRef = useRef(onRecognized);
  const noticeTimerRef = useRef(null);

  useEffect(() => {
    onRecognizedRef.current = onRecognized;
  });
  useEffect(() => {
    ttsMutedRef.current = ttsMuted;
    autoSpeakRef.current = autoSpeak;
    speakEachRef.current = speakEach;
    langRef.current = speechLang;
    editedRef.current = edited;
  }, [ttsMuted, autoSpeak, speakEach, speechLang, edited]);

  const cam = useSignCamera({ mode, onEvents: handleEvents });
  // Recording lives here so the Record button can sit next to Start / Stop camera
  const rec = useSignRecording({ getModel: () => cam.modelRef.current, recognizerRef: cam.recognizerRef, running: cam.running });

  useEffect(() => {
    return () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  // the sentence for the current word chips
  const sentence = useMemo(() => buildSentence(tokens), [tokens]);
  const isHindi = speechLang === "hi-IN";
  const autoText = isHindi ? sentence.hindi : sentence.english;
  const shownText = edited !== null ? edited : autoText;

  // ---------------------------------------------------------------------
  //  Events from the recognizer
  // ---------------------------------------------------------------------
  function handleEvents(events) {
    for (const ev of events) {
      if (ev.type === "sign") {
        const token = { id: `${ev.t}-${Math.random().toString(36).slice(2, 6)}`, text: ev.label, kind: ev.letter ? "letter" : ev.kind === "motion" ? "motion" : "word", conf: ev.confidence, t: ev.t, guess: !!ev.guess };
        const next = [...tokensRef.current, token];
        tokensRef.current = next;
        setTokens(next);
        setEdited(null);
        editedRef.current = null;
        setFlash(true);
        setTimeout(() => setFlash(false), 300);
        if (speakEachRef.current && !ev.letter) speak(ev.label, langRef.current);
      } else if (ev.type === "pause") {
        if (autoSpeakRef.current && tokensRef.current.length) finishSentence();
      } else if (ev.type === "unknown-motion") {
        showNotice("That movement was not recognised. Try again, or train it in the Train panel.");
      }
    }
  }

  function showNotice(text) {
    setNotice(text);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setNotice(""), 3500);
  }

  // ---------------------------------------------------------------------
  //  Speaking
  // ---------------------------------------------------------------------
  function speak(text, lang) {
    if (!("speechSynthesis" in window) || !text) return;
    if (ttsMutedRef.current) {
      window.speechSynthesis.cancel();
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = 0.95;
    window.speechSynthesis.speak(u);
  }

  // Build the final sentence from the newest chips, speak it and send it to the transcript
  function finishSentence() {
    const list = tokensRef.current;
    if (!list.length) return;
    const built = buildSentence(list);
    const lang = langRef.current;
    const auto = lang === "hi-IN" ? built.hindi : built.english;
    const text = editedRef.current !== null && editedRef.current.trim() ? editedRef.current.trim() : auto;
    if (!text) return;
    speak(text, lang);
    setSpoken((old) => [{ id: Date.now(), text, time: new Date().toLocaleTimeString() }, ...old.slice(0, 19)]);
    onRecognizedRef.current?.(text);
    clearTokens();
  }

  function clearTokens() {
    tokensRef.current = [];
    setTokens([]);
    setEdited(null);
    editedRef.current = null;
  }

  function removeToken(id) {
    const next = tokensRef.current.filter((t) => t.id !== id);
    tokensRef.current = next;
    setTokens(next);
    setEdited(null);
  }

  function undoLast() {
    const next = tokensRef.current.slice(0, -1);
    tokensRef.current = next;
    setTokens(next);
    setEdited(null);
  }

  // "Did you mean WATER?" - replace the fingerspelled letters by the suggested word
  function applySuggestion(from, to) {
    const list = tokensRef.current;
    const letters = list.map((t) => (t.kind === "letter" ? t.text : "|")).join("");
    const idx = letters.indexOf(from);
    if (idx < 0) return;
    const next = [...list.slice(0, idx), { id: `s-${Date.now()}`, text: to, kind: "word", conf: 1, t: list[idx].t }, ...list.slice(idx + from.length)];
    tokensRef.current = next;
    setTokens(next);
    setEdited(null);
  }

  function toggleVoice() {
    const next = !ttsMuted;
    ttsMutedRef.current = next;
    setTtsMuted(next);
    if (next && "speechSynthesis" in window) window.speechSynthesis.cancel();
  }

  // Top Record button: needs a sign name from the Train panel, so open it if the name is missing
  function handleRecordClick() {
    if (!rec.label) setShowTrainer(true);
    rec.startRecording();
  }

  const live = cam.live;
  const dark = live.brightness !== null && live.brightness < 55;
  const trainedCount = cam.modelRef.current ? cam.modelRef.current.getSummary().length : 0;
  const progressPct = Math.round((live.holdProgress || 0) * 100);

  return (
    <div className="space-y-6">
      {cam.error && (
        <p role="alert" className="error-box">
          <CircleAlert size={17} className="mt-0.5 shrink-0" />
          {cam.error}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* ===================== LEFT: camera ===================== */}
        <section className="panel p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">Sign Recognition Camera</h2>
              <p className="muted text-sm">Hold each sign still for about half a second.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={cam.start} disabled={cam.running || cam.loading} className="btn-primary">
                <Camera size={17} /> {cam.loading ? "Starting..." : "Start Camera"}
              </button>
              <button onClick={cam.stop} disabled={!cam.running && !cam.loading} className="btn-secondary">
                <CameraOff size={17} /> Stop
              </button>
              <button onClick={handleRecordClick} disabled={!cam.running || rec.busy} className="btn-primary" title="Record a training sample for the sign named in the Train panel">
                <Circle size={16} /> {rec.busy ? "Recording..." : "Record"}
              </button>
            </div>
          </div>

          {/* one small line: record timer / status */}
          {rec.busy && (
            <div className="mt-2 flex items-center justify-end gap-2 text-xs font-semibold text-ink/70 dark:text-fog" role="status" aria-live="polite">
              <Timer size={13} className="shrink-0" />
              <span className="whitespace-nowrap">
                {rec.countdown > 0 ? `Starting in ${rec.countdown}s` : `Recording "${rec.label}" · ${(rec.remaining ?? 0).toFixed(1)}s left`}
              </span>
              {rec.recording && rec.kind === "motion" && (
                <button onClick={rec.stopRecording} className="underline">
                  Finish
                </button>
              )}
              <button onClick={() => rec.cancelAll()} className="underline">
                Cancel
              </button>
            </div>
          )}
          {!rec.busy && !showTrainer && rec.message && (
            <p role="status" className={`mt-2 text-right text-xs font-semibold ${rec.messageType === "error" ? "text-red-700 dark:text-red-300" : "text-ink/70 dark:text-fog"}`}>
              {rec.message}
            </p>
          )}

          <div className={`relative mt-4 aspect-video overflow-hidden rounded-2xl bg-ink transition-all ${flash ? "ring-4 ring-yellow-400" : ""}`}>
            <video ref={cam.videoRef} muted playsInline className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
            <canvas ref={cam.canvasRef} className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />

            {!cam.running && (
              <div className="absolute inset-0 flex items-center justify-center bg-ink/85 p-4 text-center text-sm text-fog">
                {cam.loading ? cam.loadingText : "Webcam preview will appear here"}
              </div>
            )}

            {cam.running && (
              <>
                <div className="absolute left-3 top-3 flex items-center gap-2 rounded-xl bg-ink/80 px-3 py-1.5 text-xs font-bold text-white backdrop-blur">
                  <span className="live-dot" /> {live.handCount === 2 ? "2 hands" : live.handCount === 1 ? "1 hand" : "No hand"}
                </div>
                {live.hint && (
                  <div className="absolute bottom-3 left-3 right-3 rounded-xl bg-ink/85 px-3 py-2 text-center text-sm font-bold text-white backdrop-blur" aria-live="polite">
                    {live.hint}
                  </div>
                )}
              </>
            )}
          </div>

          {dark && (
            <p className="warn-box mt-3 flex items-center gap-2">
              <Sun size={16} /> The picture is dark. Add more light in front of you for better recognition.
            </p>
          )}

          {/* hold progress */}
          <div className="well mt-4 p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-ink/70 dark:text-fog">Seeing now</p>
                <p className="truncate font-display text-3xl font-black text-ink dark:text-white">
                  {live.candidate ? live.candidate.label : cam.running ? (live.closest ? `${live.closest.label}?` : "...") : "Camera off"}
                </p>
              </div>
              {live.candidate && (
                <div className="text-right">
                  <p className="text-xs font-bold uppercase tracking-wider text-ink/70 dark:text-fog">Match</p>
                  <p className="text-lg font-extrabold">{Math.round(live.candidate.confidence * 100)}%</p>
                </div>
              )}
            </div>
            <div className="mt-3 h-3 overflow-hidden rounded-full bg-fog/60 dark:bg-white/10" role="progressbar" aria-label="Hold progress" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full bg-ink transition-all duration-100 dark:bg-white" style={{ width: `${progressPct}%` }} />
            </div>
            <p className="mt-1 text-xs text-ink/60 dark:text-fog/70">When the bar is full, the sign is added.</p>
          </div>

          {notice && (
            <p role="status" className="warn-box mt-3">
              {notice}
            </p>
          )}

          <div className="mt-4 rounded-2xl bg-fog/30 p-3.5 text-xs dark:bg-white/5">
            <p className="font-bold uppercase tracking-wider text-ink/70 dark:text-fog">How to get correct results</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-ink/80 dark:text-fog">
              <li>Show one sign, hold it still, then move on to the next.</li>
              <li>To repeat a sign, lower or move your hand a little first.</li>
              <li>Train your own signs in the Train panel below. It makes recognition much more accurate.</li>
            </ul>
          </div>
        </section>

        {/* ===================== RIGHT: sentence output ===================== */}
        <section className="panel flex flex-col p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">Sentence &amp; Speech</h2>
              <p className="muted text-sm">{PAUSE_NOTE}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={toggleVoice}
                className={`btn-sm flex items-center gap-2 rounded-xl border-2 px-3.5 py-2 font-bold transition-all ${
                  ttsMuted ? "border-red-500 bg-red-50 text-red-700 dark:border-red-700 dark:bg-red-950/50 dark:text-red-200" : "border-ink bg-ink text-white dark:border-white dark:bg-white dark:text-ink"
                }`}
              >
                {ttsMuted ? <VolumeX size={17} /> : <Volume2 size={17} />}
                <span>{ttsMuted ? "Voice: OFF" : "Voice: ON"}</span>
              </button>
            </div>
          </div>

          {/* mode + language */}
          <div className="mt-4 grid grid-cols-2 gap-2 text-xs font-bold">
            {[
              ["words", "⭐ Word signs", "Whole words and trained movements"],
              ["letters", "🔤 Letters", "Fingerspell names and new words"],
            ].map(([key, title, desc]) => (
              <button
                key={key}
                onClick={() => setMode(key)}
                aria-pressed={mode === key}
                className={`rounded-xl px-4 py-2.5 text-center transition ${mode === key ? "bg-ink text-white shadow-md dark:bg-white dark:text-ink" : "bg-fog/40 text-ink hover:bg-fog dark:bg-ink dark:text-fog"}`}
              >
                {title}
                <span className="mt-0.5 block text-[11px] font-normal opacity-80">{desc}</span>
              </button>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-b border-fog pb-3 dark:border-white/10">
            <label htmlFor="lang" className="text-xs font-bold uppercase text-ink/70 dark:text-fog">
              Speak in:
            </label>
            <select id="lang" value={speechLang} onChange={(e) => setSpeechLang(e.target.value)} className="field !w-auto !py-1 text-xs">
              <option value="en-IN">English (India)</option>
              <option value="en-US">English (US)</option>
              <option value="hi-IN">Hindi (हिंदी)</option>
            </select>
          </div>

          {/* word chips */}
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-bold uppercase text-ink/70 dark:text-fog">Signs recognised ({tokens.length})</p>
              <div className="flex gap-1">
                <button onClick={undoLast} disabled={!tokens.length} className="rounded-lg p-1.5 hover:bg-fog/50 disabled:opacity-30 dark:hover:bg-white/10" aria-label="Remove last sign" title="Remove last sign">
                  <Undo2 size={16} />
                </button>
                <button onClick={clearTokens} disabled={!tokens.length} className="rounded-lg p-1.5 hover:bg-fog/50 disabled:opacity-30 dark:hover:bg-white/10" aria-label="Clear signs" title="Clear">
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
            <div className="well flex min-h-16 flex-wrap items-center gap-2 p-3">
              {tokens.length ? (
                tokens.map((t) => (
                  <span key={t.id} title={t.guess ? "Best guess: the camera was not fully sure. Remove it if it is wrong." : undefined} className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold shadow-sm ${t.guess ? "border-2 border-dashed border-ink bg-transparent text-ink dark:border-white dark:text-white" : "bg-ink text-white dark:bg-white dark:text-ink"}`}>
                    {t.text}
                    {t.guess ? "?" : ""}
                    <button onClick={() => removeToken(t.id)} aria-label={`Remove ${t.text}`} className="rounded-full opacity-70 hover:opacity-100">
                      <X size={13} />
                    </button>
                  </span>
                ))
              ) : (
                <p className="text-xs italic text-ink/40 dark:text-fog/40">Recognised signs will collect here.</p>
              )}
            </div>
            {sentence.suggestions.length > 0 && (
              <p className="mt-2 text-xs">
                Did you mean{" "}
                {sentence.suggestions.map((s) => (
                  <button key={s.from} onClick={() => applySuggestion(s.from, s.to)} className="mx-1 rounded-lg border border-ink px-2 py-0.5 font-bold hover:bg-ink hover:text-white dark:border-white dark:hover:bg-white dark:hover:text-ink">
                    {s.to}
                  </button>
                ))}
                instead of {sentence.suggestions.map((s) => s.from).join(", ")}?
              </p>
            )}
          </div>

          {/* the sentence */}
          <div className="well mt-4 p-4">
            <div className="flex items-center justify-between">
              <label htmlFor="sentence" className="text-xs font-bold uppercase tracking-wider text-ink/70 dark:text-fog">
                Sentence (you can edit it)
              </label>
              {tokens.length > 0 && (
                <span className="rounded-lg bg-fog/60 px-2 py-0.5 text-[11px] font-bold dark:bg-white/10" title="How sure the sentence builder is">
                  {Math.round(sentence.confidence * 100)}% sure{isHindi && sentence.approx ? " · Hindi is approximate" : ""}
                </span>
              )}
            </div>
            <textarea
              id="sentence"
              value={shownText}
              onChange={(e) => {
                setEdited(e.target.value);
                editedRef.current = e.target.value;
              }}
              rows={2}
              placeholder="The sentence will appear here..."
              className="field mt-2 resize-none font-display text-xl font-bold"
            />
            {sentence.alternatives.length > 0 && edited === null && (
              <div className="mt-2">
                <p className="text-xs text-ink/70 dark:text-fog">Could also mean:</p>
                <div className="mt-1 flex flex-wrap gap-2">
                  {sentence.alternatives.map((a) => (
                    <button
                      key={a.english}
                      onClick={() => setEdited(isHindi ? a.hindi : a.english)}
                      className="rounded-xl border border-fog px-3 py-1 text-xs font-semibold hover:border-ink dark:border-white/20 dark:hover:border-white"
                    >
                      {isHindi ? a.hindi : a.english}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={finishSentence} disabled={!shownText.trim()} className="btn-primary btn-sm">
                <Send size={15} /> Speak sentence
              </button>
              <button onClick={() => speak(shownText, speechLang)} disabled={ttsMuted || !shownText.trim()} className="btn-secondary btn-sm">
                <Volume2 size={15} /> Preview voice
              </button>
            </div>
          </div>

          {/* settings */}
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" className="h-4 w-4" checked={autoSpeak} onChange={(e) => setAutoSpeak(e.target.checked)} />
              Speak automatically when I stop signing
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" className="h-4 w-4" checked={speakEach} onChange={(e) => setSpeakEach(e.target.checked)} />
              Say each word as it is recognised
            </label>
          </div>

          {/* spoken history */}
          {spoken.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-xs font-bold uppercase text-ink/70 dark:text-fog">Spoken sentences</p>
              <ul className="well max-h-40 space-y-1 overflow-y-auto p-3 text-sm">
                {spoken.map((s) => (
                  <li key={s.id} className="flex items-start justify-between gap-2">
                    <span>{s.text}</span>
                    <button onClick={() => speak(s.text, speechLang)} disabled={ttsMuted} aria-label="Speak again" className="shrink-0 rounded-lg p-1 hover:bg-fog/50 disabled:opacity-30 dark:hover:bg-white/10">
                      <Volume2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* ===================== TRAINING ===================== */}
      <div>
        <button onClick={() => setShowTrainer((v) => !v)} aria-expanded={showTrainer} className="btn-secondary">
          <GraduationCap size={17} /> {showTrainer ? "Hide training panel" : `Train your signs (${trainedCount} trained) - improves accuracy`}
        </button>
      </div>
      {showTrainer && <SignTrainer model={cam.modelRef.current} rec={rec} running={cam.running} modelVersion={cam.modelVersion} />}
    </div>
  );
}