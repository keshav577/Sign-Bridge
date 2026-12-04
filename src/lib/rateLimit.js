/* =====================================================================
   Small in-memory rate limiter (sliding window).
   It lives in the server's memory, which is enough for a single Render
   instance. If you ever run several instances, move this to Redis.
   ===================================================================== */

const hits = new Map(); // key -> array of timestamps
let lastSweep = Date.now();

export function rateLimit(key, limit, windowMs) {
  const now = Date.now();

  // sweep old keys now and then so memory does not grow forever
  if (now - lastSweep > 60_000) {
    lastSweep = now;
    for (const [k, arr] of hits) {
      if (!arr.length || now - arr[arr.length - 1] > 3_600_000) hits.delete(k);
    }
  }

  const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return { ok: false, retryAfter: Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000)) };
  }
  recent.push(now);
  hits.set(key, recent);
  return { ok: true, retryAfter: 0 };
}

export function _resetRateLimits() {
  hits.clear();
}
