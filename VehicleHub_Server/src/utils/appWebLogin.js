// VehicleHub/VehicleHub_Server/src/utils/appWebLogin.js
// ============================================================
// "Open VehicleHub" in the Motor Konnect app: a link that signs the app seller in on the website,
// with the same account (same vehicles, requests and chats).
//
//   1. app -> Motor Konnect server -> POST /api/partner/seller/web-login   (partner key + customer)
//      -> { url: "<website>/app-login#token=..." }
//   2. the website page sends the token to POST /api/auth/app-login -> normal website session
//
// The token works once and only for 2 minutes. It is signed with its own key (JWT_SECRET +
// purpose), so it can never be used as a sign-in token itself. It sits after "#" in the link,
// so browsers never send it to any server or keep it in server logs.
// ============================================================
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { jwtSecret } from "../config/jwt.js";

const SECRET = `${jwtSecret}:app-web-login`;
const MINUTES = 2;
const used = new Map(); // token id -> expiry time (ms); one server, so memory is enough

/** The website address: WEBSITE_URL, else the first CORS_ORIGIN, else the live site */
export const websiteUrl = () => {
  const fromCors = String(process.env.CORS_ORIGIN || "")
    .split(",")
    .map((s) => s.trim().replace(/^["']|["']$/g, ""))
    .find((s) => /^https?:\/\//i.test(s));
  return (process.env.WEBSITE_URL || fromCors || "https://pre-owned.themotordesk.com").replace(/\/+$/, "");
};

export const createWebLoginLink = (userId) => {
  const token = jwt.sign({ purpose: "app-web-login" }, SECRET, {
    subject: userId,
    jwtid: crypto.randomUUID(),
    expiresIn: `${MINUTES}m`,
  });
  return `${websiteUrl()}/app-login#token=${encodeURIComponent(token)}`;
};

/** -> user id, or null when the token is wrong, expired or already used */
export const consumeWebLoginToken = (token) => {
  try {
    const p = jwt.verify(String(token || ""), SECRET);
    if (p.purpose !== "app-web-login" || !p.jti || !p.sub) return null;
    const now = Date.now();
    for (const [id, exp] of used) if (exp < now) used.delete(id);
    if (used.has(p.jti)) return null;
    used.set(p.jti, p.exp * 1000);
    return p.sub;
  } catch {
    return null;
  }
};
