// VehicleHub/VehicleHub_Server/src/controllers/conversationController.js
// ============================================================
// The signed-in user's own conversations: buyer <-> seller about one vehicle (and chats with the admin).
// Mounted at /api/conversations (website) and /api/partner/conversations (Motor Konnect app).
// Everyone only reaches conversations they take part in.
//   GET    /                        -> { conversations, unreadCount }
//   POST   /            { vehicleId }            open (or re-open) the chat with a vehicle's seller
//   GET    /:id/messages?after=ISO  -> { conversation, messages }   (latest 200, or only newer ones)
//   POST   /:id/messages { text?, offerPrice? }
//   PATCH  /:id/read
//   POST   /:id/block    DELETE /:id/block
//   POST   /:id/report  { reason, details? }
// ============================================================
import { prisma } from "../config/db.js";
import { isLive, notifyAdmins } from "../utils/listingStatus.js";
import { pushToUser } from "../services/pushService.js";

const ok = (res, data, message = "OK", status = 200) => res.status(status).json({ success: true, message, data });
const fail = (res, message, status = 400) => res.status(status).json({ success: false, message });

const ROLE_LABEL = { SELLER: "Seller", DEALER: "Dealer", BUYER: "Buyer", INSPECTOR: "Field Inspector", ADMIN: "VehicleHub Admin" };
const MAX_MESSAGES = 200;
export const formatRupees = (n) => `₹${Number(n).toLocaleString("en-IN")}`;

const participantsInclude = {
  participants: {
    include: { user: { select: { id: true, fullName: true, role: true, sellerProfile: { select: { businessName: true } } } } },
  },
};

const toMessage = (m, me) => ({
  id: m.id,
  mine: m.senderId === me,
  text: m.text,
  offerPrice: m.offerPrice ?? null,
  time: m.createdAt,
});

const otherPerson = (c, me) => c.participants.map((p) => p.user).find((u) => u && u.id !== me) || null;

// Never shows an email or phone number: the seller may have hidden them
const toSummary = (c, me, vehicle, blocks) => {
  const other = otherPerson(c, me);
  return {
    id: c.id,
    otherUserId: other?.id || null,
    otherName: other?.role === "ADMIN" ? "VehicleHub Admin" : other?.sellerProfile?.businessName || other?.fullName || ROLE_LABEL[other?.role] || "User",
    // Someone selling from the app keeps the BUYER role, so the vehicle's owner decides
    otherRole: other && vehicle?.sellerId === other.id && other.role === "BUYER" ? "Seller" : ROLE_LABEL[other?.role] || "User",
    vehicleId: c.vehicleId,
    vehicle: vehicle
      ? { id: vehicle.id, title: vehicle.title, price: vehicle.price, image: vehicle.thumbnail || vehicle.images?.[0] || null, status: vehicle.status, live: isLive(vehicle), isMine: vehicle.sellerId === me }
      : null,
    blockedByMe: blocks.some((b) => b.blockerId === me && b.blockedId === other?.id),
    blocked: blocks.some((b) => b.blockerId === other?.id || b.blockedId === other?.id),
    updatedAt: c.updatedAt,
  };
};

const vehicleSummarySelect = { id: true, title: true, price: true, thumbnail: true, images: true, status: true, isApproved: true, sellerId: true };
const myBlocks = (me) => prisma.userBlock.findMany({ where: { OR: [{ blockerId: me }, { blockedId: me }] } });

const loadMine = (req) =>
  prisma.conversation.findFirst({
    where: { id: req.params.id, participants: { some: { userId: req.user.id } } },
    include: participantsInclude,
  });

export const getMyConversations = async (req, res, next) => {
  try {
    const me = req.user.id;
    const rows = await prisma.conversation.findMany({
      where: { participants: { some: { userId: me } } },
      orderBy: { updatedAt: "desc" },
      take: 100,
      include: { ...participantsInclude, messages: { orderBy: { createdAt: "desc" }, take: 1 } },
    });

    // Conversation.vehicleId has no relation — look the vehicles up in one query
    const vehicleIds = [...new Set(rows.map((c) => c.vehicleId).filter(Boolean))];
    const [vehicles, blocks, unreadCounts] = await Promise.all([
      vehicleIds.length ? prisma.vehicle.findMany({ where: { id: { in: vehicleIds } }, select: vehicleSummarySelect }) : [],
      myBlocks(me),
      Promise.all(rows.map((c) => {
        const lastReadAt = c.participants.find((p) => p.userId === me)?.lastReadAt;
        return prisma.message.count({
          where: { conversationId: c.id, OR: [{ senderId: null }, { senderId: { not: me } }], ...(lastReadAt ? { createdAt: { gt: lastReadAt } } : {}) },
        });
      })),
    ]);
    const vehicleOf = Object.fromEntries(vehicles.map((v) => [v.id, v]));

    const conversations = rows
      .map((c, i) => ({
        ...toSummary(c, me, vehicleOf[c.vehicleId], blocks),
        unread: unreadCounts[i],
        lastMessage: c.messages[0] ? toMessage(c.messages[0], me) : null,
      }))
      // A chat the other person opened but never wrote in is not shown to this user
      .filter((c) => c.lastMessage || c.vehicle?.isMine === false);
    return ok(res, { conversations, unreadCount: conversations.reduce((s, c) => s + c.unread, 0) });
  } catch (error) {
    next(error);
  }
};

export const startConversation = async (req, res, next) => {
  try {
    const me = req.user.id;
    const vehicleId = String(req.body?.vehicleId || req.body?.vehicleListingId || "");
    if (!vehicleId) return fail(res, "Vehicle is required");
    const vehicle = await prisma.vehicle.findUnique({ where: { id: vehicleId }, select: vehicleSummarySelect });
    if (!vehicle) return fail(res, "Vehicle not found", 404);
    if (!vehicle.sellerId) return fail(res, "This vehicle has no seller to chat with", 409);
    if (vehicle.sellerId === me) return fail(res, "This is your own vehicle");

    const participants = { AND: [{ participants: { some: { userId: me } } }, { participants: { some: { userId: vehicle.sellerId } } }] };
    const id = await prisma.$transaction(async (tx) => {
      // Two quick taps must not open two chats
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`chat:${vehicleId}:${me}`}))`;
      const existing = await tx.conversation.findFirst({ where: { vehicleId, ...participants }, select: { id: true } });
      if (existing) return existing.id;
      if (!isLive(vehicle)) return null;
      const created = await tx.conversation.create({
        data: { vehicleId, participants: { create: [{ userId: me, lastReadAt: new Date() }, { userId: vehicle.sellerId }] } },
        select: { id: true },
      });
      return created.id;
    });
    if (!id) return fail(res, "This vehicle is no longer on sale", 409);

    const convo = await prisma.conversation.findUnique({ where: { id }, include: participantsInclude });
    return ok(res, toSummary(convo, me, vehicle, await myBlocks(me)), "Chat ready", 201);
  } catch (error) {
    next(error);
  }
};

export const getMyMessages = async (req, res, next) => {
  try {
    const me = req.user.id;
    const convo = await loadMine(req);
    if (!convo) return fail(res, "Conversation not found", 404);
    const after = req.query.after ? new Date(String(req.query.after)) : null;
    const [rows, vehicle, blocks] = await Promise.all([
      prisma.message.findMany({
        where: { conversationId: convo.id, ...(after && !Number.isNaN(after.getTime()) ? { createdAt: { gt: after } } : {}) },
        orderBy: { createdAt: "desc" },
        take: MAX_MESSAGES,
      }),
      convo.vehicleId ? prisma.vehicle.findUnique({ where: { id: convo.vehicleId }, select: vehicleSummarySelect }) : null,
      myBlocks(me),
    ]);
    return ok(res, { conversation: toSummary(convo, me, vehicle, blocks), messages: rows.reverse().map((m) => toMessage(m, me)) });
  } catch (error) {
    next(error);
  }
};

export const sendMyMessage = async (req, res, next) => {
  try {
    const me = req.user.id;
    const rawOffer = req.body?.offerPrice;
    const hasOffer = rawOffer !== undefined && rawOffer !== null && rawOffer !== "";
    const offerPrice = hasOffer ? Number(rawOffer) : null;
    if (hasOffer && !(offerPrice > 0 && offerPrice < 1e10)) return fail(res, "Enter a valid offer price");
    const text = String(req.body?.text || "").trim() || (hasOffer ? `Price offer: ${formatRupees(offerPrice)}` : "");
    if (!text) return fail(res, "Message can't be empty");
    if (text.length > 2000) return fail(res, "Message is too long");

    const convo = await loadMine(req);
    if (!convo) return fail(res, "Conversation not found", 404);
    const others = convo.participants.filter((p) => p.userId !== me).map((p) => p.userId);
    const block = await prisma.userBlock.findFirst({
      where: { OR: [{ blockerId: me, blockedId: { in: others } }, { blockedId: me, blockerId: { in: others } }] },
    });
    if (block) return fail(res, block.blockerId === me ? "Unblock this person to send a message" : "You can't message this person", 403);

    const now = new Date();
    const title = `New message from ${req.user.fullName || "a buyer"}`;
    const [message] = await prisma.$transaction([
      prisma.message.create({
        data: { conversationId: convo.id, senderId: me, senderType: req.user.role === "ADMIN" ? "ADMIN" : "USER", text, offerPrice },
      }),
      prisma.conversation.update({ where: { id: convo.id }, data: { updatedAt: now } }),
      prisma.conversationParticipant.updateMany({ where: { conversationId: convo.id, userId: me }, data: { lastReadAt: now } }),
      prisma.notification.createMany({
        data: others.map((userId) => ({ userId, type: "NEW_MESSAGE", title, message: text.slice(0, 140), metadata: { conversationId: convo.id, kind: "chat" } })),
      }),
    ]);
    others.forEach((userId) => pushToUser(userId, { title, body: text.slice(0, 140), data: { screen: "chat", conversationId: convo.id } }));
    return ok(res, toMessage(message, me), "Message sent", 201);
  } catch (error) {
    next(error);
  }
};

export const markMyConversationRead = async (req, res, next) => {
  try {
    const { count } = await prisma.conversationParticipant.updateMany({
      where: { conversationId: req.params.id, userId: req.user.id },
      data: { lastReadAt: new Date() },
    });
    if (!count) return fail(res, "Conversation not found", 404);
    return ok(res, null, "Conversation marked as read");
  } catch (error) {
    next(error);
  }
};

export const blockOtherUser = async (req, res, next) => {
  try {
    const me = req.user.id;
    const convo = await loadMine(req);
    const other = convo && otherPerson(convo, me);
    if (!other) return fail(res, "Conversation not found", 404);
    if (other.role === "ADMIN") return fail(res, "You can't block VehicleHub");
    await prisma.userBlock.upsert({
      where: { blockerId_blockedId: { blockerId: me, blockedId: other.id } },
      update: {},
      create: { blockerId: me, blockedId: other.id },
    });
    return ok(res, null, "User blocked");
  } catch (error) {
    next(error);
  }
};

export const unblockOtherUser = async (req, res, next) => {
  try {
    const convo = await loadMine(req);
    const other = convo && otherPerson(convo, req.user.id);
    if (!other) return fail(res, "Conversation not found", 404);
    await prisma.userBlock.deleteMany({ where: { blockerId: req.user.id, blockedId: other.id } });
    return ok(res, null, "User unblocked");
  } catch (error) {
    next(error);
  }
};

// ---- Reports: saved for the admin, who also gets a notification ----
const saveReport = async ({ req, type, title, metadata }) => {
  const reason = String(req.body?.reason || "").trim().slice(0, 120);
  const details = String(req.body?.details || "").trim().slice(0, 1000);
  if (!reason) return false;
  const content = [reason, details].filter(Boolean).join(" — ");
  // The same person reporting the same thing again doesn't alert the admins twice
  const repeat = await prisma.report.findFirst({ where: { type, title, userId: req.user.id }, select: { id: true } });
  await prisma.report.create({ data: { type, title, content, userId: req.user.id, generatedBy: req.user.fullName || null } });
  if (!repeat) await notifyAdmins({ title, message: `${content} (reported by ${req.user.fullName || "a buyer"})`, metadata });
  return true;
};

export const reportConversation = async (req, res, next) => {
  try {
    const convo = await loadMine(req);
    const other = convo && otherPerson(convo, req.user.id);
    if (!other) return fail(res, "Conversation not found", 404);
    const name = other.sellerProfile?.businessName || other.fullName || other.id;
    const saved = await saveReport({
      req, type: "USER", title: `User reported: ${name}`,
      metadata: { kind: "user_report", reportedUserId: other.id, conversationId: convo.id, vehicleId: convo.vehicleId },
    });
    return saved ? ok(res, null, "Report sent. Our team will check it.", 201) : fail(res, "Choose a reason");
  } catch (error) {
    next(error);
  }
};

export const reportVehicle = async (req, res, next) => {
  try {
    const vehicle = await prisma.vehicle.findUnique({ where: { id: req.params.id }, select: { id: true, title: true } });
    if (!vehicle) return fail(res, "Vehicle not found", 404);
    const saved = await saveReport({
      req, type: "VEHICLE", title: `Vehicle reported: ${vehicle.title}`,
      metadata: { kind: "vehicle_report", vehicleId: vehicle.id },
    });
    return saved ? ok(res, null, "Report sent. Our team will check it.", 201) : fail(res, "Choose a reason");
  } catch (error) {
    next(error);
  }
};
