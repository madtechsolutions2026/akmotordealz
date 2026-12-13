// Cloudinary signed uploads (browser uploads directly to Cloudinary, so photos
// never pass through Vercel's 4.5 MB request limit) and image deletion.
import crypto from "node:crypto";

export const FOLDER = "ak-motordealz/stock";

function config() {
  const { CLOUDINARY_CLOUD_NAME: cloudName, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: apiSecret } = process.env;
  if (!cloudName || !apiKey || !apiSecret) throw new Error("Cloudinary env vars are not set");
  return { cloudName, apiKey, apiSecret };
}

function signature(params, apiSecret) {
  const str = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join("&");
  return crypto.createHash("sha1").update(str + apiSecret).digest("hex");
}

export function uploadSignature() {
  const { cloudName, apiKey, apiSecret } = config();
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { folder: FOLDER, timestamp };
  return { cloudName, apiKey, timestamp, folder: FOLDER, signature: signature(params, apiSecret) };
}

export function isOurImage(img) {
  const { cloudName } = config();
  return (
    img && typeof img.url === "string" && typeof img.publicId === "string" &&
    img.url.startsWith(`https://res.cloudinary.com/${cloudName}/`) &&
    img.publicId.startsWith(FOLDER + "/") &&
    img.url.length < 500 && img.publicId.length < 200
  );
}

export async function destroyImage(publicId) {
  if (typeof publicId !== "string" || !publicId.startsWith(FOLDER + "/")) return;
  const { cloudName, apiKey, apiSecret } = config();
  const timestamp = Math.floor(Date.now() / 1000);
  const body = new URLSearchParams({
    public_id: publicId,
    timestamp: String(timestamp),
    api_key: apiKey,
    signature: signature({ public_id: publicId, timestamp }, apiSecret),
  });
  try {
    await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`, { method: "POST", body });
  } catch (err) {
    console.error("Cloudinary delete failed", publicId, err); // best effort
  }
}
