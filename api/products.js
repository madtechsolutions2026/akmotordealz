// GET    /api/products                -> public list (?category=<slug> optional)
// GET    /api/products?id=...         -> single product
// POST   /api/products                -> admin: create
// PUT    /api/products?id=...         -> admin: full update
// PATCH  /api/products?id=...         -> admin: { status } quick stock toggle
// DELETE /api/products?id=...         -> admin (also removes its photos)
import { destroyImage, isOurImage } from "../lib/cloudinary.js";
import { getDb } from "../lib/db.js";
import { cleanString, getBody, handler, HttpError, requireAdmin, send, toId } from "../lib/http.js";

const STATUSES = ["available", "sold"];
const MAX_IMAGES = 8;

async function readProduct(db, body) {
  const name = cleanString(body.name, 120, "Product name", true);
  const categoryId = toId(body.categoryId);
  if (!(await db.collection("categories").findOne({ _id: categoryId }))) throw new HttpError(400, "Pick a valid category");

  let price = null;
  if (body.price !== "" && body.price != null) {
    price = Number(body.price);
    if (!Number.isFinite(price) || price < 0 || price > 1e8) throw new HttpError(400, "Price must be a positive number");
    price = Math.round(price);
  }

  let quantity = body.quantity === "" || body.quantity == null ? 1 : Number(body.quantity);
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 100000) throw new HttpError(400, "Quantity must be a whole number");

  const status = STATUSES.includes(body.status) ? body.status : "available";

  const images = Array.isArray(body.images) ? body.images : [];
  if (images.length > MAX_IMAGES) throw new HttpError(400, `Max ${MAX_IMAGES} photos per product`);
  if (!images.every(isOurImage)) throw new HttpError(400, "Invalid image");

  return {
    name,
    categoryId,
    price,
    quantity,
    status,
    condition: cleanString(body.condition, 40, "Condition"),
    carModel: cleanString(body.carModel, 120, "Car model"),
    description: cleanString(body.description, 2000, "Description"),
    images: images.map((i) => ({ url: i.url, publicId: i.publicId })),
  };
}

function toPublic(p, catMap) {
  const c = catMap.get(String(p.categoryId));
  return {
    id: String(p._id),
    name: p.name,
    categoryId: String(p.categoryId),
    category: c ? { name: c.name, slug: c.slug } : null,
    price: p.price ?? null,
    quantity: p.quantity ?? 1,
    status: p.status || "available",
    condition: p.condition || "",
    carModel: p.carModel || "",
    description: p.description || "",
    images: p.images || [],
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

async function categoryMap(db) {
  const cats = await db.collection("categories").find().toArray();
  return new Map(cats.map((c) => [String(c._id), c]));
}

export default handler({
  GET: async (req, res) => {
    const db = await getDb();
    const catMap = await categoryMap(db);
    res.setHeader("Cache-Control", "public, s-maxage=15, stale-while-revalidate=60");

    if (req.query.id) {
      const p = await db.collection("products").findOne({ _id: toId(req.query.id) });
      if (!p) throw new HttpError(404, "Product not found");
      return send(res, 200, toPublic(p, catMap));
    }

    const filter = {};
    if (req.query.category) {
      const cat = [...catMap.values()].find((c) => c.slug === req.query.category);
      if (!cat) return send(res, 200, []);
      filter.categoryId = cat._id;
    }
    // available first, newest first
    const list = await db.collection("products").find(filter).sort({ status: 1, createdAt: -1 }).limit(500).toArray();
    send(res, 200, list.map((p) => toPublic(p, catMap)));
  },

  POST: async (req, res) => {
    requireAdmin(req);
    const db = await getDb();
    const data = await readProduct(db, getBody(req));
    const now = new Date();
    const doc = { ...data, createdAt: now, updatedAt: now };
    const { insertedId } = await db.collection("products").insertOne(doc);
    send(res, 201, toPublic({ _id: insertedId, ...doc }, await categoryMap(db)));
  },

  PUT: async (req, res) => {
    requireAdmin(req);
    const db = await getDb();
    const _id = toId(req.query.id);
    const existing = await db.collection("products").findOne({ _id });
    if (!existing) throw new HttpError(404, "Product not found");

    const data = await readProduct(db, getBody(req));
    const updated = await db.collection("products").findOneAndUpdate(
      { _id }, { $set: { ...data, updatedAt: new Date() } }, { returnDocument: "after" }
    );

    // delete photos that were removed from this product
    const kept = new Set(data.images.map((i) => i.publicId));
    await Promise.all((existing.images || []).filter((i) => !kept.has(i.publicId)).map((i) => destroyImage(i.publicId)));

    send(res, 200, toPublic(updated, await categoryMap(db)));
  },

  PATCH: async (req, res) => {
    requireAdmin(req);
    const db = await getDb();
    const _id = toId(req.query.id);
    const { status } = getBody(req);
    if (!STATUSES.includes(status)) throw new HttpError(400, "Invalid status");
    const r = await db.collection("products").updateOne({ _id }, { $set: { status, updatedAt: new Date() } });
    if (!r.matchedCount) throw new HttpError(404, "Product not found");
    send(res, 200, { ok: true, status });
  },

  DELETE: async (req, res) => {
    requireAdmin(req);
    const db = await getDb();
    const _id = toId(req.query.id);
    const p = await db.collection("products").findOneAndDelete({ _id });
    if (!p) throw new HttpError(404, "Product not found");
    await Promise.all((p.images || []).map((i) => destroyImage(i.publicId)));
    send(res, 200, { ok: true });
  },
});
