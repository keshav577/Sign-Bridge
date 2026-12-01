"use client";
import { useEffect, useRef, useState } from "react";
import { Circle, Square, Trash2, Undo2, Download, Upload, ShieldCheck, CircleAlert, CircleCheck } from "lucide-react";
import { normalizeLabel, labelType, STATIC_MIN_SAMPLES, MOTION_MIN_SEQS, NEEDS_TRAINING_LETTERS } from "../lib/signClassifier";
import { getTrainableWords } from "../lib/islLexicon";

/* =====================================================================
   SignTrainer
   Lets the user TEACH the camera their own signs. This is what makes
   recognition accurate: the app learns from YOUR hands, YOUR camera and
   YOUR lighting.

   How it works (simple version):
     1. Type the name of the sign (a word like "WATER" or a letter like "A").
     2. Choose "Still sign" (hold the hand shape) or "Moving sign" (do the movement).
     3. Press Record, wait for 3-2-1, then show the sign.
     4. Repeat 3 times, a little closer / further / tilted each time.
     5. Press "Check accuracy" to see if any two signs look too similar.

   Props:
     model          the shared SignModel (saved in this browser)
     recognizerRef  ref to the SignRecognizer that is reading the camera
     running        true when the camera is on
     modelVersion   a number that changes when the model changes (to re-draw)
   ===================================================================== */

export default function SignTrainer({ model, recognizerRef, running, modelVersion }) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState("static"); // "static" or "motion"
  const [countdown, setCountdown] = useState(0);
  const [recording, setRecording] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("info"); // "info" | "ok" | "error"
  const [report, setReport] = useState(null);
  const timerRef = useRef(null);
  const fileRef = useRef(null);

  const words = getTrainableWords();
  const label = normalizeLabel(name);
  const isLetter = labelType(label) === "letter";
  const summary = model ? model.getSummary() : [];
  const current = summary.find((s) => s.label === label);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      recognizerRef?.current?.cancelCapture();
    };
  }, [recognizerRef]);

  function say(text, type = "info") {
    setMessage(text);
    setMessageType(type);
  }

  function startRecording() {
    if (!running) return say("Start the camera first.", "error");
    if (!label) return say("Type the name of the sign first.", "error");
    if (kind === "motion" && isLetter) return say("Single letters are still signs. Choose 'Still sign'.", "error");
    setReport(null);
    setCountdown(3);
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
    tick(3);
  }

  function beginCapture() {
    const rec = recognizerRef?.current;
    if (!rec) return say("Camera is not ready yet.", "error");
    setRecording(true);
    setProgress(0);
    say(kind === "static" ? "Hold the sign still..." : "Do the movement now...", "info");
    rec.beginCapture({
      kind,
      onProgress: (p) => setProgress(p),
      onDone: ({ frames, timedOut }) => {
        setRecording(false);
        setProgress(0);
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

  function stopRecording() {
    recognizerRef?.current?.finishCapture();
  }

  function cancelAll() {
    if (timerRef.current) clearTimeout(timerRef.current);
    recognizerRef?.current?.cancelCapture();
    setCountdown(0);
    setRecording(false);
    setProgress(0);
    say("Cancelled.", "info");
  }

  function checkAccuracy() {
    setReport(model.evaluate());
  }

  function removeSign(l) {
    model.removeSign(l);
    model.save();
    setReport(null);
  }

  function undoLast(l) {
    model.removeLastRecording(l);
    model.save();
    setReport(null);
  }

  function exportModel() {
    const blob = new Blob([JSON.stringify(model.toJSON())], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `signbridge-training-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function importModel(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const res = model.loadJSON(JSON.parse(reader.result));
        if (res.ok) {
          model.save();
          say("Training file loaded.", "ok");
        } else say(res.error, "error");
      } catch {
        say("That file is not a SignBridge training file.", "error");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  function clearAll() {
    if (!window.confirm("Delete ALL trained signs from this browser?")) return;
    model.clearAll();
    model.save();
    setReport(null);
  }

  const busy = countdown > 0 || recording;

  return (
    <section className="panel p-5 sm:p-6" aria-label="Train your signs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Train your signs</h2>
          <p className="muted text-sm">
            Teach the camera your own signs. The more clearly you train, the fewer mistakes it makes.
          </p>
        </div>
        <span className="chip chip-sign">{summary.length} sign{summary.length === 1 ? "" : "s"} trained</span>
      </div>

      {/* ---------- Step 1: choose the sign ---------- */}
      <div className="well mt-4 grid gap-3 p-4 md:grid-cols-[1fr_auto]">
        <div>
          <label htmlFor="sign-name" className="text-xs font-bold uppercase tracking-wider text-ink/70 dark:text-fog">
            1. Sign name (word or letter)
          </label>
          <input
            id="sign-name"
            list="sign-words"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. WATER, TEACHER, A"
            className="field mt-1"
            disabled={busy}
          />
          <datalist id="sign-words">
            {words.map((w) => (
              <option key={w} value={w} />
            ))}
          </datalist>
          <p className="mt-1 text-xs text-ink/60 dark:text-fog/70">
            Pick a word from the list so the sentence builder knows its meaning. {label && (isLetter ? "This is a letter." : "This is a word.")}
          </p>
        </div>
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-ink/70 dark:text-fog">2. Type of sign</p>
          <div className="mt-1 flex gap-2">
            <button type="button" className="toggle" aria-pressed={kind === "static"} onClick={() => setKind("static")} disabled={busy}>
              Still sign
            </button>
            <button type="button" className="toggle" aria-pressed={kind === "motion"} onClick={() => setKind("motion")} disabled={busy}>
              Moving sign
            </button>
          </div>
          <p className="mt-1 max-w-xs text-xs text-ink/60 dark:text-fog/70">
            {kind === "static" ? "Hold one hand shape still (like the letter B)." : "Do a movement (like waving or a circle). Record it at least 5 times."}
          </p>
        </div>
      </div>

      {/* ---------- Step 2: record ---------- */}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {!busy && (
          <button onClick={startRecording} disabled={!running} className="btn-primary">
            <Circle size={16} /> 3. Record
          </button>
        )}
        {countdown > 0 && (
          <span className="font-display text-4xl font-black" aria-live="assertive">
            {countdown}
          </span>
        )}
        {recording && kind === "motion" && (
          <button onClick={stopRecording} className="btn-secondary">
            <Square size={16} /> Stop
          </button>
        )}
        {busy && (
          <button onClick={cancelAll} className="btn-secondary btn-sm">
            Cancel
          </button>
        )}
        {recording && (
          <div className="h-3 min-w-40 flex-1 overflow-hidden rounded-full bg-fog/60 dark:bg-white/10" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-ink transition-all dark:bg-white" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        )}
        {!running && <span className="text-sm text-ink/60 dark:text-fog/70">Start the camera to record.</span>}
      </div>

      {message && (
        <p
          role="status"
          className={`mt-3 flex items-start gap-2 rounded-2xl p-3 text-sm ${
            messageType === "error" ? "bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-200" : messageType === "ok" ? "bg-fog/40 text-ink dark:bg-white/10 dark:text-fog" : "bg-fog/20 text-ink dark:bg-white/5 dark:text-fog"
          }`}
        >
          {messageType === "error" ? <CircleAlert size={16} className="mt-0.5 shrink-0" /> : <CircleCheck size={16} className="mt-0.5 shrink-0" />}
          {message}
        </p>
      )}
      {current && !current.ready && (
        <p className="mt-2 text-xs text-ink/70 dark:text-fog">
          "{current.label}" needs {current.kind === "static" ? `${STATIC_MIN_SAMPLES} poses` : `${MOTION_MIN_SEQS} recordings`} before it is used (now {current.count}).
        </p>
      )}

      {/* ---------- Tips ---------- */}
      <details className="mt-4 rounded-2xl bg-fog/20 p-3 text-sm dark:bg-white/5">
        <summary className="cursor-pointer font-bold">Tips for the best accuracy</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-ink/80 dark:text-fog">
          <li>Use a bright room with the light in front of you, not behind you.</li>
          <li>Keep one clear colour behind your hand (a plain wall is best).</li>
          <li>Record each sign 3 times: slightly closer, slightly further, slightly tilted.</li>
          <li>Keep the other hand out of the picture for one-hand signs.</li>
          <li>Make different signs look clearly different. The accuracy check tells you when two signs are too similar.</li>
          <li>Letters that need training because they look alike: {NEEDS_TRAINING_LETTERS.filter((l) => /[A-Z]/.test(l)).join(" ")}.</li>
        </ul>
      </details>

      {/* ---------- Saved signs ---------- */}
      <div className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-wider text-ink/70 dark:text-fog">Your trained signs</p>
          <div className="flex flex-wrap gap-2">
            <button onClick={checkAccuracy} disabled={!summary.length} className="btn-secondary btn-sm">
              <ShieldCheck size={15} /> Check accuracy
            </button>
            <button onClick={exportModel} disabled={!summary.length} className="btn-secondary btn-sm">
              <Download size={15} /> Export
            </button>
            <button onClick={() => fileRef.current?.click()} className="btn-secondary btn-sm">
              <Upload size={15} /> Import
            </button>
            <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={importModel} />
          </div>
        </div>

        <div className="well mt-2 max-h-64 overflow-y-auto p-3">
          {summary.length === 0 ? (
            <p className="text-sm italic text-ink/50 dark:text-fog/50">Nothing trained yet. Only the built-in starter signs are active.</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {summary.map((s) => (
                <li key={s.label} className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-sm shadow-sm dark:bg-ink-soft">
                  <div className="min-w-0">
                    <p className="truncate font-bold">{s.label}</p>
                    <p className="text-xs text-ink/60 dark:text-fog/70">
                      {s.kind === "static" ? "Still" : "Moving"} · {s.recordings} recording{s.recordings === 1 ? "" : "s"} ·{" "}
                      {s.ready ? "ready" : <span className="font-semibold text-red-700 dark:text-red-300">needs more</span>}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button onClick={() => undoLast(s.label)} aria-label={`Remove the last recording of ${s.label}`} title="Remove last recording" className="rounded-lg p-1.5 hover:bg-fog/50 dark:hover:bg-white/10">
                      <Undo2 size={15} />
                    </button>
                    <button onClick={() => removeSign(s.label)} aria-label={`Delete ${s.label}`} title="Delete sign" className="rounded-lg p-1.5 hover:bg-fog/50 dark:hover:bg-white/10">
                      <Trash2 size={15} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        {summary.length > 0 && (
          <button onClick={clearAll} className="mt-2 text-xs font-bold underline">
            Delete all training
          </button>
        )}
      </div>

      {/* ---------- Accuracy report ---------- */}
      {report && (
        <div className="well mt-4 p-4" aria-live="polite">
          <p className="text-sm font-bold">
            Accuracy test: {report.overall === null ? "record each sign at least twice to test it" : `${Math.round(report.overall * 100)}% correct`}
          </p>
          <ul className="mt-2 flex flex-wrap gap-2 text-xs">
            {report.perSign.map((p) => (
              <li key={p.label} className="rounded-lg bg-white px-2 py-1 font-semibold dark:bg-ink-soft" title={p.note || ""}>
                {p.label}: {p.accuracy === null ? "?" : `${Math.round(p.accuracy * 100)}%`}
              </li>
            ))}
          </ul>
          {report.warnings.length > 0 ? (
            <ul className="mt-3 space-y-1.5">
              {report.warnings.map((w) => (
                <li key={w} className="warn-box">
                  {w}
                </li>
              ))}
            </ul>
          ) : (
            report.overall !== null && <p className="mt-2 text-sm">No signs look too similar. 👍</p>
          )}
        </div>
      )}

      {/* ---------- Settings ---------- */}
      {model && (
        <div className="mt-5 grid gap-3 border-t border-fog pt-4 dark:border-white/10 sm:grid-cols-2">
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4"
              checked={!model.settings.useBuiltIn}
              onChange={(e) => {
                model.setSettings({ useBuiltIn: !e.target.checked });
                model.save();
              }}
            />
            <span>
              <strong>Use only my trained signs</strong>
              <span className="block text-xs text-ink/60 dark:text-fog/70">Most accurate once you have trained your signs. Turns off the built-in starter signs.</span>
            </span>
          </label>
          <label className="text-sm">
            <strong>Strictness</strong>
            <span className="block text-xs text-ink/60 dark:text-fog/70">Left = fewer wrong guesses. Right = recognises more easily.</span>
            <input
              type="range"
              min="0.7"
              max="1.4"
              step="0.05"
              value={model.settings.sensitivity}
              onChange={(e) => {
                model.setSettings({ sensitivity: parseFloat(e.target.value) });
                model.save();
              }}
              className="mt-1 w-full"
              aria-label="Recognition strictness"
            />
          </label>
        </div>
      )}
      <span className="hidden">{modelVersion}</span>
    </section>
  );
}
