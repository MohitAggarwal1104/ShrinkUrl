import { Router } from "express";
import mongoose from "mongoose";
import Collection from "../models/Collection.js";
import ShortUrl from "../models/ShortUrl.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const collections = await Collection.aggregate([
      { $match: { user: new mongoose.Types.ObjectId(req.userId) } },
      { $lookup: { from: "shorturls", localField: "_id", foreignField: "collectionId", as: "links" } },
      { $project: { name: 1, description: 1, createdAt: 1, linkCount: { $size: "$links" } } },
      { $sort: { name: 1 } }
    ]);
    res.json({ collections });
  } catch (error) { next(error); }
});

router.post("/", async (req, res, next) => {
  try {
    const name = String(req.body.name || "").trim();
    if (!name || name.length > 60) return res.status(400).json({ message: "Collection name must be 1–60 characters." });
    const collection = await Collection.create({ name, description: String(req.body.description || "").trim().slice(0, 240), user: req.userId });
    res.status(201).json({ collection: { ...collection.toObject(), linkCount: 0 } });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: "You already have a collection with that name." });
    next(error);
  }
});

router.patch("/:id", async (req, res, next) => {
  try {
    const update = {};
    if (req.body.name !== undefined) {
      const name = String(req.body.name).trim();
      if (!name || name.length > 60) return res.status(400).json({ message: "Collection name must be 1–60 characters." });
      update.name = name;
    }
    if (req.body.description !== undefined) update.description = String(req.body.description).trim().slice(0, 240);
    const collection = await Collection.findOneAndUpdate({ _id: req.params.id, user: req.userId }, { $set: update }, { new: true, runValidators: true });
    if (!collection) return res.status(404).json({ message: "Collection not found." });
    res.json({ collection });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: "A collection with that name already exists." });
    next(error);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const collection = await Collection.findOneAndDelete({ _id: req.params.id, user: req.userId });
    if (!collection) return res.status(404).json({ message: "Collection not found." });
    await ShortUrl.updateMany({ user: req.userId, collectionId: collection._id }, { $set: { collectionId: null } });
    res.json({ message: "Collection deleted. Links were kept in My Links." });
  } catch (error) { next(error); }
});

export default router;
