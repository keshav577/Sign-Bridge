import nodemailer from "nodemailer";
import { escapeHtml } from "./validation";

/* =====================================================================
   Sending email with Nodemailer (SMTP).
   Works with Gmail (use an App Password) or any SMTP provider.
   ===================================================================== */

let transporter;

export function emailConfigured() {
  return Boolean(process.env.EMAIL_HOST && process.env.EMAIL_USER && process.env.EMAIL_PASSWORD);
}

function getTransporter() {
  if (!emailConfigured()) throw new Error("Email is not configured (EMAIL_HOST, EMAIL_USER, EMAIL_PASSWORD).");
  if (!transporter) {
    const port = Number(process.env.EMAIL_PORT) || 587;
    transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port,
      secure: port === 465, // 465 = SSL from the start, 587 = STARTTLS
      auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASSWORD },
    });
  }
  return transporter;
}

function fromAddress() {
  return process.env.EMAIL_FROM || process.env.EMAIL_USER;
}

export function appUrl() {
  const url = (process.env.APP_URL || (process.env.NODE_ENV === "production" ? "" : "http://localhost:3000")).trim().replace(/\/+$/, "");
  if (!url) throw new Error("APP_URL is not set (needed for the password reset link).");
  return url;
}

export async function sendPasswordResetEmail(to, name, token, minutes) {
  const link = `${appUrl()}/reset-password?token=${token}`;
  const safeName = escapeHtml(name);
  await getTransporter().sendMail({
    from: fromAddress(),
    to,
    subject: "Reset your SignBridge password",
    text: `Hi ${name},\n\nWe received a request to reset your SignBridge password.\nOpen this link to choose a new one (it works once and expires in ${minutes} minutes):\n\n${link}\n\nIf you did not ask for this, you can ignore this email. Your password will not change.\n\nSignBridge`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#171717">
      <h2 style="margin:0 0 12px">Reset your password</h2>
      <p>Hi ${safeName},</p>
      <p>We received a request to reset your SignBridge password. This link works once and expires in ${minutes} minutes.</p>
      <p style="margin:24px 0"><a href="${link}" style="background:#171717;color:#fff;padding:12px 22px;border-radius:12px;text-decoration:none;font-weight:bold">Choose a new password</a></p>
      <p style="font-size:13px;color:#555">If the button does not work, copy this link into your browser:<br>${link}</p>
      <p style="font-size:13px;color:#555">If you did not ask for this, you can ignore this email. Your password will not change.</p>
    </div>`,
  });
}

export async function sendContactNotification({ name, email, subject, message, when }) {
  const admin = process.env.ADMIN_EMAIL;
  if (!admin) throw new Error("ADMIN_EMAIL is not set.");
  const stamp = `${when.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "full", timeStyle: "medium" })} IST (${when.toISOString()})`;
  await getTransporter().sendMail({
    from: fromAddress(),
    to: admin,
    replyTo: `${name.replace(/[<>",;]/g, "")} <${email}>`,
    subject: `[SignBridge Contact] ${subject}`.slice(0, 200),
    text: `New Contact Us message\n\nName: ${name}\nEmail: ${email}\nSubject: ${subject}\nSubmitted: ${stamp}\n\nMessage:\n${message}\n`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;color:#171717">
      <h2 style="margin:0 0 12px">New Contact Us message</h2>
      <table style="border-collapse:collapse;width:100%;font-size:14px">
        <tr><td style="padding:6px 10px;background:#f3f4f6;width:120px"><b>Full name</b></td><td style="padding:6px 10px">${escapeHtml(name)}</td></tr>
        <tr><td style="padding:6px 10px;background:#f3f4f6"><b>Email</b></td><td style="padding:6px 10px">${escapeHtml(email)}</td></tr>
        <tr><td style="padding:6px 10px;background:#f3f4f6"><b>Subject</b></td><td style="padding:6px 10px">${escapeHtml(subject)}</td></tr>
        <tr><td style="padding:6px 10px;background:#f3f4f6"><b>Submitted</b></td><td style="padding:6px 10px">${escapeHtml(stamp)}</td></tr>
      </table>
      <h3 style="margin:18px 0 6px">Message</h3>
      <div style="white-space:pre-wrap;border:1px solid #e5e7eb;border-radius:8px;padding:12px;font-size:14px">${escapeHtml(message)}</div>
      <p style="font-size:12px;color:#777">Press Reply to answer ${escapeHtml(name)} directly.</p>
    </div>`,
  });
}
