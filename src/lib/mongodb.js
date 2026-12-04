import mongoose from "mongoose";

/* =====================================================================
   MongoDB connection with reuse.
   Next.js can load this file many times (hot reload, many requests), so the
   connection is kept on `global` and re-used instead of opening a new one.
   ===================================================================== */

let cached = global._signbridgeMongoose;
if (!cached) cached = global._signbridgeMongoose = { conn: null, promise: null };

export async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set. Add it to .env.local (or to Render > Environment).");

  if (cached.conn) return cached.conn;
  if (!cached.promise) {
    cached.promise = mongoose
      .connect(uri, { bufferCommands: false, serverSelectionTimeoutMS: 10000, maxPoolSize: 10 })
      .then((m) => m);
  }
  try {
    cached.conn = await cached.promise;
  } catch (err) {
    cached.promise = null; // allow a retry on the next request
    throw err;
  }
  return cached.conn;
}
