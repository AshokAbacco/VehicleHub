// VehicleHub/VehicleHub_Server/src/routes/partnerRoutes.js
// ============================================================
// API for the Motor Konnect app's server. Mounted at /api/partner (app.js), before the general rate
// limit because every app user arrives from the same server address.
// Needs PARTNER_API_KEY in .env — see middleware/partnerAuth.js.
// ============================================================
import { Router } from "express";
import { requirePartnerKey, loadCustomer, requireCustomer } from "../middleware/partnerAuth.js";
import * as partner from "../controllers/partnerController.js";
import * as buyer from "../controllers/buyerController.js";
import { reportVehicle } from "../controllers/conversationController.js";
import * as seller from "../controllers/appSellerController.js";
import * as vehicles from "../controllers/vehicleController.js";
import * as sellerRequests from "../controllers/sellerPurchaseRequestController.js";
import { uploadFields } from "../middleware/uploadMiddleware.js";
import { mountChat, chatWriteLimiter } from "./conversationRoutes.js";

const router = Router();

// Phone notification from the Motor Konnect server (booking or parts order update).
// Before loadCustomer on purpose: it never creates an account for someone who has none.
router.post("/notify", requirePartnerKey, partner.notifyCustomer);

router.use(requirePartnerKey, loadCustomer);

// Browse (no login needed)
router.get("/vehicles", partner.listVehicles);
router.get("/vehicles/filters", partner.getFilters); // before "/:id"
router.get("/vehicles/:id", partner.getVehicle);

// Everything below belongs to the signed-in customer
router.use(requireCustomer);
router.post("/vehicles/:id/report", chatWriteLimiter, reportVehicle);

router.get("/cart", partner.getCart);
router.post("/cart", partner.addToCart);
router.delete("/cart/:vehicleId", partner.removeFromCart);

router.get("/requests", buyer.getMyPurchaseRequests);
router.post("/requests", chatWriteLimiter, buyer.createPurchaseRequest);
router.patch("/requests/:id/cancel", buyer.cancelPurchaseRequest);

router.use("/conversations", mountChat(Router()));

// Sell from the app (controllers/appSellerController.js). Ownership is checked in every controller.
const listingUpload = uploadFields([{ name: "images", maxCount: seller.MAX_PHOTOS }, { name: "rcFront", maxCount: 1 }]);
const idUpload = uploadFields([{ name: "pan", maxCount: 1 }, { name: "aadhaar", maxCount: 1 }]);
const sell = Router();
sell.use((req, res, next) => {
  req.fromApp = true; // the app's vehicle limit (utils/sellerAccount.js)
  next();
});
sell.use(seller.loadSeller);
sell.get("/", seller.getSeller);
sell.put("/", chatWriteLimiter, seller.saveSeller);
sell.use(seller.requireSeller);
sell.post("/id", chatWriteLimiter, idUpload, seller.submitId);
sell.post("/web-login", chatWriteLimiter, seller.webLoginLink); // "Open VehicleHub" (utils/appWebLogin.js)
sell.get("/vehicles", seller.listMyVehicles);
sell.post("/vehicles", chatWriteLimiter, listingUpload, seller.prepareListing, vehicles.createVehicle);
sell.get("/vehicles/:id", seller.getMyVehicle);
sell.put("/vehicles/:id", chatWriteLimiter, listingUpload, seller.prepareListing, vehicles.updateVehicle);
sell.patch("/vehicles/:id/sold", vehicles.soldVehicle);
sell.delete("/vehicles/:id", vehicles.deleteVehicle);
sell.get("/requests", sellerRequests.getSellerPurchaseRequests);
sell.patch("/requests/:id/accept", sellerRequests.acceptPurchaseRequest);
sell.patch("/requests/:id/reject", sellerRequests.rejectPurchaseRequest);
router.use("/seller", sell);

router.post("/devices", partner.saveDevice);
router.delete("/devices", partner.removeDevice);

export default router;
