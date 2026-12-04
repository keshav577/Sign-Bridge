
import nodemailer from "nodemailer";
import { escapeHtml } from "./validation";

let transporter;

export function emailConfigured() {
  // Production: SendGrid API
  if (process.env.SENDGRID_API_KEY) {
    return Boolean(process.env.EMAIL_FROM);
  }

  // Local development: SMTP
  return Boolean(
    process.env.EMAIL_HOST &&
    process.env.EMAIL_USER &&
    process.env.EMAIL_PASSWORD
  );
}

function fromAddress() {
  return process.env.EMAIL_FROM || process.env.EMAIL_USER;
}

export function appUrl() {
  const url = (
    process.env.APP_URL ||
    (process.env.NODE_ENV === "production"
      ? ""
      : "http://localhost:3000")
  ).trim().replace(/\/+$/, "");

  if (!url) {
    throw new Error("APP_URL is not set.");
  }

  return url;
}

// Convert "Name <email@example.com>" into SendGrid format.
function parseReplyTo(value) {
  if (!value) return undefined;

  const match = value.match(/^(.*?)\s*<([^<>]+)>$/);

  if (match) {
    return {
      name: match[1].trim(),
      email: match[2].trim(),
    };
  }

  return { email: value.trim() };
}

// SendGrid API in production, SMTP locally.
async function sendEmail({ from, to, subject, text, html, replyTo }) {
  // Production: SendGrid HTTPS API
  if (process.env.SENDGRID_API_KEY) {
    const payload = {
      personalizations: [
        {
          to: [{ email: to }],
        },
      ],
      from: { email: from },
      subject,
      content: [
        { type: "text/plain", value: text },
        { type: "text/html", value: html },
      ],
      ...(replyTo ? { reply_to: parseReplyTo(replyTo) } : {}),
    };

    const response = await fetch(
      "https://api.sendgrid.com/v3/mail/send",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.SENDGRID_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();

      console.error(
        "[email] SendGrid API failed:",
        response.status,
        errorText
      );

      throw new Error(
        `SendGrid email failed (${response.status}). Check Render logs.`
      );
    }

    console.log("[email] Email accepted by SendGrid.");
    return;
  }

  // Local development: Existing SMTP configuration
  if (!emailConfigured()) {
    throw new Error("Email service is not configured.");
  }

  if (!transporter) {
    const port = Number(process.env.EMAIL_PORT) || 587;

    transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port,
      secure: port === 465,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD,
      },
    });
  }

  return transporter.sendMail({
    from,
    to,
    subject,
    text,
    html,
    ...(replyTo ? { replyTo } : {}),
  });
}

export async function sendPasswordResetEmail(to, name, token, minutes) {
  const link = `${appUrl()}/reset-password?token=${encodeURIComponent(token)}`;
  const safeName = escapeHtml(name);

  await sendEmail({
    from: fromAddress(),
    to,
    subject: "Reset your SignBridge password",

    text: `Hi ${name},

We received a request to reset your SignBridge password.

Open this link to choose a new one. It works once and expires in ${minutes} minutes:

${link}

If you did not ask for this, you can ignore this email.

SignBridge`,

    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#171717">
      <h2 style="margin:0 0 12px">Reset your password</h2>
      <p>Hi ${safeName},</p>
      <p>We received a request to reset your SignBridge password. This link works once and expires in ${minutes} minutes.</p>
      <p style="margin:24px 0">
        <a href="${link}" style="background:#171717;color:#fff;padding:12px 22px;border-radius:12px;text-decoration:none;font-weight:bold">
          Choose a new password
        </a>
      </p>
      <p style="font-size:13px;color:#555">
        If the button does not work, copy this link into your browser:<br>
        ${link}
      </p>
      <p style="font-size:13px;color:#555">
        If you did not ask for this, you can ignore this email.
      </p>
    </div>`,
  });
}

export async function sendContactNotification({
  name,
  email,
  subject,
  message,
  when,
}) {
  const admin = process.env.ADMIN_EMAIL;

  if (!admin) {
    throw new Error("ADMIN_EMAIL is not set.");
  }

  const stamp = `${when.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "full",
    timeStyle: "medium",
  })} IST (${when.toISOString()})`;

  await sendEmail({
    from: fromAddress(),
    to: admin,
    replyTo: `${name.replace(/[<>",;]/g, "")} <${email}>`,
    subject: `[SignBridge Contact] ${subject}`.slice(0, 200),

    text: `New Contact Us message

Name: ${name}
Email: ${email}
Subject: ${subject}
Submitted: ${stamp}

Message:
${message}
`,

    html: `<div style="font-family:Arial,sans-serif;max-width:560px;color:#171717">
      <h2 style="margin:0 0 12px">New Contact Us message</h2>
      <table style="border-collapse:collapse;width:100%;font-size:14px">
        <tr>
          <td style="padding:6px 10px;background:#f3f4f6;width:120px"><b>Full name</b></td>
          <td style="padding:6px 10px">${escapeHtml(name)}</td>
        </tr>
        <tr>
          <td style="padding:6px 10px;background:#f3f4f6"><b>Email</b></td>
          <td style="padding:6px 10px">${escapeHtml(email)}</td>
        </tr>
        <tr>
          <td style="padding:6px 10px;background:#f3f4f6"><b>Subject</b></td>
          <td style="padding:6px 10px">${escapeHtml(subject)}</td>
        </tr>
        <tr>
          <td style="padding:6px 10px;background:#f3f4f6"><b>Submitted</b></td>
          <td style="padding:6px 10px">${escapeHtml(stamp)}</td>
        </tr>
      </table>
      <h3 style="margin:18px 0 6px">Message</h3>
      <div style="white-space:pre-wrap;border:1px solid #e5e7eb;border-radius:8px;padding:12px;font-size:14px">${escapeHtml(message)}</div>
      <p style="font-size:12px;color:#777">Press Reply to answer ${escapeHtml(name)} directly.</p>
    </div>`,
  });
}
