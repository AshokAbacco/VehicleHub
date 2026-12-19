// VehicleHub/VehicleHub_Server/src/controllers/partnerController.js
// Vehicles, cart and phone notifications for the Motor Konnect app (routes/partnerRoutes.js).
// Purchase requests and chat reuse the website's own controllers.
import { prisma } from "../config/db.js";
import { paginate } from "../utils/pagination.js";
import { toPublicVehicle } from "../utils/vehicleDto.js";
import { LIVE_STATUSES, LIVE_WHERE, isLive } from "../utils/listingStatus.js";
import { isExpoToken, pushToUser } from "../services/pushService.js";

const ok = (res, data, message = "OK", status = 200) => res.status(status).json({ success: true, message, data });
const fail = (res, message, status = 400) => res.status(status).json({ success: false, message });

const category = { category: { select: { id: true, name: true } } };
const sellerInclude = {
  seller: {
    select: {
      id: true, fullName: true, phone: true,
      sellerProfile: { select: { businessName: true, ownerName: true, sellerType: true, verificationStatus: true } },
    },
  },
};

// The app has no EMI option, so it isn't sent
const forApp = (v, opts) => {
  const { emiAvailable, ...rest } = toPublicVehicle(v, opts);
  return rest;
};

const CARD_FIELDS = ["id", "title", "brand", "model", "variant", "category", "price", "negotiable", "year", "kmDriven", "fuelType", "transmission", "ownership", "city", "state", "status", "verified", "isFeatured", "createdAt"];
export const toCard = (v) => {
  const dto = forApp(v);
  return { ...Object.fromEntries(CARD_FIELDS.map((k) => [k, dto[k] ?? null])), image: v.thumbnail || v.images?.[0] || null, live: isLive(v) };
};

const SORTS = {
  newest: [{ createdAt: "desc" }, { id: "desc" }],
  price_low: [{ price: "asc" }, { id: "desc" }],
  price_high: [{ price: "desc" }, { id: "desc" }],
  km_low: [{ mileage: { sort: "asc", nulls: "last" } }, { id: "desc" }],
  year_new: [{ year: { sort: "desc", nulls: "last" } }, { id: "desc" }],
};
const number = (v) => (v === undefined || v === "" || !Number.isFinite(Number(v)) ? undefined : Number(v));
const same = (v) => ({ equals: String(v), mode: "insensitive" });
const range = (min, max) => (min === undefined && max === undefined ? undefined : { ...(min !== undefined && { gte: min }), ...(max !== undefined && { lte: max }) });

// GET /vehicles?search=&category=&brand=&fuelType=&transmission=&city=&minPrice=&maxPrice=&minYear=&maxKm=&verified=true&sort=&page=&limit=
export const listVehicles = async (req, res, next) => {
  try {
    const q = req.query;
    const { skip, take, page, limit } = paginate(q.page, q.limit || 20);
    const and = [LIVE_WHERE];
    String(q.search || "").trim().split(/\s+/).filter(Boolean).slice(0, 6).forEach((word) => {
      const contains = { contains: word, mode: "insensitive" };
      and.push({ OR: ["title", "brand", "model", "variant", "city"].map((f) => ({ [f]: contains })) });
    });
    if (q.category) and.push({ OR: [{ category: { name: same(q.category) } }, { categoryId: null, vehicleType: same(q.category) }] });
    ["brand", "fuelType", "transmission", "city"].forEach((f) => { if (q[f]) and.push({ [f]: same(q[f]) }); });
    const price = range(number(q.minPrice), number(q.maxPrice));
    if (price) and.push({ price });
    if (number(q.minYear) !== undefined) and.push({ year: { gte: Math.trunc(number(q.minYear)) } });
    if (number(q.maxKm) !== undefined) and.push({ mileage: { lte: Math.trunc(number(q.maxKm)) } });
    if (q.verified === "true") and.push({ OR: [{ isVerified: true }, { verificationOption: { not: "UNVERIFIED" } }] });

    const where = { AND: and };
    const [rows, total] = await Promise.all([
      prisma.vehicle.findMany({ where, skip, take, orderBy: SORTS[q.sort] || SORTS.newest, include: category }),
      prisma.vehicle.count({ where }),
    ]);
    return ok(res, { vehicles: rows.map(toCard), total, page, limit, hasMore: skip + rows.length < total });
  } catch (error) {
    next(error);
  }
};

// GET /vehicles/filters -> only values that have vehicles on sale
export const getFilters = async (req, res, next) => {
  try {
    const rows = await prisma.vehicle.findMany({
      where: LIVE_WHERE,
      select: { brand: true, city: true, fuelType: true, transmission: true, vehicleType: true, category: { select: { name: true } } },
    });
    const unique = (values) => {
      const seen = new Map();
      values.map((v) => String(v || "").trim()).filter(Boolean).forEach((v) => { if (!seen.has(v.toLowerCase())) seen.set(v.toLowerCase(), v); });
      return [...seen.values()].sort((a, b) => a.localeCompare(b));
    };
    return ok(res, {
      categories: unique(rows.map((r) => r.category?.name || r.vehicleType)),
      brands: unique(rows.map((r) => r.brand)),
      cities: unique(rows.map((r) => r.city)),
      fuelTypes: unique(rows.map((r) => r.fuelType)),
      transmissions: unique(rows.map((r) => r.transmission)),
    });
  } catch (error) {
    next(error);
  }
};

// GET /vehicles/:id
export const getVehicle = async (req, res, next) => {
  try {
    const me = req.user?.id;
    const vehicle = await prisma.vehicle.findUnique({ where: { id: req.params.id }, include: { ...category, ...sellerInclude } });
    if (!vehicle || ![...LIVE_STATUSES, "SOLD"].includes(vehicle.status)) return fail(res, "This vehicle is no longer available", 404);
    const [cartItem, request] = me
      ? await Promise.all([
          prisma.cartItem.findUnique({ where: { userId_vehicleId_type: { userId: me, vehicleId: vehicle.id, type: "CART" } }, select: { id: true } }),
          prisma.purchaseRequest.findFirst({ where: { buyerId: me, vehicleId: vehicle.id }, orderBy: { createdAt: "desc" }, select: { id: true, status: true, offerPrice: true, rejectReason: true } }),
        ])
      : [null, null];
    return ok(res, {
      ...forApp(vehicle, { signedIn: Boolean(me) }),
      live: isLive(vehicle),
      isMine: Boolean(me) && vehicle.sellerId === me,
      canChat: Boolean(vehicle.sellerId) && vehicle.sellerId !== me,
      inCart: Boolean(cartItem),
      myRequest: request,
    });
  } catch (error) {
    next(error);
  }
};

// CART — the website's CartItem table, so admins see app carts too
export const getCart = async (req, res, next) => {
  try {
    const rows = await prisma.cartItem.findMany({
      where: { userId: req.user.id, type: "CART" },
      orderBy: { addedAt: "desc" },
      include: { vehicle: { include: category } },
    });
    return ok(res, rows.map((r) => ({ id: r.id, vehicleId: r.vehicleId, addedAt: r.addedAt, vehicle: toCard(r.vehicle) })));
  } catch (error) {
    next(error);
  }
};

export const addToCart = async (req, res, next) => {
  try {
    const vehicleId = String(req.body?.vehicleId || "");
    const vehicle = vehicleId ? await prisma.vehicle.findUnique({ where: { id: vehicleId }, select: { id: true, status: true, isApproved: true, sellerId: true } }) : null;
    if (!vehicle) return fail(res, "Vehicle not found", 404);
    if (vehicle.sellerId === req.user.id) return fail(res, "This is your own vehicle");
    if (!isLive(vehicle)) return fail(res, "This vehicle is no longer on sale", 409);
    const key = { userId: req.user.id, vehicleId, type: "CART" };
    await prisma.cartItem.upsert({ where: { userId_vehicleId_type: key }, update: {}, create: key });
    return ok(res, { vehicleId }, "Added to cart", 201);
  } catch (error) {
    next(error);
  }
};

export const removeFromCart = async (req, res, next) => {
  try {
    await prisma.cartItem.deleteMany({ where: { userId: req.user.id, vehicleId: req.params.vehicleId, type: "CART" } });
    return ok(res, null, "Removed from cart");
  } catch (error) {
    next(error);
  }
};

// PHONE NOTIFICATIONS — a phone belongs to whoever signed in on it last
export const saveDevice = async (req, res, next) => {
  try {
    const token = String(req.body?.token || "");
    if (!isExpoToken(token)) return fail(res, "Invalid device token");
    await prisma.pushDevice.upsert({ where: { token }, update: { userId: req.user.id }, create: { token, userId: req.user.id } });
    return ok(res, null, "Notifications on");
  } catch (error) {
    next(error);
  }
};

export const removeDevice = async (req, res, next) => {
  try {
    await prisma.pushDevice.deleteMany({ where: { token: String(req.body?.token || ""), userId: req.user.id } });
    return ok(res, null, "Notifications off");
  } catch (error) {
    next(error);
  }
};

// POST /api/partner/notify  { customerId, title, body, data }  — Motor Konnect server only (partner key)
// Sends a phone notification to the phones this app customer is logged in on. Answers 202 at once:
// the push itself is best effort and never makes the caller wait or fail.
const NOTIFY_SCREENS = ["bookings", "parts-order", "requests", "my-vehicles", "buyer-requests", "chat"];
export const notifyCustomer = async (req, res, next) => {
  try {
    const b = req.body || {};
    const customerId = String(b.customerId || "").trim();
    if (!/^[A-Za-z0-9-]{8,64}$/.test(customerId)) return fail(res, "Invalid customer id");
    const title = String(b.title || "").trim().slice(0, 80);
    const body = String(b.body || "").trim().slice(0, 240);
    if (!title || !body) return fail(res, "Title and message are required");
    const data = {};
    if (NOTIFY_SCREENS.includes(b.data?.screen)) data.screen = b.data.screen;
    for (const key of ["orderId", "bookingId", "conversationId"]) {
      if (b.data?.[key] !== undefined) data[key] = String(b.data[key]).slice(0, 64);
    }
    const user = await prisma.user.findUnique({ where: { username: `mk:${customerId}` }, select: { id: true } });
    if (user) pushToUser(user.id, { title, body, data });
    return res.status(202).json({ success: true, message: user ? "Sending" : "No phone registered" });
  } catch (error) {
    next(error);
  }
};

