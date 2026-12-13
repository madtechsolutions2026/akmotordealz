// Shared MongoDB connection.
// Serverless functions are re-created often, so the client is cached on globalThis
// and reused across invocations instead of opening a new connection every request.
import { MongoClient } from "mongodb";

const cache = globalThis.__akMongo || (globalThis.__akMongo = { promise: null, indexed: false });

export async function getDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set");

  if (!cache.promise) {
    cache.promise = new MongoClient(uri, { maxPoolSize: 5 })
      .connect()
      .catch((err) => {
        cache.promise = null; // allow retry on next request
        throw err;
      });
  }

  const client = await cache.promise;
  const db = client.db(process.env.MONGODB_DB || "akmotordealz");

  if (!cache.indexed) {
    cache.indexed = true;
    await Promise.all([
      db.collection("categories").createIndex({ slug: 1 }, { unique: true }),
      db.collection("products").createIndex({ categoryId: 1, createdAt: -1 }),
    ]).catch(() => { cache.indexed = false; });
  }

  return db;
}
