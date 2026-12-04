import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "../../../../lib/mongodb";
import User from "../../../../models/User";
import { validateSignup } from "../../../../lib/validation";
import { createSessionToken, setSessionCookie, publicUser, jsonError, getClientIp, readJson, guard, tooMany } from "../../../../lib/auth";
import { rateLimit } from "../../../../lib/rateLimit";

export const dynamic = "force-dynamic";

export const POST = guard(async (request) => {
  const limit = rateLimit(`signup:${getClientIp(request)}`, 10, 60 * 60 * 1000);
  if (!limit.ok) return tooMany(limit.retryAfter);

  const body = await readJson(request);
  if (body.tooLarge || !body.data) return jsonError("Invalid request.", 400);

  const { ok, errors, value } = validateSignup(body.data);
  if (!ok) return jsonError("Please fix the highlighted fields.", 400, { fields: errors });

  await connectDB();
  if (await User.exists({ email: value.email })) {
    return jsonError("An account with this email already exists. Please log in.", 409, { fields: { email: "This email is already registered." } });
  }

  const passwordHash = await bcrypt.hash(value.password, 12);
  let user;
  try {
    user = await User.create({ name: value.name, email: value.email, passwordHash });
  } catch (err) {
    if (err?.code === 11000) return jsonError("An account with this email already exists. Please log in.", 409, { fields: { email: "This email is already registered." } });
    throw err;
  }

  const token = await createSessionToken(user, false);
  return setSessionCookie(NextResponse.json({ user: publicUser(user) }, { status: 201 }), token, false);
});
