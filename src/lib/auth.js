import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { connectDB } from "./mongodb";
import User from "../models/User";

/* =====================================================================
   Login sessions.
   After a correct login the server gives the browser a signed token (JWT)
   in an HTTP-only cookie. JavaScript on the page cannot read it, which
   protects it from script-injection attacks.
   ===================================================================== */

export const SESSION_COOKIE = "sb_session";
const DAY = 60 * 60 * 24;

function secretKey() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET is missing or shorter than 32 characters. Set it in .env.local / Render > Environment.");
  }
  return new TextEncoder().encode(secret);
}

function sessionSeconds(remember) {
  return remember ? 30 * DAY : 1 * DAY;
}

export async function createSessionToken(user, remember = false) {
  return new SignJWT({ v: user.tokenVersion || 0 })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(user._id))
    .setIssuedAt()
    .setExpirationTime(`${sessionSeconds(remember)}s`)
    .sign(secretKey());
}

export function setSessionCookie(response, token, remember = false) {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: sessionSeconds(remember),
  });
  return response;
}

export function clearSessionCookie(response) {
  response.cookies.set(SESSION_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}

// Returns the logged-in user (from the database) or null. Used by every private API.
export async function getSessionUser() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  let payload;
  try {
    ({ payload } = await jwtVerify(token, secretKey()));
  } catch {
    return null; // bad signature or expired
  }
  if (!payload.sub || !/^[a-f0-9]{24}$/i.test(payload.sub)) return null;
  await connectDB();
  const user = await User.findById(payload.sub);
  if (!user || (user.tokenVersion || 0) !== (payload.v || 0)) return null; // deleted, or password was reset
  return user;
}

export function publicUser(user) {
  return { id: String(user._id), name: user.name, email: user.email };
}

/* ---------- small helpers used by the API routes ---------- */

export function jsonError(message, status = 400, extra = {}) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export function getClientIp(request) {
  const forwarded = request.headers.get("x-forwarded-for");
  const ip = (forwarded ? forwarded.split(",")[0] : request.headers.get("x-real-ip")) || "unknown";
  return ip.trim().slice(0, 64);
}

// Reject cross-site form posts: if the browser sends an Origin header it must be this website.
export function sameOriginOk(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true; // same-origin GET-style requests and server tools
  let originHost;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  const allowed = new Set([request.headers.get("host"), request.headers.get("x-forwarded-host")].filter(Boolean));
  try {
    if (process.env.APP_URL) allowed.add(new URL(process.env.APP_URL).host);
  } catch {}
  return allowed.has(originHost);
}

// Read a JSON body safely (size limit, bad JSON -> null)
export async function readJson(request, maxBytes = 50_000) {
  try {
    const text = await request.text();
    if (text.length > maxBytes) return { tooLarge: true };
    const data = JSON.parse(text);
    return data && typeof data === "object" ? { data } : { data: null };
  } catch {
    return { data: null };
  }
}

// Wrap a route so an unexpected error becomes a clean 500 (details only go to the server log)
export function guard(handler) {
  return async (request, context) => {
    try {
      if (request.method !== "GET" && !sameOriginOk(request)) return jsonError("Request blocked.", 403);
      return await handler(request, context);
    } catch (err) {
      console.error(`[api ${request.method} ${new URL(request.url).pathname}]`, err?.message || err);
      return jsonError("Something went wrong on the server. Please try again.", 500);
    }
  };
}

export function tooMany(retryAfter) {
  const res = jsonError("Too many attempts. Please wait a little and try again.", 429, { retryAfter });
  res.headers.set("Retry-After", String(retryAfter));
  return res;
}
