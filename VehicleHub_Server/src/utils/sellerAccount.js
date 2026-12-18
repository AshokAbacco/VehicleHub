// VehicleHub/VehicleHub_Server/src/utils/sellerAccount.js
// ============================================================
// Seller vs Dealer — the two selling roles, and how many vehicles each may list.
//
//   SELLER  an individual. DEALER  a business / shop (listings carry the shop name).
//   Both apply through POST /api/sellers/register and can list vehicles straight away while the
//   admin checks the application. People selling from the Motor Konnect app are sellers too.
//
// Limits count UNSOLD vehicles (draft, pending, live, rejected); sold or deleted ones free a place:
//                       not verified yet    verified
//   VehicleHub website        5             unlimited
//   Motor Konnect app         5             25  (more: on the website, same account)
// Verified = the admin approved the website seller application OR the app seller's ID check.
// Every record is scoped to the signed-in account (vehicle.sellerId = user.id).
// ============================================================
import { prisma } from "../config/db.js";

export const SELLING_ROLES = ["SELLER", "DEALER"];
export const isSellingRole = (role) => SELLING_ROLES.includes(role);

// Application type -> login role given on approval
export const roleForSellerType = (sellerType) => (sellerType === "DEALER" ? "DEALER" : "SELLER");

export const UNVERIFIED_LISTING_LIMIT = 5;
export const APP_VERIFIED_LISTING_LIMIT = 25;
// Listings that count against the limit (everything except finished ones)
export const OPEN_LISTING_STATUSES = ["DRAFT", "PENDING", "APPROVED", "AVAILABLE", "REJECTED"];

export const accountTypeLabel = (role) => (role === "DEALER" ? "Dealer" : role === "SELLER" ? "Seller" : null);

/** Approved website application or approved app ID check */
export const isVerifiedSeller = async (userId) => {
  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: { sellerProfile: { select: { verificationStatus: true } }, appSeller: { select: { idStatus: true } } },
  });
  return u?.sellerProfile?.verificationStatus === "APPROVED" || u?.appSeller?.idStatus === "APPROVED";
};

/**
 * How many more listings this account may add.
 * fromApp: the request came through the Motor Konnect app (partner API).
 * -> { limit: number|null, open, remaining: number|null, canAdd, verified, moreOnWebsite }
 * limit/remaining are null when there is no limit (admins, verified sellers on the website).
 */
export const listingAllowance = async (user, { fromApp = false } = {}) => {
  if (user?.role === "ADMIN") return { limit: null, open: null, remaining: null, canAdd: true, verified: true, moreOnWebsite: false };
  const [verified, open] = await Promise.all([
    isVerifiedSeller(user.id),
    prisma.vehicle.count({ where: { sellerId: user.id, status: { in: OPEN_LISTING_STATUSES } } }),
  ]);
  const limit = !verified ? UNVERIFIED_LISTING_LIMIT : fromApp ? APP_VERIFIED_LISTING_LIMIT : null;
  const remaining = limit === null ? null : Math.max(0, limit - open);
  return {
    limit, open, remaining, canAdd: limit === null || remaining > 0, verified,
    // the app's limit is reached, but the website (unlimited for verified sellers) still has room
    moreOnWebsite: fromApp && verified && remaining === 0,
  };
};

export const limitMessage = (allowance) =>
  allowance.verified
    ? `You can have up to ${allowance.limit} unsold vehicles in the app. Add more on the VehicleHub website with the same account, or mark one as sold.`
    : `You can have up to ${UNVERIFIED_LISTING_LIMIT} unsold vehicles until your profile is verified. Mark one as sold or delete one to add another.`;

/** 409 answer when the limit is reached */
export const listingLimitError = (res, allowance) =>
  res.status(409).json({ success: false, code: "SELLER_LISTING_LIMIT", message: limitMessage(allowance), allowance });
