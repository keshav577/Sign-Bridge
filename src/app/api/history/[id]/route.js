import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "../../../../lib/mongodb";
import History from "../../../../models/History";
import { getSessionUser, jsonError, guard } from "../../../../lib/auth";

export const dynamic = "force-dynamic";

// DELETE /api/history/:id  -> only works on the logged-in user's own transcript
export const DELETE = guard(async (request, { params }) => {
  const user = await getSessionUser();
  if (!user) return jsonError("Please log in.", 401);

  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return jsonError("Transcript not found.", 404);

  await connectDB();
  const result = await History.deleteOne({ _id: id, userId: user._id }); // userId in the filter = cannot delete someone else's
  if (!result.deletedCount) return jsonError("Transcript not found.", 404);
  return NextResponse.json({ ok: true });
});
