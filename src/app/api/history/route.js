import { NextResponse } from "next/server";
import { connectDB } from "../../../lib/mongodb";
import History from "../../../models/History";
import { validateHistorySession, escapeRegex, cleanText } from "../../../lib/validation";
import { getSessionUser, jsonError, readJson, guard, tooMany } from "../../../lib/auth";
import { rateLimit } from "../../../lib/rateLimit";

export const dynamic = "force-dynamic";

function toClient(doc) {
  return {
    id: String(doc._id),
    clientId: doc.clientId,
    title: doc.title,
    type: doc.type,
    createdAt: (doc.sessionDate || doc.createdAt).toISOString(),
    items: doc.items || [],
  };
}

// GET /api/history?q=search&limit=50  -> only the logged-in user's transcripts
export const GET = guard(async (request) => {
  const user = await getSessionUser();
  if (!user) return jsonError("Please log in.", 401);

  const { searchParams } = new URL(request.url);
  const q = cleanText(searchParams.get("q"), 100);
  const limit = Math.min(Math.max(parseInt(searchParams.get("limit"), 10) || 100, 1), 200);

  const filter = { userId: user._id };
  if (q) {
    const re = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ title: re }, { content: re }];
  }

  await connectDB();
  const [docs, total] = await Promise.all([
    History.find(filter).sort({ sessionDate: -1 }).limit(limit).select("-content").lean(),
    History.countDocuments({ userId: user._id }),
  ]);
  const res = NextResponse.json({ sessions: docs.map(toClient), total });
  res.headers.set("Cache-Control", "no-store");
  return res;
});

async function upsertSession(userId, value) {
  const run = () =>
    History.findOneAndUpdate(
      { userId, clientId: value.clientId },
      { $set: { title: value.title, type: value.type, content: value.content, items: value.items }, $setOnInsert: { sessionDate: value.sessionDate } },
      { upsert: true, new: true, runValidators: true }
    ).lean();
  try {
    return await run();
  } catch (err) {
    if (err?.code === 11000) return run(); // two saves at the same moment: the second one now just updates
    throw err;
  }
}

// POST /api/history   one transcript { clientId, title, items, sessionDate }
//                     or many (migration) { sessions: [ ... up to 25 ] }
export const POST = guard(async (request) => {
  const user = await getSessionUser();
  if (!user) return jsonError("Please log in.", 401);

  const limit = rateLimit(`history-save:${user._id}`, 120, 60 * 1000);
  if (!limit.ok) return tooMany(limit.retryAfter);

  const body = await readJson(request, 2_000_000);
  if (body.tooLarge) return jsonError("That transcript is too large.", 413);
  if (!body.data) return jsonError("Invalid request.", 400);

  await connectDB();

  if (Array.isArray(body.data.sessions)) {
    const saved = [];
    const rejected = [];
    for (const raw of body.data.sessions.slice(0, 25)) {
      const check = validateHistorySession(raw);
      if (!check.ok) {
        rejected.push(cleanText(raw?.clientId, 64));
        continue;
      }
      await upsertSession(user._id, check.value);
      saved.push(check.value.clientId); // only ids that really reached the database
    }
    return NextResponse.json({ saved, rejected });
  }

  const check = validateHistorySession(body.data);
  if (!check.ok) return jsonError(check.error, 400);
  const doc = await upsertSession(user._id, check.value);
  return NextResponse.json({ session: toClient(doc) }, { status: 201 });
});
