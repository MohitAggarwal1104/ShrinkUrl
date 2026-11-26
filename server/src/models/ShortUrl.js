import mongoose from "mongoose";

const shortUrlSchema = new mongoose.Schema(
  {
    originalUrl: { type: String, required: true, trim: true, maxlength: 4096 },
    code: { type: String, required: true, unique: true, trim: true, lowercase: true },
    title: { type: String, trim: true, maxlength: 120, default: "" },
    description: { type: String, trim: true, maxlength: 500, default: "" },
    tags: [{ type: String, trim: true, lowercase: true, maxlength: 30 }],
    visibility: { type: String, enum: ["private", "public"], default: "private", index: true },
    collectionId: { type: mongoose.Schema.Types.ObjectId, ref: "Collection", default: null, index: true },
    passwordHash: { type: String, default: null, select: false },
    clicks: { type: Number, default: 0, min: 0 },
    maxClicks: { type: Number, default: null, min: 1 },
    expiresAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true }
  },
  { timestamps: true }
);

shortUrlSchema.index({ user: 1, createdAt: -1 });
shortUrlSchema.index({ visibility: 1, createdAt: -1 });
shortUrlSchema.index({ user: 1, collectionId: 1 });

export default mongoose.model("ShortUrl", shortUrlSchema);
