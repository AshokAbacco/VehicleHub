// VehicleHub/VehicleHub_Server/src/middleware/partnerAuth.js
// ============================================================
// Motor Konnect's SERVER calls /api/partner with a shared secret; the app itself never sees the key.
//   X-Partner-Key     same value as PARTNER_API_KEY in this server's .env (required)
//   X-Customer-Id     the app user's account id on the Motor Konnect server (only when signed in)
//   X-Customer-Name   URL-encoded display name
//
// Each app user gets their own BUYER account here, linked by that id (User.username = "mk:<id>").
// It is deliberately NOT matched by phone or email: the app lets people edit those without an OTP,
// so matching on them would let someone open another person's chats and requests.
// ============================================================
import crypto from "crypto";
import { prisma } from "../config/db.js";

const sha = (v) => crypto.createHash("sha256").update(String(v)).digest();
const fail = (res, status, message) => res.status(status).json({ success: false, message });

export const requirePartnerKey = (req, res, next) => {
  const expected = String(process.env.PARTNER_API_KEY || "").trim();
  if (expected.length < 32) {
    console.error("PARTNER_API_KEY is missing or shorter than 32 characters — the app API is switched off.");
    return fail(res, 503, "The app connection is not set up yet.");
  }
  const given = req.get("x-partner-key") || "";
  if (!crypto.timingSafeEqual(sha(given), sha(expected))) return fail(res, 401, "Invalid partner key");
  next();
};

const cleanName = (value) => {
  try {
    return decodeURIComponent(String(value || "")).replace(/\s+/g, " ").trim().slice(0, 80);
  } catch {
    return "";
  }
};

/** Sets req.user to the customer's account (null when browsing without login) */
export const loadCustomer = async (req, res, next) => {
  try {
    req.user = null;
    const id = String(req.get("x-customer-id") || "").trim();
    if (!id) return next();
    if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return fail(res, 400, "Invalid customer id");
    const username = `mk:${id}`;
    const fullName = cleanName(req.get("x-customer-name")) || "Motor Konnect customer";

    let user = await prisma.user.findUnique({ where: { username } });
    if (!user) {
      // email is required on User; ".invalid" can never receive mail or be used to sign in
      user = await prisma.user.upsert({
        where: { username },
        update: {},
        create: { username, email: `${crypto.randomUUID()}@motorkonnect.invalid`, fullName, role: "BUYER" },
      });
    } else if (user.fullName !== fullName && fullName !== "Motor Konnect customer") {
      user = await prisma.user.update({ where: { id: user.id }, data: { fullName } });
    }
    if (user.isBlocked || !user.isActive) return fail(res, 403, "Your account has been blocked. Please contact support.");
    req.user = user;
    next();
  } catch (error) {
    // Two first requests at the same time: the other one created the account
    if (error?.code === "P2002" && !req.customerRetried) {
      req.customerRetried = true;
      return loadCustomer(req, res, next);
    }
    next(error);
  }
};

export const requireCustomer = (req, res, next) => (req.user ? next() : fail(res, 401, "Please log in to continue"));
