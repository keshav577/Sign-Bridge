import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "../../../../lib/mongodb";
import User from "../../../../models/User";
import { validateLogin } from "../../../../lib/validation";
import { createSessionToken, setSessionCookie, publicUser, jsonError, getClientIp, readJson, guard, tooMany } from "../../../../lib/auth";
import { rateLimit } from "../../../../lib/rateLimit";

export const dynamic = "force-dynamic";

// Compared when the email is unknown, so the response time does not reveal whether an account exists.
// (Computed once, at the first use, with the same cost as real hashes.)
let dummyHash;
async function getDummyHash() {
  if (!dummyHash) dummyHash = await bcrypt.hash("signbridge-dummy-password-1", 12);
  return dummyHash;
}

export const POST = guard(async (request) => {
  const body = await readJson(request);
  if (body.tooLarge || !body.data) return jsonError("Invalid request.", 400);

  const { ok, errors, value } = validateLogin(body.data);
  if (!ok) return jsonError("Please fix the highlighted fields.", 400, { fields: errors });

  const byIp = rateLimit(`login-ip:${getClientIp(request)}`, 30, 15 * 60 * 1000);
  const byEmail = rateLimit(`login-email:${value.email}`, 8, 15 * 60 * 1000);
  if (!byIp.ok || !byEmail.ok) return tooMany(Math.max(byIp.retryAfter, byEmail.retryAfter));

  await connectDB();
  const user = await User.findOne({ email: value.email }).select("+passwordHash");
  const match = await bcrypt.compare(value.password, user?.passwordHash || (await getDummyHash()));
  if (!user || !match) return jsonError("Invalid email or password.", 401);

  const token = await createSessionToken(user, value.remember);
  return setSessionCookie(NextResponse.json({ user: publicUser(user) }), token, value.remember);
});
