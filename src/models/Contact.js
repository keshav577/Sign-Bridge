import mongoose from "mongoose";

const ContactSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, index: true },
    subject: { type: String, required: true, trim: true, maxlength: 150 },
    message: { type: String, required: true, trim: true, maxlength: 3000 },
    emailSent: { type: Boolean, default: false }, // whether the admin notification email went out
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export default mongoose.models.Contact || mongoose.model("Contact", ContactSchema);
