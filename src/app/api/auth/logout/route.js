import { NextResponse } from "next/server";
import { clearSessionCookie, guard } from "../../../../lib/auth";

export const dynamic = "force-dynamic";

export const POST = guard(async () => clearSessionCookie(NextResponse.json({ ok: true })));
