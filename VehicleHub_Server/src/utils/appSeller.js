// VehicleHub/VehicleHub_Server/src/utils/appSeller.js
import { prisma } from "../config/db.js";

/**
 * A vehicle sold from the Motor Konnect app becomes "Verified" only when the admin approved the seller's
 * ID AND the vehicle with its RC photo. Returns why it can't be verified yet, or null.
 * Website sellers were checked when they registered, so this never applies to them.
 */
export const verificationBlocker = async (vehicle) => {
  const seller = vehicle?.sellerId
    ? await prisma.appSeller.findUnique({ where: { userId: vehicle.sellerId }, select: { idStatus: true } })
    : null;
  if (!seller) return null;
  if (seller.idStatus === "PENDING") return "Check this seller's ID first (Seller ID Checks), then approve the vehicle.";
  if (seller.idStatus !== "APPROVED") return "This seller hasn't passed the ID check yet. The vehicle stays live as Unverified until then.";
  if (!vehicle.rcFront) return "This vehicle has no RC photo. It stays live as Unverified until the seller adds one.";
  return null;
};
