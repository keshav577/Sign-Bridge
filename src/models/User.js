import mongoose from "mongoose";

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, unique: true },
    // bcrypt hash. Never the real password. Not returned by queries unless asked for.
    passwordHash: { type: String, required: true, select: false },
    // Raised when the password is reset, which signs the user out on every device.
    tokenVersion: { type: Number, default: 0 },
    // Password reset: only a SHA-256 hash of the emailed token is stored.
    resetTokenHash: { type: String, select: false, index: true, sparse: true },
    resetTokenExpiry: { type: Date, select: false },
  },
  { timestamps: true } // createdAt + updatedAt
);

export default mongoose.models.User || mongoose.model("User", UserSchema);
