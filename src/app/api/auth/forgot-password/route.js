import { NextResponse } from "next/server";
import crypto from "crypto";
import { connectDB } from "../../../../lib/mongodb";
import User from "../../../../models/User";
import { isValidEmail, normalizeEmail } from "../../../../lib/validation";
import { jsonError, getClientIp, readJson, guard, tooMany } from "../../../../lib/auth";
import { rateLimit } from "../../../../lib/rateLimit";
import { sendPasswordResetEmail, emailConfigured } from "../../../../lib/email";

export const dynamic = "force-dynamic";

const RESET_MINUTES = 20;
// The same answer is always given, so nobody can use this form to find out who has an account.
const SAME_ANSWER = { message: "If an account exists for that email, a password reset link is on its way. Please check your inbox (and spam folder)." };

export const POST = guard(async (request) => {
  const body = await readJson(request);
  if (body.tooLarge || !body.data) return jsonError("Invalid request.", 400);

  const email = normalizeEmail(body.data.email);
  if (!isValidEmail(email)) return jsonError("Please enter a valid email address.", 400, { fields: { email: "Please enter a valid email address." } });

  const byIp = rateLimit(`forgot-ip:${getClientIp(request)}`, 10, 60 * 60 * 1000);
  const byEmail = rateLimit(`forgot-email:${email}`, 3, 60 * 60 * 1000);
  if (!byIp.ok || !byEmail.ok) return tooMany(Math.max(byIp.retryAfter, byEmail.retryAfter));

  await connectDB();
  const user = await User.findOne({ email });
  if (user) {
    // The token is random. Only its SHA-256 hash is stored, so a database leak cannot be used to reset passwords.
    const token = crypto.randomBytes(32).toString("hex");
    const hash = crypto.createHash("sha256").update(token).digest("hex");
    user.resetTokenHash = hash;
    user.resetTokenExpiry = new Date(Date.now() + RESET_MINUTES * 60 * 1000);
    await user.save();

    if (!emailConfigured()) {
      console.error("[forgot-password] Email is not configured, so no reset email was sent.");
    } else {
      // Not awaited: the response takes the same time whether or not the account exists
      sendPasswordResetEmail(user.email, user.name, token, RESET_MINUTES).catch((err) => console.error("[forgot-password] Email failed:", err?.message || err));
    }
  }
  return NextResponse.json(SAME_ANSWER);
});
