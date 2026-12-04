import { NextResponse } from "next/server";
import { getSessionUser, publicUser, jsonError, guard, clearSessionCookie } from "../../../../lib/auth";

export const dynamic = "force-dynamic";

export const GET = guard(async () => {
  const user = await getSessionUser();
  if (!user) return clearSessionCookie(jsonError("Not logged in.", 401));
  const res = NextResponse.json({ user: publicUser(user) });
  res.headers.set("Cache-Control", "no-store");
  return res;
});
