// Checks the pure backend rules (validation, cleaning, history shaping, rate limiting).
// It needs no database, no network and no packages:  npm run test:backend
import assert from "node:assert/strict";
import {
  cleanText, isValidEmail, passwordProblem, validateSignup, validateLogin, validateReset, validateContact,
  validateHistorySession, safeNextPath, escapeHtml, escapeRegex, sourceKind,
} from "../src/lib/validation.js";
import { rateLimit, _resetRateLimits } from "../src/lib/rateLimit.js";

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (e) { console.error("FAIL:", name, "\n", e.message); process.exitCode = 1; }
}

test("email checks", () => {
  assert.ok(isValidEmail("a.b+c@example.co.in"));
  for (const bad of ["", "abc", "a@b", "a b@c.com", "a@b.c", "<x>@y.com", "a@b.com\nBcc: x@y.com"]) assert.ok(!isValidEmail(bad), bad);
});
test("password rules", () => {
  assert.ok(passwordProblem("short1"));
  assert.ok(passwordProblem("onlyletters"));
  assert.ok(passwordProblem("12345678"));
  assert.equal(passwordProblem("goodpass1"), "");
  assert.ok(passwordProblem("a1".repeat(70)));
});
test("signup validation", () => {
  assert.ok(validateSignup({ name: "Asha Rao", email: "ASHA@Example.com ", password: "secret123", confirmPassword: "secret123" }).ok);
  assert.equal(validateSignup({ name: "Asha Rao", email: "ASHA@Example.com", password: "secret123", confirmPassword: "secret123" }).value.email, "asha@example.com");
  const bad = validateSignup({ name: "A", email: "x", password: "secret123", confirmPassword: "other123" });
  assert.ok(!bad.ok && bad.errors.name && bad.errors.email);
  assert.ok(validateSignup({ name: "Asha", email: "a@b.com", password: "secret123", confirmPassword: "nope1234" }).errors.confirmPassword);
});
test("login validation", () => {
  assert.ok(validateLogin({ email: "a@b.com", password: "x" }).ok);
  assert.ok(!validateLogin({ email: "a@b.com", password: "" }).ok);
});
test("reset validation needs a 64-hex token", () => {
  const t = "a".repeat(64);
  assert.ok(validateReset({ token: t, password: "secret123", confirmPassword: "secret123" }).ok);
  assert.ok(validateReset({ token: "short", password: "secret123", confirmPassword: "secret123" }).errors.token);
});
test("contact validation + spam links", () => {
  const ok = { name: "Ravi", email: "r@x.com", subject: "Hello", message: "I would like to ask a question." };
  assert.ok(validateContact(ok).ok);
  assert.ok(!validateContact({ ...ok, message: "short" }).ok);
  assert.ok(validateContact({ ...ok, message: "buy http://a.com http://b.com http://c.com http://d.com now" }).errors.message);
  assert.equal(validateContact({ ...ok, subject: "Hi <script>alert(1)</script> there" }).value.subject, "Hi alert(1) there");
});
test("cleanText removes tags, control characters and limits length", () => {
  assert.equal(cleanText("<b>Hi</b>\u0000 there", 50), "Hi there");
  assert.equal(cleanText("x".repeat(500), 10).length, 10);
  assert.equal(cleanText("a\n\n\n\nb", 50, { multiline: true }), "a\n\nb");
});
test("history session: type, content, limits", () => {
  const speech = validateHistorySession({ clientId: "abc", items: [{ id: "1", source: "Speech→Sign", text: "hello", time: "10:00" }] });
  assert.ok(speech.ok); assert.equal(speech.value.type, "speech-to-text");
  assert.match(speech.value.content, /Speech→Sign: hello/);
  assert.equal(validateHistorySession({ clientId: "abc", items: [{ source: "Sign Recognition", text: "thanks" }] }).value.type, "sign-recognition");
  assert.equal(validateHistorySession({ clientId: "abc", items: [{ source: "Hearing Person", text: "a" }, { source: "Deaf Person", text: "b" }] }).value.type, "mixed");
  assert.ok(!validateHistorySession({ clientId: "", items: [{ text: "a" }] }).ok);
  assert.ok(!validateHistorySession({ clientId: "a", items: [] }).ok);
  assert.ok(!validateHistorySession({ clientId: "a", items: [{ source: "Speech", text: "   " }] }).ok);
  const big = validateHistorySession({ clientId: "a", items: Array.from({ length: 1500 }, (_, i) => ({ source: "Speech", text: "x" + i })) });
  assert.equal(big.value.items.length, 1000);
  const future = validateHistorySession({ clientId: "a", sessionDate: "2999-01-01", items: [{ source: "Speech", text: "x" }] });
  assert.ok(future.value.sessionDate.getTime() <= Date.now() + 1000);
  assert.equal(sourceKind("Speech→Sign"), "speech");
});
test("safe redirect only allows this site", () => {
  assert.equal(safeNextPath("/history"), "/history");
  for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "history", null, "/login"]) assert.equal(safeNextPath(bad), "/dashboard", String(bad));
});
test("escaping", () => {
  assert.equal(escapeHtml(`<a href="x">&'`), "&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
  assert.ok(new RegExp(escapeRegex("a.b(c)")).test("a.b(c)") && !new RegExp(escapeRegex("a.b")).test("axb"));
});
test("rate limiter blocks after the limit and reports a wait time", () => {
  _resetRateLimits();
  for (let i = 0; i < 3; i++) assert.ok(rateLimit("k", 3, 1000).ok);
  const r = rateLimit("k", 3, 1000);
  assert.ok(!r.ok && r.retryAfter >= 1);
  assert.ok(rateLimit("other", 3, 1000).ok);
});

console.log(process.exitCode ? "Some checks FAILED" : `All ${passed} backend checks passed`);
