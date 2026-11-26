import { Router } from "express";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import ShortUrl from "../models/ShortUrl.js";
import Collection from "../models/Collection.js";
import ClickEvent from "../models/ClickEvent.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
const ALIAS_RE = /^[a-zA-Z0-9_-]{3,30}$/;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

function pagination(query) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number.parseInt(query.limit, 10) || DEFAULT_LIMIT));
  return { page, limit, skip: (page - 1) * limit };
}

function validHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch { return false; }
}

function makeCode() {
  return crypto.randomBytes(5).toString("base64url").slice(0, 7).toLowerCase();
}

function linkStatusExpression(now = new Date()) {
  return {
    $and: [
      { isActive: { $ne: false } },
      { $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }] },
      { $or: [{ maxClicks: null }, { maxClicks: { $exists: false } }, { $expr: { $lt: ["$clicks", "$maxClicks"] } }] }
    ]
  };
}

function safeLinkQuery(query) {
  const { page, limit, skip } = pagination(query);
  const filter = {};
  const q = String(query.q || "").trim().slice(0, 120);
  if (q) {
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    filter.$or = [{ code: regex }, { originalUrl: regex }, { title: regex }, { description: regex }, { tags: regex }];
  }
  if (query.visibility === "public") filter.visibility = "public";
  if (query.visibility === "private") filter.$and = [...(filter.$and || []), { $or: [{ visibility: "private" }, { visibility: { $exists: false } }, { visibility: null }] }];
  if (query.collectionId && mongoose.isValidObjectId(query.collectionId)) filter.collectionId = query.collectionId;
  if (query.status === "active") filter.$and = [...(filter.$and || []), ...linkStatusExpression().$and];
  if (query.status === "expired") filter.expiresAt = { $lte: new Date() };
  if (query.status === "deactivated") filter.$and = [...(filter.$and || []), { $or: [{ isActive: false }, { $expr: { $and: [{ $ne: ["$maxClicks", null] }, { $gte: ["$clicks", "$maxClicks"] }] } }] }];
  const sort = query.sort === "oldest" ? { createdAt: 1 } : query.sort === "clicks" ? { clicks: -1, createdAt: -1 } : { createdAt: -1 };
  return { page, limit, skip, filter, sort };
}

router.get("/check-alias", requireAuth, async (req, res, next) => {
  try {
    const alias = String(req.query.alias || "").trim().toLowerCase();
    if (!alias) return res.json({ available: false, message: "Enter a custom alias." });
    if (!ALIAS_RE.test(alias)) return res.json({ available: false, message: "Use 3–30 letters, numbers, hyphens, or underscores." });
    const exists = await ShortUrl.exists({ code: alias });
    res.json({ available: !exists, message: exists ? "This alias is already taken." : "This alias is available." });
  } catch (error) { next(error); }
});

router.post("/", requireAuth, async (req, res, next) => {
  try {
    const originalUrl = String(req.body.originalUrl || "").trim();
    const requestedAlias = String(req.body.alias || "").trim().toLowerCase();
    if (!validHttpUrl(originalUrl)) return res.status(400).json({ message: "Enter a valid URL starting with http:// or https://." });

    let maxClicks = null;
    if (req.body.maxClicks !== undefined && req.body.maxClicks !== null && req.body.maxClicks !== "") {
      maxClicks = Number(req.body.maxClicks);
      if (!Number.isInteger(maxClicks) || maxClicks < 1 || maxClicks > 10000) return res.status(400).json({ message: "Maximum clicks must be between 1 and 10,000." });
    }
    let expiresAt = null;
    if (req.body.expiresAt) {
      expiresAt = new Date(req.body.expiresAt);
      if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date()) return res.status(400).json({ message: "Expiry must be a valid future date and time." });
    }
    if (req.body.visibility !== undefined && !["private", "public"].includes(req.body.visibility)) return res.status(400).json({ message: "Visibility must be private or public." });
    const visibility = req.body.visibility === "public" ? "public" : "private";
    const title = String(req.body.title || "").trim().slice(0, 120);
    const description = String(req.body.description || "").trim().slice(0, 500);
    const tags = [...new Set((Array.isArray(req.body.tags) ? req.body.tags : String(req.body.tags || "").split(",")).map(t => String(t).trim().toLowerCase()).filter(Boolean).map(t => t.slice(0, 30)))].slice(0, 10);

    let selectedCollectionId = null;
    if (req.body.collectionId) {
      if (!mongoose.isValidObjectId(req.body.collectionId)) return res.status(400).json({ message: "Invalid collection." });
      const ownedCollection = await Collection.exists({ _id: req.body.collectionId, user: req.userId });
      if (!ownedCollection) return res.status(404).json({ message: "Collection not found." });
      selectedCollectionId = req.body.collectionId;
    }

    let passwordHash = null;
    const password = String(req.body.password || "");
    if (password) {
      if (password.length < 4 || password.length > 72) return res.status(400).json({ message: "Link password must be 4–72 characters." });
      passwordHash = await bcrypt.hash(password, 12);
    }

    let code = requestedAlias;
    if (code) {
      if (!ALIAS_RE.test(code)) return res.status(400).json({ message: "Custom alias must be 3–30 letters, numbers, hyphens, or underscores." });
      if (await ShortUrl.exists({ code })) return res.status(409).json({ message: "That alias is already taken. Choose another." });
    } else {
      let attempts = 0;
      do { code = makeCode(); attempts += 1; } while (await ShortUrl.exists({ code }) && attempts < 8);
      if (await ShortUrl.exists({ code })) return res.status(503).json({ message: "Could not create a unique short link. Try again." });
    }

    const link = await ShortUrl.create({ originalUrl, code, title, description, tags, visibility, collectionId: selectedCollectionId, passwordHash, maxClicks, expiresAt, isActive: true, user: req.userId });
    const result = link.toObject();
    delete result.passwordHash;
    res.status(201).json({ link: result });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: "That short alias or collection name is already in use." });
    next(error);
  }
});

// Explore is intentionally public-only. Older records without visibility are private by default.
router.get("/public", async (req, res, next) => {
  try {
    const { page, limit, skip, filter, sort } = safeLinkQuery({ ...req.query, visibility: "public" });
    filter.visibility = "public";
    const [links, total] = await Promise.all([
      ShortUrl.find(filter).sort(sort).skip(skip).limit(limit).select("originalUrl code title description tags visibility clicks maxClicks expiresAt isActive createdAt").select("+passwordHash").lean(),
      ShortUrl.countDocuments(filter)
    ]);
    const safeLinks = links.map(link => { const hasPassword = Boolean(link.passwordHash); delete link.passwordHash; return { ...link, hasPassword }; });
    res.json({ links: safeLinks, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
});

router.get("/my", requireAuth, async (req, res, next) => {
  try {
    const { page, limit, skip, filter, sort } = safeLinkQuery(req.query);
    filter.user = req.userId;
    const [links, total] = await Promise.all([
      ShortUrl.find(filter).sort(sort).skip(skip).limit(limit).select("+passwordHash").populate("collectionId", "name").lean(),
      ShortUrl.countDocuments(filter)
    ]);
    const safeLinks = links.map(link => { const hasPassword = Boolean(link.passwordHash); delete link.passwordHash; return { ...link, hasPassword }; });
    res.json({ links: safeLinks, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
});

router.get("/analytics", requireAuth, async (req, res, next) => {
  try {
    const [links, allOwnedLinks] = await Promise.all([
      ShortUrl.find({ user: req.userId }).select("_id code title clicks createdAt").sort({ clicks: -1 }).limit(8).lean(),
      ShortUrl.find({ user: req.userId }).distinct("_id")
    ]);
    const ids = allOwnedLinks;
    const since = new Date(Date.now() - 29 * 24 * 60 * 60 * 1000);
    const [daily, devices, browsers, referrers, totals] = await Promise.all([
      ClickEvent.aggregate([{ $match: { link: { $in: ids }, clickedAt: { $gte: since } } }, { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$clickedAt" } }, clicks: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
      ClickEvent.aggregate([{ $match: { link: { $in: ids } } }, { $group: { _id: "$device", clicks: { $sum: 1 } } }, { $sort: { clicks: -1 } }]),
      ClickEvent.aggregate([{ $match: { link: { $in: ids } } }, { $group: { _id: "$browser", clicks: { $sum: 1 } } }, { $sort: { clicks: -1 } }]),
      ClickEvent.aggregate([{ $match: { link: { $in: ids } } }, { $group: { _id: "$referrer", clicks: { $sum: 1 } } }, { $sort: { clicks: -1 } }, { $limit: 6 }]),
      ShortUrl.aggregate([{ $match: { user: new mongoose.Types.ObjectId(req.userId) } }, { $group: { _id: null, totalLinks: { $sum: 1 }, totalClicks: { $sum: "$clicks" }, publicLinks: { $sum: { $cond: [{ $eq: ["$visibility", "public"] }, 1, 0] } }, privateLinks: { $sum: { $cond: [{ $ne: ["$visibility", "public"] }, 1, 0] } } } }])
    ]);
    res.json({ summary: totals[0] || { totalLinks: 0, totalClicks: 0, publicLinks: 0, privateLinks: 0 }, daily, devices, browsers, referrers, topLinks: links });
  } catch (error) { next(error); }
});

router.patch("/:id", requireAuth, async (req, res, next) => {
  try {
    const allowed = {};
    if (req.body.originalUrl !== undefined) {
      const originalUrl = String(req.body.originalUrl || "").trim();
      if (!validHttpUrl(originalUrl)) return res.status(400).json({ message: "Enter a valid URL starting with http:// or https://." });
      allowed.originalUrl = originalUrl;
    }
    if (req.body.code !== undefined) {
      const code = String(req.body.code || "").trim().toLowerCase();
      if (!ALIAS_RE.test(code)) return res.status(400).json({ message: "Short URL alias must contain 3–30 letters, numbers, hyphens, or underscores." });
      const collision = await ShortUrl.exists({ code, _id: { $ne: req.params.id } });
      if (collision) return res.status(409).json({ message: "That short URL is already in use. Choose another alias." });
      allowed.code = code;
    }
    if (req.body.maxClicks !== undefined) {
      if (req.body.maxClicks === null || req.body.maxClicks === "") allowed.maxClicks = null;
      else {
        const maxClicks = Number(req.body.maxClicks);
        if (!Number.isInteger(maxClicks) || maxClicks < 1 || maxClicks > 10000) return res.status(400).json({ message: "Maximum clicks must be between 1 and 10,000." });
        allowed.maxClicks = maxClicks;
      }
    }
    if (req.body.expiresAt !== undefined) {
      if (req.body.expiresAt === null || req.body.expiresAt === "") allowed.expiresAt = null;
      else {
        const expiresAt = new Date(req.body.expiresAt);
        if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date()) return res.status(400).json({ message: "Expiry must be a valid future date and time." });
        allowed.expiresAt = expiresAt;
      }
    }
    if (req.body.visibility !== undefined) {
      if (!["private", "public"].includes(req.body.visibility)) return res.status(400).json({ message: "Visibility must be private or public." });
      allowed.visibility = req.body.visibility;
    }
    if (req.body.title !== undefined) allowed.title = String(req.body.title).trim().slice(0, 120);
    if (req.body.description !== undefined) allowed.description = String(req.body.description).trim().slice(0, 500);
    if (req.body.tags !== undefined) allowed.tags = [...new Set((Array.isArray(req.body.tags) ? req.body.tags : String(req.body.tags).split(",")).map(x => String(x).trim().toLowerCase()).filter(Boolean).map(x => x.slice(0, 30)))].slice(0, 10);
    if (req.body.collectionId !== undefined) {
      if (req.body.collectionId === null || req.body.collectionId === "") allowed.collectionId = null;
      else {
        const owned = await Collection.exists({ _id: req.body.collectionId, user: req.userId });
        if (!owned) return res.status(404).json({ message: "Collection not found." });
        allowed.collectionId = req.body.collectionId;
      }
    }
    if (req.body.password !== undefined) {
      const password = String(req.body.password || "");
      if (!password) allowed.passwordHash = null;
      else {
        if (password.length < 4 || password.length > 72) return res.status(400).json({ message: "Password must be 4–72 characters." });
        allowed.passwordHash = await bcrypt.hash(password, 12);
      }
    }
    // Editing the expiry or usage limit is an explicit owner action that can reactivate a link.
    // The redirect handler still enforces both limits before every visit.
    if (allowed.expiresAt !== undefined || allowed.maxClicks !== undefined) allowed.isActive = true;
    const link = await ShortUrl.findOneAndUpdate({ _id: req.params.id, user: req.userId }, { $set: allowed }, { new: true, runValidators: true }).select("-passwordHash").populate("collectionId", "name");
    if (!link) return res.status(404).json({ message: "Link not found." });
    res.json({ link });
  } catch (error) { next(error); }
});

router.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const deleted = await ShortUrl.findOneAndDelete({ _id: req.params.id, user: req.userId });
    if (!deleted) return res.status(404).json({ message: "Link not found." });
    await ClickEvent.deleteMany({ link: deleted._id });
    res.json({ message: "Link deleted." });
  } catch (error) { next(error); }
});

export default router;
