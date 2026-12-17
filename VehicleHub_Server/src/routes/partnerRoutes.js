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
import { mountChat, chatWriteLimiter } from "./conversationRoutes.js";

const router = Router();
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

router.post("/devices", partner.saveDevice);
router.delete("/devices", partner.removeDevice);

export default router;
