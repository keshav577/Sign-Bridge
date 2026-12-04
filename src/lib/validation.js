/* =====================================================================
   Validation and cleaning helpers.
   No Node-only imports here, so the same rules run in the browser (instant
   messages in the forms) and on the server (the rules that really count).
   ===================================================================== */

// Remove control characters and HTML tags, trim. Keep new lines only when multiline.
export function cleanText(value, max = 200, { multiline = false } = {}) {
  let s = typeof value === "string" ? value : value == null ? "" : String(value);
  s = s.normalize("NFC");
  s = multiline ? s.replace(/[\u0000-\u0009\u000B\u000C\u000E-\u001F\u007F]/g, "") : s.replace(/[\u0000-\u001F\u007F]/g, " ");
  s = s.replace(/<[^>]*>/g, ""); // strip tags
  s = multiline ? s.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n") : s.replace(/\s+/g, " ");
  return s.trim().slice(0, max);
}

export function normalizeEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/;
export function isValidEmail(email) {
  return typeof email === "string" && email.length <= 254 && EMAIL_RE.test(email);
}

export function passwordProblem(password) {
  if (typeof password !== "string" || password.length < 8) return "Password must be at least 8 characters.";
  if (password.length > 128) return "Password must be 128 characters or fewer.";
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return "Password must contain at least one letter and one number.";
  return "";
}

// Each validator returns { ok, errors: {field: message}, value: cleanedValues }
export function validateSignup(input = {}) {
  const errors = {};
  const name = cleanText(input.name, 80);
  const email = normalizeEmail(input.email);
  const password = typeof input.password === "string" ? input.password : "";
  const confirmPassword = typeof input.confirmPassword === "string" ? input.confirmPassword : "";
  if (name.length < 2) errors.name = "Please enter your full name (at least 2 characters).";
  if (!isValidEmail(email)) errors.email = "Please enter a valid email address.";
  const pw = passwordProblem(password);
  if (pw) errors.password = pw;
  else if (password !== confirmPassword) errors.confirmPassword = "The two passwords do not match.";
  return { ok: Object.keys(errors).length === 0, errors, value: { name, email, password } };
}

export function validateLogin(input = {}) {
  const errors = {};
  const email = normalizeEmail(input.email);
  const password = typeof input.password === "string" ? input.password : "";
  if (!isValidEmail(email)) errors.email = "Please enter a valid email address.";
  if (!password) errors.password = "Please enter your password.";
  if (password.length > 128) errors.password = "Password is too long.";
  return { ok: Object.keys(errors).length === 0, errors, value: { email, password, remember: input.remember === true } };
}

export function validateReset(input = {}) {
  const errors = {};
  const token = typeof input.token === "string" ? input.token.trim() : "";
  const password = typeof input.password === "string" ? input.password : "";
  const confirmPassword = typeof input.confirmPassword === "string" ? input.confirmPassword : "";
  if (!/^[a-f0-9]{64}$/i.test(token)) errors.token = "This reset link is not valid. Please ask for a new one.";
  const pw = passwordProblem(password);
  if (pw) errors.password = pw;
  else if (password !== confirmPassword) errors.confirmPassword = "The two passwords do not match.";
  return { ok: Object.keys(errors).length === 0, errors, value: { token, password } };
}

const URL_RE = /(https?:\/\/|www\.)/gi;
export function validateContact(input = {}) {
  const errors = {};
  const name = cleanText(input.name, 80);
  const email = normalizeEmail(input.email);
  const subject = cleanText(input.subject, 150);
  const message = cleanText(input.message, 3000, { multiline: true });
  if (name.length < 2) errors.name = "Please enter your full name.";
  if (!isValidEmail(email)) errors.email = "Please enter a valid email address.";
  if (subject.length < 3) errors.subject = "Please enter a subject (at least 3 characters).";
  if (message.length < 10) errors.message = "Please write a message (at least 10 characters).";
  else if ((message.match(URL_RE) || []).length > 3) errors.message = "Please remove some links from your message.";
  return { ok: Object.keys(errors).length === 0, errors, value: { name, email, subject, message } };
}

// History: a transcript is a list of { id, source, text, time }
export function sourceKind(source) {
  return /^(Speech|Hearing)/i.test(source || "") ? "speech" : "sign";
}

export function validateHistorySession(input = {}) {
  const clientId = cleanText(input.clientId, 64);
  if (!clientId) return { ok: false, error: "Missing transcript id." };
  if (!Array.isArray(input.items) || input.items.length === 0) return { ok: false, error: "The transcript is empty." };

  const items = input.items.slice(0, 1000).map((it, i) => ({
    id: cleanText(it?.id, 64) || `${clientId}-${i}`,
    source: cleanText(it?.source, 40) || "Speech",
    text: cleanText(it?.text, 2000, { multiline: true }),
    time: cleanText(it?.time, 40),
  })).filter((it) => it.text);
  if (!items.length) return { ok: false, error: "The transcript is empty." };

  const kinds = new Set(items.map((it) => sourceKind(it.source)));
  const type = kinds.size > 1 ? "mixed" : kinds.has("speech") ? "speech-to-text" : "sign-recognition";
  const title = cleanText(input.title, 200) || "Conversation transcript";
  const content = items.map((it) => `[${it.time}] ${it.source}: ${it.text}`).join("\n").slice(0, 300000);

  let sessionDate = new Date(input.sessionDate);
  if (Number.isNaN(sessionDate.getTime()) || sessionDate.getTime() > Date.now() + 86400000 || sessionDate.getFullYear() < 2000) {
    sessionDate = new Date();
  }
  return { ok: true, value: { clientId, title, type, content, items, sessionDate } };
}

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Only allow redirects to pages on this site ("/history"), never to other sites ("//evil.com").
export function safeNextPath(value, fallback = "/dashboard") {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\u0000-\u001F]/.test(value)) return fallback;
  if (/^\/(login|signup|forgot-password|reset-password)(\/|\?|$)/.test(value)) return fallback;
  return value;
}
