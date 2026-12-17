// VehicleHub/VehicleHub_Server/app.js
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import compression from "compression";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import dotenv from "dotenv";
dotenv.config();

import SellerRoutes from "./src/routes/sellerRoutes.js";
import { notFound, errorHandler } from "./src/middleware/errorMiddleware.js";
import { authenticateUser } from "./src/middleware/authMiddleware.js";
import routes from "./src/routes/index.js";
import authRoutes from "./src/routes/authRoutes.js";
import VehicleRoutes from "./src/routes/vehicleRoutes.js";
import contactUsRoutes from "./src/routes/contactUs.routes.js";
import conversationRoutes from "./src/routes/conversationRoutes.js";
import partnerRoutes from "./src/routes/partnerRoutes.js";
import { reportVehicle } from "./src/controllers/conversationController.js";
import { requireAuth } from "./src/middleware/authMiddleware.js";


const app = express();

// Render puts one proxy in front of this server: without this, every visitor shares one rate limit
app.set("trust proxy", 1);

// crossOriginResourcePolicy: the frontend runs on a different origin/port.
// Uploaded files live in Cloudflare R2 (see src/utils/storeUpload.js), not on this server.
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || "*",
    credentials: true,
  }),
);
app.use(compression());
app.use(morgan("dev"));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());



 // Routs
app.use("/api/sellers", SellerRoutes);
app.use("/api/auth", authRoutes);

// Vehicle routes
app.use("/api/vehicles", VehicleRoutes);

app.use("/api/contact-us", contactUsRoutes);

// Chat refreshes often and the app's server calls from one address: both have their own limits
app.use("/api/conversations", conversationRoutes);
app.use("/api/partner", partnerRoutes); // Motor Konnect app

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

app.get("/health", (req, res) =>
  res.json({ status: "ok", service: "vehiclehub-server" }),
);
app.post("/api/vehicles/:id/report", authenticateUser, requireAuth, reportVehicle);
app.use("/api", routes);

app.use(authenticateUser);
app.use(notFound);
app.use(errorHandler);

export default app;