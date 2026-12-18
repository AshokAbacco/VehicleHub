
import jwt from "jsonwebtoken";
import { prisma } from "../config/db.js";
import { jwtSecret } from "../config/jwt.js";
import {
  isTrialExpired,
  markTrialExpiredIfDue,
  subscriptionSummary,
  TRIAL_EXPIRED_CODE,
  TRIAL_EXPIRED_MESSAGE,
} from "../utils/subscription.js";

// ======================================================
// FREE TRIAL EXPIRY (checked on every authenticated request)
// ======================================================
// Once a 30-day Free Trial is over the account may only:
//   - read its own session / plan state  (GET /api/auth/me, /api/sellers/me/status)
//   - sign out
//   - buy a plan                         (/api/pricing/*)
// Everything else is refused with 402 { code: "TRIAL_EXPIRED" } (changes) or answered as a
// signed-out visitor (GET requests, so public pages like vehicle search still load).
// The dates are checked here on the server for every request, so refreshing the page or signing
// in again doesn't get around it.
const TRIAL_EXPIRED_ALLOWED = [
  /^\/api\/auth\/(me|logout|refresh-token)\/?$/,
  /^\/api\/pricing(\/|$)/,
  /^\/api\/sellers\/me\/status\/?$/,
];
const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"];

const trialExpiredBody = () => ({ success: false, code: TRIAL_EXPIRED_CODE, message: TRIAL_EXPIRED_MESSAGE });

const isTrialAllowedPath = (req) => {
  const path = String(req.originalUrl || req.url || "").split("?")[0];
  return TRIAL_EXPIRED_ALLOWED.some((re) => re.test(path));
};


const authenticateUser = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || "";

    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

    // No token = guest user
    if (!token) {
      req.user = null;
      return next();
    }

    // Verify JWT
    const decoded = jwt.verify(token, jwtSecret);

    // Find user from database
    const user = await prisma.user.findUnique({
      where: {
        id: decoded.id,
      },
    });

    // User doesn't exist or is blocked
    if (!user || user.isBlocked || !user.isActive) {
      req.user = null;
      return next();
    }

    // Free Trial over -> only the plan / session endpoints work until a plan is bought
    if (isTrialExpired(user)) {
      const expiredUser = await markTrialExpiredIfDue(user);
      req.subscription = subscriptionSummary(expiredUser);
      if (isTrialAllowedPath(req)) {
        req.user = expiredUser;
        return next();
      }
      req.trialExpired = true;
      if (!SAFE_METHODS.includes(req.method)) {
        return res.status(402).json(trialExpiredBody());
      }
      req.user = null; // GET: continue as a signed-out visitor (protected routes answer 402 below)
      return next();
    }

    // Attach authenticated user
    req.user = user;
    req.subscription = subscriptionSummary(user);

    next();
  } catch (error) {
    console.error("Authentication error:", error.message);

    // Invalid/expired token behaves as unauthenticated
    req.user = null;

    next();
  }
};


const requireAuth = (req, res, next) => {
  if (req.trialExpired) return res.status(402).json(trialExpiredBody());
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  next();
};


const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (req.trialExpired) return res.status(402).json(trialExpiredBody());
    // User must be logged in
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // Check role
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    next();
  };
};

export { authenticateUser, requireAuth, authorizeRoles };