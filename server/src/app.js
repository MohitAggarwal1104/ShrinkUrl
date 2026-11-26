import express from "express";
import cors from "cors";
import dns from "node:dns";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { connectDB } from "./config/db.js";
import authRoutes from "./routes/auth.js";
import urlRoutes from "./routes/urls.js";
import collectionRoutes from "./routes/collections.js";
import ShortUrl from "./models/ShortUrl.js";
import ClickEvent from "./models/ClickEvent.js";

dns.setServers(["8.8.8.8"]);
const app = express();
const allowedOrigins = ["https://shrink-url-7ja5.vercel.app", "http://localhost:5173"];
app.use(cors({ origin: allowedOrigins, methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"], allowedHeaders: ["Content-Type", "Authorization"] }));
app.use(express.json({ limit: "20kb" }));
app.use(express.urlencoded({ extended: false, limit: "10kb" }));

let connectionPromise;
async function initializeDatabase() {
  if (mongoose.connection.readyState === 1) return;
  if (!connectionPromise) connectionPromise = connectDB().catch(error => { connectionPromise = null; throw error; });
  await connectionPromise;
}
app.use(async (_req, res, next) => {
  try { await initializeDatabase(); next(); }
  catch (error) { console.error("MongoDB connection failed:", error.message); res.status(503).json({ message: "Database unavailable. Please try again later." }); }
});

app.get("/api/health", (_req, res) => res.json({ status: "ok", database: mongoose.connection.readyState === 1 ? "connected" : "disconnected" }));
app.use("/api/auth", authRoutes);
app.use("/api/urls", urlRoutes);
app.use("/api/collections", collectionRoutes);

function classifyDevice(agent = "") {
  if (/ipad|tablet|kindle/i.test(agent)) return "Tablet";
  if (/mobile|android|iphone|ipod/i.test(agent)) return "Mobile";
  if (/windows|macintosh|linux|cros/i.test(agent)) return "Desktop";
  return "Other";
}
function classifyBrowser(agent = "") {
  if (/edg\//i.test(agent)) return "Edge";
  if (/opr\//i.test(agent)) return "Opera";
  if (/firefox\//i.test(agent)) return "Firefox";
  if (/chrome\//i.test(agent) && !/edg\//i.test(agent)) return "Chrome";
  if (/safari\//i.test(agent) && !/chrome\//i.test(agent)) return "Safari";
  return "Other";
}
function getReferrer(value = "") {
  try { return value ? new URL(value).hostname.slice(0, 180) : "Direct"; }
  catch { return "Direct"; }
}
function expiredResponse(res, reason) {
  const safeReason = String(reason || "This short link is no longer available.").replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]));
  return res.status(410).type("html").send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#11101c"><title>Link unavailable · LinkLite</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;padding:24px;display:grid;place-items:center;background:radial-gradient(ellipse at 50% 0%,#29204c 0%,#151421 43%,#0d0d14 100%);font-family:Inter,ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif;color:#f8f7ff}.wrap{width:min(100%,470px)}.brand{display:flex;justify-content:center;align-items:center;gap:10px;margin-bottom:24px;color:#f7f5ff;font-size:20px;font-weight:800;letter-spacing:-.7px}.brand-mark{width:38px;height:38px;border-radius:13px;display:grid;place-items:center;background:linear-gradient(135deg,#9b83ff,#6046d8);box-shadow:0 10px 30px #7957ff55}.brand-mark svg{width:21px;height:21px}.card{position:relative;overflow:hidden;padding:38px 34px 32px;border:1px solid #ffffff1a;border-radius:26px;background:linear-gradient(160deg,#211f32f2,#171622f7);box-shadow:0 30px 90px #0008;text-align:center}.glow{position:absolute;width:210px;height:210px;left:50%;top:-155px;transform:translateX(-50%);border-radius:50%;background:#8268ff55;filter:blur(45px);pointer-events:none}.status-icon{position:relative;width:68px;height:68px;margin:0 auto 22px;border-radius:22px;display:grid;place-items:center;background:#ffb45418;border:1px solid #ffbf6540;color:#ffbd69}.status-icon svg{width:31px;height:31px}h1{position:relative;margin:0 0 11px;font-size:clamp(25px,6vw,32px);letter-spacing:-1.1px}p{margin:0;color:#b7b4c9;line-height:1.7;font-size:15px}.reason{margin-top:8px;color:#e7e3f5}.hint{margin-top:23px;padding:13px 14px;border-radius:13px;background:#ffffff08;border:1px solid #ffffff12;color:#a9a5bd;font-size:12px;line-height:1.6}.footer{margin-top:20px;text-align:center;color:#77748e;font-size:12px}.footer strong{color:#aaa3dc}
@media(max-width:480px){body{padding:18px}.card{padding:30px 22px 24px;border-radius:21px}.brand{margin-bottom:18px}}
</style></head><body><main class="wrap"><div class="brand"><span class="brand-mark"><svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round"><path d="M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1"/><path d="M14 11a5 5 0 0 0-7.1 0l-2 2a5 5 0 0 0 7.1 7.1l1.1-1.1"/></svg></span>linklite<span style="color:#9b83ff">.</span></div><section class="card"><div class="glow"></div><div class="status-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></div><h1> This link has reached its end </h1><p class="reason">${safeReason}</p><div class="hint">The link may have passed its expiry date, reached its click limit, or been deactivated by its owner.</div></section><div class="footer">Short links, thoughtfully managed · <strong>LinkLite</strong></div></main></body></html>`);
}
function passwordPage(code, error = "") {
  const safeCode = String(code).replace(/[^a-zA-Z0-9_-]/g, "");
  const message = error ? `<p class="error">${error}</p>` : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Protected link · LinkLite</title><style>*{box-sizing:border-box}body{font-family:Inter,Arial,sans-serif;background:linear-gradient(135deg,#f2efff,#f8f9fc);display:grid;place-items:center;min-height:100vh;margin:0;color:#24223d}.card{width:min(92vw,420px);background:#fff;border:1px solid #ebe8fa;border-radius:22px;padding:34px;box-shadow:0 18px 55px #30206a12;text-align:center}.lock{font-size:34px}.muted{color:#777b92;line-height:1.6}input{width:100%;padding:14px;border:1px solid #dedced;border-radius:11px;margin:16px 0;font-size:16px}button{width:100%;border:0;border-radius:11px;background:#6554df;color:white;padding:14px;font-weight:700;font-size:15px;cursor:pointer}.error{color:#c03952;font-size:13px}</style></head><body><main class="card"><div class="lock">🔒</div><h1>This link is password protected</h1><p class="muted">Enter the password provided by the link owner to continue.</p>${message}<form method="post" action="/${safeCode}/unlock"><input type="password" name="password" placeholder="Enter link password" minlength="4" maxlength="72" required autofocus><button type="submit">Unlock destination</button></form><p class="muted">Powered by LinkLite</p></main></body></html>`;
}

async function redirectIfAllowed(req, res, code, passwordAttempt = null) {
  const now = new Date();
  const existing = await ShortUrl.findOne({ code }).select("+passwordHash");
  if (!existing) return res.status(404).send("This short link does not exist.");
  if (existing.isActive === false) return expiredResponse(res, "The owner has deactivated this link.");
  if (existing.expiresAt && existing.expiresAt <= now) {
    await ShortUrl.updateOne({ _id: existing._id }, { $set: { isActive: false } });
    return expiredResponse(res, "This short link has expired.");
  }
  if (existing.maxClicks != null && existing.clicks >= existing.maxClicks) {
    await ShortUrl.updateOne({ _id: existing._id }, { $set: { isActive: false } });
    return expiredResponse(res, "This short link has reached its maximum number of clicks.");
  }
  if (existing.passwordHash) {
    if (passwordAttempt === null) return res.status(200).type("html").send(passwordPage(code));
    const valid = await bcrypt.compare(String(passwordAttempt), existing.passwordHash);
    if (!valid) return res.status(401).type("html").send(passwordPage(code, "Incorrect password. Please try again."));
  }

  // Atomically increment clicks only if the usage limit is still available.
  const link = await ShortUrl.findOneAndUpdate(
    { _id: existing._id, isActive: { $ne: false }, $and: [
      { $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }] },
      { $or: [{ maxClicks: null }, { maxClicks: { $exists: false } }, { $expr: { $lt: ["$clicks", "$maxClicks"] } }] }
    ] },
    { $inc: { clicks: 1 } },
    { new: true }
  );
  if (!link) return expiredResponse(res, "This link has expired or reached its usage limit.");

  const agent = req.get("user-agent") || "";
  try {
    await ClickEvent.create({ link: link._id, device: classifyDevice(agent), browser: classifyBrowser(agent), referrer: getReferrer(req.get("referer") || "") });
  } catch (error) { console.error("Could not record click analytics:", error.message); }

  if (link.maxClicks != null && link.clicks >= link.maxClicks) await ShortUrl.updateOne({ _id: link._id }, { $set: { isActive: false } });
  return res.redirect(302, link.originalUrl);
}

app.get("/:code", async (req, res, next) => {
  try {
    const code = String(req.params.code || "").toLowerCase();
    if (code === "api" || code.includes(".")) return res.status(404).send("Not found");
    return await redirectIfAllowed(req, res, code);
  } catch (error) { next(error); }
});
app.post("/:code/unlock", async (req, res, next) => {
  try {
    const code = String(req.params.code || "").toLowerCase();
    if (code === "api" || code.includes(".")) return res.status(404).send("Not found");
    return await redirectIfAllowed(req, res, code, req.body.password || "");
  } catch (error) { next(error); }
});

app.use((_req, res) => res.status(404).json({ message: "Route not found." }));
app.use((error, _req, res, _next) => { console.error("Server error:", error); res.status(500).json({ message: "Something went wrong on the server." }); });
export default app;
