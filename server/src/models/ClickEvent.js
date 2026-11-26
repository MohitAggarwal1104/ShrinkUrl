import mongoose from "mongoose";

const clickEventSchema = new mongoose.Schema(
  {
    link: { type: mongoose.Schema.Types.ObjectId, ref: "ShortUrl", required: true, index: true },
    clickedAt: { type: Date, default: Date.now, index: true },
    device: { type: String, enum: ["Mobile", "Desktop", "Tablet", "Other"], default: "Other" },
    browser: { type: String, default: "Other", maxlength: 40 },
    referrer: { type: String, default: "Direct", maxlength: 180 }
  },
  { versionKey: false }
);

clickEventSchema.index({ link: 1, clickedAt: -1 });
export default mongoose.model("ClickEvent", clickEventSchema);
