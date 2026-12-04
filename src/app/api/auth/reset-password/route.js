import { NextResponse } from "next/server";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { connectDB } from "../../../../lib/mongodb";
import User from "../../../../models/User";
import { validateReset } from "../../../../lib/validation";
import { jsonError, getClientIp, readJson, guard, tooMany, clearSessionCookie } from "../../../../lib/auth";
import { rateLimit } from "../../../../lib/rateLimit";

export const dynamic = "force-dynamic";

export const POST = guard(async (request) => {
  const limit = rateLimit(`reset-ip:${getClientIp(request)}`, 15, 60 * 60 * 1000);
  if (!limit.ok) return tooMany(limit.retryAfter);

  const body = await readJson(request);
  if (body.tooLarge || !body.data) return jsonError("Invalid request.", 400);

  const { ok, errors, value } = validateReset(body.data);
  if (!ok) return jsonError(errors.token || "Please fix the highlighted fields.", 400, { fields: errors });

  const hash = crypto.createHash("sha256").update(value.token).digest("hex");
  const passwordHash = await bcrypt.hash(value.password, 12);

  await connectDB();
  // One atomic step: find the user whose token matches AND has not expired, set the new password and
  // delete the token. Two people (or two clicks) cannot both use the same link.
  const user = await User.findOneAndUpdate(
    { resetTokenHash: hash, resetTokenExpiry: { $gt: new Date() } },
    { $set: { passwordHash }, $unset: { resetTokenHash: "", resetTokenExpiry: "" }, $inc: { tokenVersion: 1 } },
    { new: true }
  );
  if (!user) return jsonError("This reset link is invalid or has expired. Please ask for a new one.", 400);

  return clearSessionCookie(NextResponse.json({ message: "Your password has been changed. You can now log in." }));
});
