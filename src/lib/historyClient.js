/* =====================================================================
   Browser-side helpers for the cloud history (MongoDB through /api/history).
   Also contains the safe migration of old LocalStorage history.
   ===================================================================== */

const LOCAL_KEY = "signbridge-history"; // the old place where history was kept
const MIGRATED_KEY = "signbridge-history-migrated"; // ids already confirmed in MongoDB

async function request(url, options = {}) {
  let res;
  try {
    res = await fetch(url, { headers: { "Content-Type": "application/json" }, ...options });
  } catch {
    const err = new Error("Could not reach the server. Check your internet connection.");
    err.status = 0;
    throw err;
  }
  let data = null;
  try {
    data = await res.json();
  } catch {}
  if (!res.ok) {
    const err = new Error(data?.error || "Something went wrong. Please try again.");
    err.status = res.status;
    throw err;
  }
  return data;
}

// If the login has expired, send the person to the login page and bring them back afterwards
export function handleAuthError(err) {
  if (err?.status === 401 && typeof window !== "undefined") {
    window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`);
    return true;
  }
  return false;
}

export async function fetchHistory({ q = "", limit = 100 } = {}) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  params.set("limit", String(limit));
  return request(`/api/history?${params.toString()}`);
}

// Saving the same clientId again updates the same record, so autosave + Save never make duplicates.
export async function saveSession({ clientId, title, items, sessionDate }, { keepalive = false } = {}) {
  return request("/api/history", { method: "POST", keepalive, body: JSON.stringify({ clientId, title, items, sessionDate }) });
}

export async function deleteSession(id) {
  return request(`/api/history/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/* ---------- LocalStorage -> MongoDB migration ---------- */

function readJsonKey(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

let migrationPromise = null;

// Uploads old browser-only transcripts. Nothing is deleted from LocalStorage. An id is only marked as
// migrated after the server confirms it saved that exact transcript. Running it again is harmless.
export function migrateLocalHistory() {
  if (typeof window === "undefined") return Promise.resolve({ uploaded: 0, failed: 0 });
  if (migrationPromise) return migrationPromise;

  migrationPromise = (async () => {
    const done = new Set(readJsonKey(MIGRATED_KEY));
    const pending = readJsonKey(LOCAL_KEY).filter((s) => s && s.id && Array.isArray(s.items) && s.items.length && !done.has(s.id));
    let uploaded = 0;
    let failed = 0;

    for (let i = 0; i < pending.length; i += 25) {
      const chunk = pending.slice(i, i + 25);
      try {
        const result = await request("/api/history", {
          method: "POST",
          body: JSON.stringify({ sessions: chunk.map((s) => ({ clientId: String(s.id), title: s.title, items: s.items, sessionDate: s.createdAt })) }),
        });
        const confirmed = new Set(result.saved || []);
        for (const s of chunk) {
          if (confirmed.has(String(s.id))) {
            done.add(s.id);
            uploaded += 1;
          } else {
            failed += 1;
          }
        }
        try {
          localStorage.setItem(MIGRATED_KEY, JSON.stringify([...done]));
        } catch {}
      } catch (err) {
        if (err.status === 401) break; // not logged in: try again next time
        failed += chunk.length;
      }
    }
    return { uploaded, failed };
  })().finally(() => {
    migrationPromise = null;
  });

  return migrationPromise;
}
