// GET  /api/auth                      -> { authenticated }
// POST /api/auth { action: "login", password }
// POST /api/auth { action: "logout" }
import { checkPassword, clearAuthCookie, isAdmin, setAuthCookie } from "../lib/auth.js";
import { getBody, handler, HttpError, send } from "../lib/http.js";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export default handler({
  GET: async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    send(res, 200, { authenticated: isAdmin(req) });
  },

  POST: async (req, res) => {
    const { action, password } = getBody(req);

    if (action === "logout") {
      clearAuthCookie(res);
      return send(res, 200, { ok: true });
    }

    if (action === "login") {
      if (!checkPassword(password)) {
        await wait(1000); // slows down password guessing
        throw new HttpError(401, "Wrong password");
      }
      setAuthCookie(res);
      return send(res, 200, { ok: true });
    }

    throw new HttpError(400, "Unknown action");
  },
});
