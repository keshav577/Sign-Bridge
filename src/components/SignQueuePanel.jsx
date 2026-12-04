"use client";
import { useState } from "react";
import { ListOrdered, SkipForward, Trash2, X, RotateCcw, Radio, Play, ChevronDown } from "lucide-react";

/* =====================================================================
   SignQueuePanel
   Shows the sentence being signed, the sentences waiting after it, and the
   controls: end the current sentence / play the next one, auto-play on/off,
   remove one, clear all, and sign an old sentence again.
   ===================================================================== */

export default function SignQueuePanel({
  active,
  queued,
  played,
  hold,
  autoAdvance,
  onToggleAuto,
  onSkip,
  onRemove,
  onClear,
  onReplay,
}) {
  const nothing = !active && queued.length === 0 && played.length === 0;
  // closed until the person clicks "Sentence queue"
  const [open, setOpen] = useState(false);

  return (
    <div className="panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="eyebrow flex items-center gap-1.5 text-left hover:opacity-80"
          title={open ? "Click to close" : "Click to open"}
        >
          <ListOrdered size={14} /> Sentence queue
          {!open && (active || queued.length > 0) && (
            <span className="ml-1 flex items-center gap-1 rounded-full bg-fog px-2 py-0.5 text-[10px] font-bold normal-case tracking-normal text-ink dark:bg-white/10 dark:text-fog">
              {active && <Radio size={10} className="animate-pulse text-red-600 dark:text-red-400" />}
              {active ? "signing" : ""}{active && queued.length > 0 ? " · " : ""}{queued.length > 0 ? `${queued.length} waiting` : ""}
            </span>
          )}
          <ChevronDown size={14} className={`transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
          <input type="checkbox" checked={autoAdvance} onChange={(e) => onToggleAuto(e.target.checked)} />
          Auto-play next sentence
        </label>
      </div>

      {open && (
        <>
      {nothing && (
        <p className="muted mt-3 text-sm">
          Each sentence you speak or type waits here and is signed in order, one after the other.
        </p>
      )}

      {/* now signing */}
      {active && (
        <div className="well mt-3 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-red-600 dark:text-red-400">
              <Radio size={12} className="animate-pulse" /> Now signing
              {active.open && <span className="ml-1 font-semibold normal-case text-ink/60 dark:text-fog/70">· still listening</span>}
            </span>
            <button onClick={onSkip} className="btn-secondary btn-sm" title="Stop this sentence and start the next one">
              <SkipForward size={14} /> End &amp; play next
            </button>
          </div>
          <p className="mt-2 max-h-40 overflow-y-auto overscroll-contain pr-1 text-sm font-medium leading-snug">{active.text || "…"}</p>
        </div>
      )}

      {/* manual mode: waiting for the user */}
      {!active && hold && (
        <div className="well mt-3 flex flex-wrap items-center justify-between gap-2 p-3">
          <p className="text-sm font-semibold">
            Sentence finished. {queued.length} waiting.
          </p>
          <button onClick={onSkip} className="btn-primary btn-sm">
            <Play size={14} /> Play next
          </button>
        </div>
      )}

      {/* waiting */}
      {queued.length > 0 && (
        <div className="mt-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wide text-ink/70 dark:text-fog">Up next ({queued.length})</p>
            <button onClick={onClear} className="btn-secondary btn-sm">
              <Trash2 size={13} /> Clear queue
            </button>
          </div>
          <ol className="mt-2 max-h-64 space-y-1.5 overflow-y-auto overscroll-contain pr-1">
            {queued.map((s, i) => (
              <li
                key={s.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-fog bg-white px-3 py-1.5 text-sm dark:border-white/15 dark:bg-ink-soft"
              >
                <span className="min-w-0 truncate">
                  <span className="mr-2 font-black text-ink/50 dark:text-fog/60">{i + 1}.</span>
                  {s.text || "…"}
                  {s.open && <span className="ml-1 text-xs text-ink/50 dark:text-fog/60">(listening…)</span>}
                </span>
                <button onClick={() => onRemove(s.id)} aria-label="Remove from queue" className="shrink-0 rounded-lg p-1 hover:bg-fog dark:hover:bg-white/10">
                  <X size={14} />
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* played */}
      {played.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-xs font-bold uppercase tracking-wide text-ink/70 dark:text-fog">
            Played ({played.length})
          </summary>
          <ul className="mt-2 max-h-48 space-y-1.5 overflow-y-auto overscroll-contain pr-1">
            {[...played].reverse().map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 text-sm text-ink/70 dark:text-fog/80">
                <span className="min-w-0 truncate">{s.text || "…"}</span>
                <button onClick={() => onReplay(s)} aria-label="Sign again" title="Sign again" className="shrink-0 rounded-lg p-1 hover:bg-fog dark:hover:bg-white/10">
                  <RotateCcw size={14} />
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
        </>
      )}
    </div>
  );
}
