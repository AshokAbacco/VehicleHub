// VehicleHub/VehicleHub_Server/src/middleware/sellerAccess.js
import { prisma } from "../config/db.js";
import { isSellingRole } from "../utils/sellerAccount.js";

/**
 * Seller / Dealer areas. Open as soon as someone applies to sell (the admin checks the application
 * meanwhile, and until then they can list a few vehicles: utils/sellerAccount.js), and to people
 * selling from the Motor Konnect app. Closed when the application was rejected or suspended.
 * Admins pass through. (Name kept so the routes don't change.)
 */
export const requireApprovedSeller = async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: "Authentication required" });
    if (req.user.role === "ADMIN") return next();
    if (!isSellingRole(req.user.role)) {
      return res.status(403).json({ success: false, message: "Apply to sell on VehicleHub first." });
    }
    const u = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { sellerProfile: { select: { verificationStatus: true } }, appSeller: { select: { id: true } } },
    });
    const status = u?.sellerProfile?.verificationStatus;
    if (u?.appSeller || ["PENDING", "APPROVED"].includes(status)) return next();
    return res.status(403).json({
      success: false,
      code: "SELLER_NOT_APPROVED",
      message: status === "REJECTED" ? "Your seller application was not approved." : "Your seller account is not active.",
    });
  } catch (error) {
    next(error);
  }
};
