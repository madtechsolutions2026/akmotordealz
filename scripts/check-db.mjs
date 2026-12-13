// Quick connection test: npm install, then: node scripts/check-db.mjs
import fs from "node:fs";
import dns from "node:dns";

// Some ISPs (Jio/Airtel) block SRV lookups used by mongodb+srv:// - use public DNS for this local test.
// Not needed on Vercel.
dns.setServers(["8.8.8.8", "1.1.1.1"]);
import { MongoClient } from "mongodb";

const env = Object.fromEntries(
  fs.readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()])
);

const client = new MongoClient(env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
try {
  await client.connect();
  const db = client.db(env.MONGODB_DB || "akmotordealz");
  await db.command({ ping: 1 });
  const cols = await db.listCollections().toArray();
  console.log("✅ Connected to MongoDB. Collections:", cols.map((c) => c.name).join(", ") || "(none yet - normal)");
} catch (e) {
  console.log("❌ Connection failed:", e.message);
  if (/auth/i.test(e.message)) console.log("→ Username/password wrong in .env.local");
  if (/ENOTFOUND|querySrv/i.test(e.message)) console.log("→ Check the cluster address, or your network/DNS");
  if (/timed out|Server selection/i.test(e.message)) console.log("→ Your IP isn't allowed: Atlas > Network Access");
} finally {
  await client.close();
}
