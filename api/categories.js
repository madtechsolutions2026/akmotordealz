// GET    /api/categories              -> public list (with product counts)
// POST   /api/categories              -> admin: { name, description }
// PUT    /api/categories?id=...       -> admin: { name, description, order }
// DELETE /api/categories?id=...       -> admin (only if no products use it)
import { getDb } from "../lib/db.js";
import { cleanString, getBody, handler, HttpError, requireAdmin, send, toId } from "../lib/http.js";

function slugify(name) {
  return name.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "category";
}

function readCategory(body) {
  const name = cleanString(body.name, 60, "Category name", true);
  const description = cleanString(body.description, 300, "Description");
  const order = Number.isFinite(Number(body.order)) ? Math.max(0, Math.min(999, Math.round(Number(body.order)))) : 0;
  return { name, description, order };
}

async function uniqueSlug(db, name, excludeId) {
  const base = slugify(name);
  let slug = base;
  for (let i = 2; ; i++) {
    const clash = await db.collection("categories").findOne({ slug, ...(excludeId ? { _id: { $ne: excludeId } } : {}) });
    if (!clash) return slug;
    slug = `${base}-${i}`;
  }
}

export default handler({
  GET: async (req, res) => {
    const db = await getDb();
    const cats = await db.collection("categories").find().sort({ order: 1, name: 1 }).toArray();
    const counts = await db.collection("products").aggregate([{ $group: { _id: "$categoryId", n: { $sum: 1 } } }]).toArray();
    const countMap = new Map(counts.map((c) => [String(c._id), c.n]));

    res.setHeader("Cache-Control", "public, s-maxage=15, stale-while-revalidate=60");
    send(res, 200, cats.map((c) => ({
      id: String(c._id), name: c.name, slug: c.slug, description: c.description || "",
      order: c.order || 0, productCount: countMap.get(String(c._id)) || 0,
    })));
  },

  POST: async (req, res) => {
    requireAdmin(req);
    const db = await getDb();
    const data = readCategory(getBody(req));
    const doc = { ...data, slug: await uniqueSlug(db, data.name), createdAt: new Date(), updatedAt: new Date() };
    const { insertedId } = await db.collection("categories").insertOne(doc);
    send(res, 201, { id: String(insertedId), ...data, slug: doc.slug, productCount: 0 });
  },

  PUT: async (req, res) => {
    requireAdmin(req);
    const db = await getDb();
    const _id = toId(req.query.id);
    const data = readCategory(getBody(req));
    const slug = await uniqueSlug(db, data.name, _id);
    const r = await db.collection("categories").updateOne({ _id }, { $set: { ...data, slug, updatedAt: new Date() } });
    if (!r.matchedCount) throw new HttpError(404, "Category not found");
    send(res, 200, { id: String(_id), ...data, slug });
  },

  DELETE: async (req, res) => {
    requireAdmin(req);
    const db = await getDb();
    const _id = toId(req.query.id);
    const inUse = await db.collection("products").countDocuments({ categoryId: _id });
    if (inUse) throw new HttpError(409, `This category still has ${inUse} product(s). Move or delete them first.`);
    const r = await db.collection("categories").deleteOne({ _id });
    if (!r.deletedCount) throw new HttpError(404, "Category not found");
    send(res, 200, { ok: true });
  },
});
