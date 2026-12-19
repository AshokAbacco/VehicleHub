// VehicleHub/VehicleHub_Server/src/controllers/appSellerController.js
// ============================================================
// Selling from the Motor Konnect app — mounted at /api/partner/seller (routes/partnerRoutes.js).
//   GET  /                  seller details, ID check status and how many vehicles they may still add
//   PUT  /                  { fullName, city, state, whatsapp?, phone? }
//                           phone is only sent by the Motor Konnect server after it checked the OTP
//   POST /id                files: pan (required), aadhaar (optional, masked)
//   GET  /vehicles          GET /vehicles/:id
// Adding, editing, deleting and selling a vehicle reuse vehicleController (same rules as the website);
// prepareListing below first checks what the app sent.
// The admin side (GET/PATCH /api/admin/app-sellers) is at the bottom.
// ============================================================
import { prisma } from "../config/db.js";
import { normalizeWhatsApp } from "../utils/phone.js";
import { listingAllowance, OPEN_LISTING_STATUSES } from "../utils/sellerAccount.js";
import { LIVE_STATUSES, notifyAdmins } from "../utils/listingStatus.js";
import { toVehicleDTO } from "../utils/vehicleDto.js";
import { deleteStoredFiles } from "../utils/storeUpload.js";
import { imageType, openPrivateImage, privateFilesReady, storePrivateImage, stripPhotoLocation } from "../utils/privateFiles.js";
import { pushToUser } from "../services/pushService.js";
import { toCard } from "./partnerController.js";
import { createWebLoginLink } from "../utils/appWebLogin.js";
import { normalizePhone } from "../utils/phone.js";

const ok = (res, data, message = "OK", status = 200) => res.status(status).json({ success: true, message, data });
const fail = (res, message, status = 400, code) => res.status(status).json({ success: false, message, ...(code && { code }) });
const clean = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

const forSeller = (s) => s && {
  fullName: s.fullName, phone: s.phone, whatsapp: s.whatsapp, city: s.city, state: s.state,
  idStatus: s.idStatus, idRejectReason: s.idRejectReason,
};

/** Loads the seller; everything except GET / and PUT / needs a verified phone first */
export const loadSeller = async (req, res, next) => {
  try {
    req.seller = await prisma.appSeller.findUnique({ where: { userId: req.user.id } });
    next();
  } catch (error) {
    next(error);
  }
};
export const requireSeller = (req, res, next) =>
  req.seller ? next() : fail(res, "Verify your phone number first", 403, "SELLER_DETAILS_NEEDED");

export const getSeller = async (req, res, next) => {
  try {
    return ok(res, { seller: forSeller(req.seller), allowance: await listingAllowance(req.user, { fromApp: true }), idCheckReady: privateFilesReady() });
  } catch (error) {
    next(error);
  }
};

export const saveSeller = async (req, res, next) => {
  try {
    const b = req.body || {};
    const current = req.seller;
    const fullName = clean(b.fullName, 80);
    const city = clean(b.city, 60);
    const state = clean(b.state, 60);
    if (!fullName || !city || !state) return fail(res, "Name, city and state are required");
    const whatsapp = normalizeWhatsApp(b.whatsapp);
    if (whatsapp === null) return fail(res, "Enter a valid WhatsApp number");
    const phone = b.phone === undefined ? "" : normalizeWhatsApp(b.phone);
    if (phone === null || (!phone && !current)) return fail(res, "Verify your phone number first", 403);
    // The admin compares this name with the ID
    if (current && current.fullName !== fullName && ["PENDING", "APPROVED"].includes(current.idStatus)) {
      return fail(res, "Your name can't be changed after the ID check", 409);
    }

    const details = { fullName, city, state, whatsapp: whatsapp || null, ...(phone && { phone, phoneVerifiedAt: new Date() }) };
    const [seller] = await prisma.$transaction([
      prisma.appSeller.upsert({ where: { userId: req.user.id }, update: details, create: { userId: req.user.id, ...details } }),
      // Buyers must reach the seller on the new number
      prisma.vehicle.updateMany({
        where: { sellerId: req.user.id, status: { in: OPEN_LISTING_STATUSES } },
        data: { ownerName: fullName, ...(phone && { ownerPhone: phone }) },
      }),
    ]);
    return ok(res, forSeller(seller), "Seller details saved");
  } catch (error) {
    if (error?.code === "P2002") return fail(res, "This phone number is already used by another seller account. Use a different number or contact support.", 409);
    next(error);
  }
};

// ---------------- ID check ----------------
const CAN_SUBMIT_ID = ["NOT_SUBMITTED", "REJECTED"];

export const submitId = async (req, res, next) => {
  const saved = [];
  try {
    if (!CAN_SUBMIT_ID.includes(req.seller.idStatus)) {
      return fail(res, req.seller.idStatus === "APPROVED" ? "Your ID is already approved" : "Your ID is already being checked", 409);
    }
    const pan = req.files?.pan?.[0]?.buffer;
    const aadhaar = req.files?.aadhaar?.[0]?.buffer;
    if (!pan) return fail(res, "Add a photo of your PAN card");
    if ([pan, aadhaar].some((f) => f && !imageType(f))) return fail(res, "Use JPG or PNG photos");
    if (req.body?.consent !== "true") return fail(res, "Please allow us to check your ID");
    if (aadhaar && req.body?.aadhaarMasked !== "true") return fail(res, "Hide the first 8 digits of your Aadhaar number before uploading it");

    const panFile = await storePrivateImage(pan, req.user.id);
    saved.push(panFile);
    const aadhaarFile = aadhaar ? await storePrivateImage(aadhaar, req.user.id) : null;
    if (aadhaarFile) saved.push(aadhaarFile);

    const { count } = await prisma.appSeller.updateMany({
      where: { id: req.seller.id, idStatus: { in: CAN_SUBMIT_ID } },
      data: { panFile, aadhaarFile, idStatus: "PENDING", idRejectReason: null, idSubmittedAt: new Date(), idReviewedAt: null, idReviewedBy: null },
    });
    if (!count) {
      await deleteStoredFiles(saved);
      return fail(res, "Your ID is already being checked", 409);
    }
    await deleteStoredFiles([req.seller.panFile, req.seller.aadhaarFile]);
    await notifyAdmins({
      title: "Seller ID to check",
      message: `${req.seller.fullName} sent their ID from the Motor Konnect app.`,
      metadata: { kind: "app_seller_id", appSellerId: req.seller.id },
    });
    return ok(res, forSeller({ ...req.seller, idStatus: "PENDING", idRejectReason: null }), "ID sent for checking", 201);
  } catch (error) {
    await deleteStoredFiles(saved);
    next(error);
  }
};

// ---------------- Own vehicles ----------------
export const listMyVehicles = async (req, res, next) => {
  try {
    const rows = await prisma.vehicle.findMany({
      where: { sellerId: req.user.id },
      orderBy: { createdAt: "desc" },
      include: {
        category: { select: { id: true, name: true } },
        _count: { select: { purchaseRequests: { where: { status: "PENDING" } } } },
      },
    });
    return ok(res, rows.map((v) => ({
      ...toCard(v), rejectReason: v.rejectReason, hasRc: Boolean(v.rcFront), views: v.views, pendingRequests: v._count.purchaseRequests,
    })));
  } catch (error) {
    next(error);
  }
};

const EDIT_FIELDS = [
  "id", "title", "status", "category", "brand", "model", "variant", "price", "negotiable", "year", "kmDriven", "fuelType", "transmission",
  "ownership", "color", "registrationNumber", "area", "city", "state", "pincode", "description", "images", "rejectReason",
  "hidePhone", "hideLocation", "hideRegistrationNumber",
];
export const getMyVehicle = async (req, res, next) => {
  try {
    const v = await prisma.vehicle.findFirst({ where: { id: req.params.id, sellerId: req.user.id }, include: { category: { select: { name: true } } } });
    if (!v) return fail(res, "Vehicle not found", 404);
    const dto = toVehicleDTO(v);
    return ok(res, { ...Object.fromEntries(EDIT_FIELDS.map((k) => [k, dto[k] ?? null])), hasRc: Boolean(v.rcFront) });
  } catch (error) {
    next(error);
  }
};

// ---------------- Add / edit: check the form before vehicleController saves it ----------------
export const MAX_PHOTOS = 10;
const CATEGORIES = ["Car", "Bike", "Scooter", "Truck", "Bus", "Auto", "Tractor", "Commercial Vehicle"];
const FUELS = ["Petrol", "Diesel", "CNG", "Electric", "Hybrid"];
const GEARBOXES = ["Manual", "Automatic"];
const whole = (v) => (/^\d{1,10}$/.test(String(v ?? "")) ? Number(v) : NaN);
const adding = new Set(); // sellers with an "add vehicle" in progress

const checkForm = (b, seller) => {
  const brand = clean(b.brand, 40);
  const model = clean(b.model, 60);
  const variant = clean(b.variant, 60);
  const year = whole(b.year);
  const price = whole(b.price);
  const km = whole(b.kmDriven);
  const ownership = whole(b.ownership);
  if (!CATEGORIES.includes(b.category)) return { error: "Choose the vehicle type" };
  if (!brand || !model) return { error: "Brand and model are required" };
  if (!(year >= 1950 && year <= new Date().getFullYear() + 1)) return { error: "Enter a valid model year" };
  if (!(price >= 1000 && price <= 1e9)) return { error: "Enter a valid price" };
  if (!(km >= 0 && km <= 3e6)) return { error: "Enter the km driven" };
  if (!FUELS.includes(b.fuelType)) return { error: "Choose the fuel type" };
  if (!GEARBOXES.includes(b.transmission)) return { error: "Choose the gearbox" };
  if (!(ownership >= 1 && ownership <= 20)) return { error: "Choose the number of owners" };
  const registrationNumber = clean(b.registrationNumber, 20).toUpperCase();
  if (!registrationNumber) return { error: "Enter the registration number" };
  const city = clean(b.city, 60);
  const state = clean(b.state, 60);
  if (!city || !state) return { error: "City and state are required" };
  return {
    body: {
      title: [brand, model, variant].filter(Boolean).join(" "),
      category: b.category, brand, model, variant, year, price, kmDriven: km, ownership, registrationNumber, city, state,
      fuelType: b.fuelType, transmission: b.transmission, negotiable: String(b.negotiable === "true"),
      color: clean(b.color, 30), area: clean(b.area, 120), pincode: clean(b.pincode, 10),
      description: String(b.description ?? "").trim().slice(0, 2000),
      hidePhone: String(b.hidePhone === "true"), hideLocation: String(b.hideLocation === "true"),
      hideRegistrationNumber: String(b.hideRegistrationNumber === "true"),
      // Always the verified contact, never what the app sent
      ownerName: seller.fullName, ownerPhone: seller.phone,
    },
  };
};

export const prepareListing = async (req, res, next) => {
  try {
    const files = [...(req.files?.images || []), ...(req.files?.rcFront || [])];
    for (const f of files) {
      const type = imageType(f.buffer);
      if (!type) return fail(res, "Use JPG or PNG photos");
      Object.assign(f, { buffer: stripPhotoLocation(f.buffer), mimetype: type, originalname: "" });
    }
    const { error, body } = checkForm(req.body || {}, req.seller);
    if (error) return fail(res, error);

    let kept = 0;
    if (req.params.id) {
      let urls = [];
      try { urls = JSON.parse(req.body.existingImages || "[]"); } catch { /* treated as none */ }
      const vehicle = await prisma.vehicle.findFirst({ where: { id: req.params.id, sellerId: req.user.id }, select: { images: true } });
      if (!vehicle) return fail(res, "Vehicle not found", 404);
      const keep = (Array.isArray(urls) ? urls : []).filter((u) => vehicle.images.includes(u));
      kept = keep.length;
      body.existingImages = JSON.stringify(keep);
    } else {
      // A second tap while the photos are still uploading must not add the vehicle twice
      const me = req.user.id;
      if (adding.has(me)) return fail(res, "Your vehicle is already being added. Please wait a moment.", 409);
      adding.add(me);
      res.once("close", () => adding.delete(me));
    }
    const photos = kept + (req.files?.images?.length || 0);
    if (!photos) return fail(res, "Add at least one photo");
    if (photos > MAX_PHOTOS) return fail(res, `You can add up to ${MAX_PHOTOS} photos`);
    req.body = { ...body, clearEmpty: true };
    next();
  } catch (error) {
    next(error);
  }
};

// ============================================================
// ADMIN — /api/admin/app-sellers (routes/adminRoutes.js)
// ============================================================
const adminRow = (s) => ({
  id: s.id, fullName: s.fullName, phone: s.phone, whatsapp: s.whatsapp, city: s.city, state: s.state,
  idStatus: s.idStatus, idRejectReason: s.idRejectReason, idSubmittedAt: s.idSubmittedAt, idReviewedAt: s.idReviewedAt,
  accountName: s.user?.fullName || null,
  vehicles: s.user?.vehicles || [],
});
const adminInclude = { user: { select: { fullName: true, vehicles: { select: { id: true, title: true, status: true }, orderBy: { createdAt: "desc" }, take: 10 } } } };

// GET /app-sellers?status=PENDING|APPROVED|REJECTED|NOT_SUBMITTED
export const adminListSellers = async (req, res, next) => {
  try {
    const status = ["PENDING", "APPROVED", "REJECTED", "NOT_SUBMITTED"].includes(req.query.status) ? req.query.status : undefined;
    const [rows, pending] = await Promise.all([
      prisma.appSeller.findMany({ where: { idStatus: status }, orderBy: { updatedAt: status === "PENDING" ? "asc" : "desc" }, take: 200, include: adminInclude }),
      prisma.appSeller.count({ where: { idStatus: "PENDING" } }),
    ]);
    return ok(res, { sellers: rows.map(adminRow), pending });
  } catch (error) {
    next(error);
  }
};

// GET /app-sellers/:id -> also the ID photos, opened for this admin only. Each view is logged.
export const adminGetSeller = async (req, res, next) => {
  try {
    const s = await prisma.appSeller.findUnique({ where: { id: req.params.id }, include: adminInclude });
    if (!s) return fail(res, "Seller not found", 404);
    const open = (url) => (url ? openPrivateImage(url, s.userId).catch((e) => { console.error("ID photo could not be opened:", e.message); return null; }) : null);
    const [pan, aadhaar] = await Promise.all([open(s.panFile), open(s.aadhaarFile)]);
    if (s.panFile) {
      await prisma.activityLog.create({ data: { userId: req.user.id, action: "app_seller.id_viewed", entityType: "AppSeller", entityId: s.id } });
    }
    res.set("Cache-Control", "no-store");
    return ok(res, { ...adminRow(s), pan, aadhaar, hasPan: Boolean(s.panFile), hasAadhaar: Boolean(s.aadhaarFile) });
  } catch (error) {
    next(error);
  }
};

const decide = async (req, res, next, approved) => {
  try {
    const reason = clean(req.body?.reason, 500);
    if (!approved && !reason) return fail(res, "A reason is required");
    const s = await prisma.appSeller.findUnique({ where: { id: req.params.id } });
    if (!s) return fail(res, "Seller not found", 404);
    // An approved ID can be taken back later (for example after a fraud report)
    const from = approved ? ["PENDING"] : ["PENDING", "APPROVED"];
    const { count } = await prisma.appSeller.updateMany({
      where: { id: s.id, idStatus: { in: from } },
      data: {
        idStatus: approved ? "APPROVED" : "REJECTED", idRejectReason: approved ? null : reason,
        idReviewedAt: new Date(), idReviewedBy: req.user.id,
      },
    });
    if (!count) return fail(res, "This ID has already been checked or was not sent yet", 409);
    // Same check counts on the website (seller profile made when they first opened it from the app)
    await prisma.sellerProfile.updateMany({
      where: { userId: s.userId },
      data: approved
        ? { verificationStatus: "APPROVED", isApproved: true, rejectReason: null, reviewedAt: new Date(), reviewedBy: req.user.id }
        : { verificationStatus: "PENDING", isApproved: false },
    });
    if (!approved) {
      await prisma.vehicle.updateMany({
        where: { sellerId: s.userId, status: { in: LIVE_STATUSES }, isVerified: true },
        data: { isVerified: false, verificationOption: "UNVERIFIED", verificationPending: true },
      });
    }
    const title = approved ? "ID approved" : "ID not approved";
    const message = approved ? "Your ID is approved. We check your vehicle next." : `${reason}. Please send your ID again.`;
    await prisma.$transaction([
      prisma.notification.create({ data: { userId: s.userId, type: "SYSTEM_ALERT", title, message, metadata: { kind: "app_seller_id" } } }),
      prisma.activityLog.create({ data: { userId: req.user.id, action: approved ? "app_seller.id_approved" : "app_seller.id_rejected", entityType: "AppSeller", entityId: s.id, metadata: approved ? {} : { reason } } }),
    ]);
    pushToUser(s.userId, { title, body: message, data: { screen: "my-vehicles" } });
    return ok(res, { id: s.id, idStatus: approved ? "APPROVED" : "REJECTED" }, title);
  } catch (error) {
    next(error);
  }
};
export const adminApproveSeller = (req, res, next) => decide(req, res, next, true);
export const adminRejectSeller = (req, res, next) => decide(req, res, next, false);

// POST /api/partner/seller/web-login -> { url }  ("Open VehicleHub" in the app)
// Prepares the same account for the website's seller area, then gives a one-time sign-in link.
export const webLoginLink = async (req, res, next) => {
  try {
    const s = req.seller;
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { id: true, role: true, phone: true, sellerProfile: { select: { id: true } } },
    });
    if (!["BUYER", "SELLER", "DEALER"].includes(user.role)) return fail(res, "This account can't sell on VehicleHub", 403);
    const verified = s.idStatus === "APPROVED";
    const phone = normalizePhone(s.phone);
    const phoneFree = phone && !user.phone && !(await prisma.user.findFirst({ where: { phone, NOT: { id: user.id } }, select: { id: true } }));
    await prisma.$transaction([
      // The website's seller pages need the seller role and a seller profile. The app's ID check
      // decides "verified" (kept in step in decide() above), so the admin's website applications
      // list leaves these out.
      ...(user.role === "BUYER" || phoneFree
        ? [prisma.user.update({ where: { id: user.id }, data: { ...(user.role === "BUYER" && { role: "SELLER" }), ...(phoneFree && { phone }) } })]
        : []),
      ...(!user.sellerProfile
        ? [prisma.sellerProfile.create({
            data: {
              userId: user.id, sellerType: "INDIVIDUAL", ownerName: s.fullName, city: s.city, state: s.state,
              whatsappNumber: s.whatsapp, whatsappSameAsPhone: Boolean(s.whatsapp && s.whatsapp === s.phone),
              verificationStatus: verified ? "APPROVED" : "PENDING", isApproved: verified,
              ...(verified && { reviewedAt: s.idReviewedAt, reviewedBy: s.idReviewedBy }),
            },
          })]
        : []),
    ]);
    return ok(res, { url: createWebLoginLink(user.id) });
  } catch (error) {
    next(error);
  }
};

