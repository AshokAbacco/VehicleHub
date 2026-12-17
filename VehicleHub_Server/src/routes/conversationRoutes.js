// VehicleHub/VehicleHub_Server/src/routes/conversationRoutes.js
// Mounted at /api/conversations (app.js) — the signed-in user's own conversations.
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { authenticateUser, requireAuth } from "../middleware/authMiddleware.js";
import * as chat from "../controllers/conversationController.js";

const router = Router();
router.use(authenticateUser, requireAuth);

// Chat refreshes every few seconds, so it has its own limits per user instead of the general one
const perUser = (windowMs, max, message) =>
  rateLimit({ windowMs, max, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => req.user.id, message: { success: false, message } });
export const chatReadLimiter = perUser(60 * 1000, 120, "Too many requests. Please wait a moment.");
export const chatWriteLimiter = perUser(60 * 1000, 30, "You're sending messages too fast. Please wait a moment.");

/** Same chat routes for the website and the app API */
export const mountChat = (r) => {
  r.get("/", chatReadLimiter, chat.getMyConversations);
  r.post("/", chatWriteLimiter, chat.startConversation);
  r.get("/:id/messages", chatReadLimiter, chat.getMyMessages);
  r.post("/:id/messages", chatWriteLimiter, chat.sendMyMessage);
  r.patch("/:id/read", chatReadLimiter, chat.markMyConversationRead);
  r.post("/:id/block", chatWriteLimiter, chat.blockOtherUser);
  r.delete("/:id/block", chatWriteLimiter, chat.unblockOtherUser);
  r.post("/:id/report", chatWriteLimiter, chat.reportConversation);
  return r;
};

export default mountChat(router);
