// Small helpers shared by the API routes.
import { ObjectId } from "mongodb";
import { isAdmin } from "./auth.js";

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function send(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(data));
}

export function getBody(req) {
  const b = req.body;
  if (!b) return {};
  if (typeof b === "string") {
    try { return JSON.parse(b); } catch { throw new HttpError(400, "Invalid JSON body"); }
  }
  return b;
}

export function requireAdmin(req) {
  if (!isAdmin(req)) throw new HttpError(401, "Please log in again");
}

// Mutating requests must be JSON (blocks plain cross-site form posts).
export function requireJson(req) {
  const ct = req.headers["content-type"] || "";
  if (!ct.includes("application/json")) throw new HttpError(415, "Expected JSON");
}

export function toId(value) {
  if (typeof value !== "string" || !ObjectId.isValid(value)) throw new HttpError(400, "Invalid id");
  return new ObjectId(value);
}

export function cleanString(value, max, field, required = false) {
  const s = typeof value === "string" ? value.trim() : value == null ? "" : String(value).trim();
  if (required && !s) throw new HttpError(400, `${field} is required`);
  if (s.length > max) throw new HttpError(400, `${field} must be under ${max} characters`);
  return s;
}

export function handler(routes) {
  return async (req, res) => {
    try {
      const fn = routes[req.method];
      if (!fn) {
        res.setHeader("Allow", Object.keys(routes).join(", "));
        throw new HttpError(405, "Method not allowed");
      }
      // DELETE has no body; browsers can't send cross-site DELETE without CORS approval anyway
      if (req.method !== "GET" && req.method !== "DELETE") requireJson(req);
      await fn(req, res);
    } catch (err) {
      if (err instanceof HttpError) return send(res, err.status, { error: err.message });
      console.error(err);
      send(res, 500, { error: "Server error. Please try again." });
    }
  };
}
