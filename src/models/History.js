import mongoose from "mongoose";

const ItemSchema = new mongoose.Schema(
  {
    id: { type: String, maxlength: 64 },
    source: { type: String, maxlength: 40 },
    text: { type: String, maxlength: 2000 },
    time: { type: String, maxlength: 40 },
  },
  { _id: false }
);

const HistorySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    // Id made by the browser for one transcript. With userId it is unique, so saving the same
    // transcript twice (autosave + Save button, or a repeated migration) updates it instead of duplicating it.
    clientId: { type: String, required: true, maxlength: 64 },
    title: { type: String, default: "Conversation transcript", maxlength: 200 },
    type: { type: String, enum: ["speech-to-text", "sign-recognition", "mixed"], required: true },
    // Whole transcript as plain text (used for search and download)
    content: { type: String, default: "", maxlength: 300000 },
    // The same transcript line by line, so the History page looks exactly as before
    items: { type: [ItemSchema], default: [] },
    // When the transcript was made (kept from the browser when migrating old history)
    sessionDate: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

HistorySchema.index({ userId: 1, clientId: 1 }, { unique: true });
HistorySchema.index({ userId: 1, sessionDate: -1 });

export default mongoose.models.History || mongoose.model("History", HistorySchema);
