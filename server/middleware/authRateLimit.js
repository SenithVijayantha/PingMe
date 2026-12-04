import mongoose from "mongoose";
import { createHash } from "node:crypto";

const windowMs = 15 * 60 * 1000;
const attemptSchema = new mongoose.Schema({
  _id: String,
  count: Number,
  expiresAt: { type: Date, expires: 0 },
});
const AuthAttempt = mongoose.model("AuthAttempt", attemptSchema);

export function limitAuthAttempts(action, limit) {
  return async (req, res, next) => {
    try {
      const now = Date.now();
      const end = (Math.floor(now / windowMs) + 1) * windowMs;
      const address = createHash("sha256").update(req.ip).digest("hex");
      const attempt = await AuthAttempt.findOneAndUpdate(
        { _id: `${action}:${address}:${end}` },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(end) } },
        { upsert: true, new: true }
      );
      if (attempt.count > limit) {
        res.set("Retry-After", String(Math.ceil((end - now) / 1000)));
        return res.status(429).json({ success: false, message: "Too many attempts. Try again later." });
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
