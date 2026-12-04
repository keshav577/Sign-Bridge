import { NextResponse } from "next/server";
import { connectDB } from "../../../lib/mongodb";
import Contact from "../../../models/Contact";
import { validateContact, cleanText } from "../../../lib/validation";
import { jsonError, getClientIp, readJson, guard, tooMany } from "../../../lib/auth";
import { rateLimit } from "../../../lib/rateLimit";
import { sendContactNotification, emailConfigured } from "../../../lib/email";

export const dynamic = "force-dynamic";

export const POST = guard(async (request) => {
  const byIp = rateLimit(`contact-ip:${getClientIp(request)}`, 5, 60 * 60 * 1000);
  if (!byIp.ok) return tooMany(byIp.retryAfter);

  const body = await readJson(request, 20_000);
  if (body.tooLarge || !body.data) return jsonError("Invalid request.", 400);

  // Spam trap: real people never see the hidden "website" box, bots fill it in. Pretend it worked.
  if (cleanText(body.data.website, 200)) return NextResponse.json({ message: "Thank you! Your message has been sent." });

  // Bots submit within a split second of loading the page
  const started = Number(body.data.startedAt);
  if (Number.isFinite(started) && Date.now() - started < 3000) {
    return jsonError("Please take a moment to fill in the form, then try again.", 400);
  }

  const { ok, errors, value } = validateContact(body.data);
  if (!ok) return jsonError("Please fix the highlighted fields.", 400, { fields: errors });

  const byEmail = rateLimit(`contact-email:${value.email}`, 3, 60 * 60 * 1000);
  if (!byEmail.ok) return tooMany(byEmail.retryAfter);

  await connectDB();
  const doc = await Contact.create(value);

  // The message is already safely stored. Email is a notification on top of that.
  if (!emailConfigured() || !process.env.ADMIN_EMAIL) {
    console.error("[contact] Saved, but no admin email sent: EMAIL_* / ADMIN_EMAIL is not configured.");
  } else {
    try {
      await sendContactNotification({ ...value, when: doc.createdAt || new Date() });
      await Contact.updateOne({ _id: doc._id }, { $set: { emailSent: true } });
    } catch (err) {
      console.error("[contact] Admin email failed:", err?.message || err);
    }
  }
  return NextResponse.json({ message: "Thank you! Your message has been sent." }, { status: 201 });
});
