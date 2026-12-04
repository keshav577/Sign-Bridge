"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Trash2, Eye, EyeOff, Download, Search, CircleAlert } from "lucide-react";
import Sidebar from "../../components/Sidebar";
import { CaptionItem, downloadTextFile, transcriptToText } from "../../components/CaptionBox";
import { fetchHistory, deleteSession, migrateLocalHistory, handleAuthError } from "../../lib/historyClient";

export default function HistoryPage() {
  const [sessions, setSessions] = useState([]);
  const [openId, setOpenId] = useState(null); // which transcript is expanded
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [note, setNote] = useState("");
  const requestRef = useRef(0);
  const migratedRef = useRef(false);

  // Load the logged-in user's transcripts from MongoDB (newest request wins)
  const load = useCallback(async (q) => {
    const mine = ++requestRef.current;
    try {
      const { sessions: list } = await fetchHistory({ q });
      if (mine !== requestRef.current) return;
      setSessions(list);
      setError("");
    } catch (err) {
      if (handleAuthError(err) || mine !== requestRef.current) return;
      setError(err.message || "Could not load your history.");
    } finally {
      if (mine === requestRef.current) setLoaded(true);
    }
  }, []);

  // When the page opens: first upload any old browser-only transcripts (once), then load. Searching reloads after a short pause.
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (!migratedRef.current) {
        migratedRef.current = true;
        try {
          const { uploaded } = await migrateLocalHistory();
          if (uploaded > 0 && !cancelled) setNote(`${uploaded} transcript${uploaded === 1 ? "" : "s"} from this browser ${uploaded === 1 ? "was" : "were"} copied to your account.`);
        } catch {}
      }
      if (!cancelled) load(query.trim());
    }, query ? 300 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, load]);

  async function handleDelete(session) {
    if (!window.confirm(`Delete "${session.title}"? This cannot be undone.`)) return;
    try {
      await deleteSession(session.id);
      setSessions((old) => old.filter((s) => s.id !== session.id));
      if (openId === session.id) setOpenId(null);
    } catch (err) {
      if (!handleAuthError(err)) setError(err.message || "Could not delete this transcript.");
    }
  }

  return (
    <main className="app-shell">
      <Sidebar />
      <div className="min-w-0">
        <p className="eyebrow">Saved work</p>
        <h1 className="mt-1 text-3xl font-extrabold">Transcript history</h1>
        <p className="muted mt-2">Transcripts are saved to your account, so you can open them from any device after you log in.</p>

        <div className="relative mt-5 max-w-md">
          <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink/50 dark:text-fog/60" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your transcripts"
            aria-label="Search transcripts"
            className="field !pl-10"
          />
        </div>
        {note && <p role="status" className="muted mt-3 text-sm">{note}</p>}
        {error && (
          <div role="alert" className="error-box mt-4">
            <CircleAlert size={16} className="mt-0.5 shrink-0" /> <span>{error}</span>
          </div>
        )}

        <div className="mt-6 space-y-4">
          {sessions.map((session) => {
            const open = openId === session.id;
            const speechCount = session.items?.filter((i) => i.source === "Speech").length || 0;
            const signCount = session.items?.filter((i) => i.source === "Sign").length || 0;
            return (
              <article key={session.id} className="panel p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h2 className="font-bold">{session.title}</h2>
                    <p className="muted mt-1 text-sm">
                      {new Date(session.createdAt).toLocaleString()} · {speechCount} speech · {signCount} sign
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => setOpenId(open ? null : session.id)} aria-expanded={open} className="btn-secondary btn-sm">
                      {open ? <EyeOff size={15} /> : <Eye size={15} />} {open ? "Hide" : "View"}
                    </button>
                    <button onClick={() => downloadTextFile(transcriptToText(session.items || []))} className="btn-secondary btn-sm">
                      <Download size={15} /> Download
                    </button>
                    <button onClick={() => handleDelete(session)} className="btn-secondary btn-sm !text-red-700 dark:!text-red-300">
                      <Trash2 size={15} /> Delete
                    </button>
                  </div>
                </div>

                {open && (
                  <div className="well mt-4 max-h-96 space-y-3 overflow-y-auto p-4">
                    {session.items?.length ? session.items.map((item) => <CaptionItem key={item.id} item={item} />) : <p className="muted">This transcript is empty.</p>}
                  </div>
                )}
              </article>
            );
          })}

          {!loaded && <p className="muted py-10 text-center">Loading your history...</p>}

          {loaded && sessions.length === 0 && !error && query.trim() && (
            <div className="panel p-12 text-center">
              <p className="text-lg font-semibold">No transcripts match &ldquo;{query.trim()}&rdquo;</p>
              <p className="muted mt-2 text-sm">Try a different word.</p>
            </div>
          )}

          {loaded && sessions.length === 0 && !error && !query.trim() && (
            <div className="panel p-12 text-center">
              <p className="text-lg font-semibold">No transcripts saved yet</p>
              <p className="muted mt-2 text-sm">Translate something in Speech to Sign, Sign Recognition or Live Communication. Your conversation is saved automatically, or press Save in the log.</p>
              <Link href="/live-communication" className="btn-primary mt-6">
                Go to Live Communication
              </Link>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
