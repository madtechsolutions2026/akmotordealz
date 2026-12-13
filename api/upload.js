// POST /api/upload { action: "sign" }               -> signed params for a direct Cloudinary upload
// POST /api/upload { action: "discard", publicId }  -> delete a photo uploaded but never saved
import { destroyImage, uploadSignature } from "../lib/cloudinary.js";
import { getDb } from "../lib/db.js";
import { getBody, handler, HttpError, requireAdmin, send } from "../lib/http.js";

export default handler({
  POST: async (req, res) => {
    requireAdmin(req);
    const { action, publicId } = getBody(req);

    if (action === "sign") return send(res, 200, uploadSignature());

    if (action === "discard") {
      // never delete a photo that a saved product is still using
      const db = await getDb();
      const used = await db.collection("products").findOne({ "images.publicId": publicId });
      if (!used) await destroyImage(publicId);
      return send(res, 200, { ok: true });
    }

    throw new HttpError(400, "Unknown action");
  },
});
