import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import { getDatabase } from "./config/database.js";
import { asyncHandler } from "./lib/async-handler.js";
import { notFoundHandler } from "./middleware/not-found.js";
import { globalErrorHandler } from "./middleware/error-handler.js";
import { verifyRequestOrigin } from "./middleware/verify-request-origin.js";
import { authRoutes } from "./modules/auth/index.js";
import { userRoutes } from "./modules/users/index.js";
import { departmentRoutes } from "./modules/departments/index.js";
import { clinicRoutes } from "./modules/clinics/index.js";
import { doctorRoutes, adminDoctorRoutes } from "./modules/doctors/index.js";
import { availabilityRoutes } from "./modules/availability/index.js";
import { appointmentRoutes } from "./modules/appointments/index.js";
import { prescriptionRoutes } from "./modules/prescriptions/index.js";
import { reviewRoutes } from "./modules/reviews/index.js";
import { aiRoutes } from "./modules/ai/index.js";
import { adminRoutes } from "./modules/admin/index.js";
import { analyticsRoutes } from "./modules/analytics/index.js";
import { paymentRoutes } from "./modules/payments/index.js";
import { supportRoutes } from "./modules/support/index.js";
import { uploadRoutes } from "./modules/uploads/index.js";
import { favoritesRoutes } from "./modules/favorites/index.js";
import { contactRoutes } from "./modules/contact/index.js";

const app = express();

app.disable("x-powered-by");
app.use(helmet());
app.use(
  cors({
    origin: new URL(env.CLIENT_URL).origin,
    credentials: true,
  })
);
app.use(verifyRequestOrigin);

// Stripe requires the unparsed request body for signature verification.
app.use(
  "/api/payments/webhook",
  express.raw({ type: "application/json", limit: "1mb" })
);
app.use("/api/uploads", express.json({ limit: "8mb" }));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(cookieParser());

app.get(
  "/health",
  asyncHandler(async (_req, res) => {
    await getDatabase().command({ ping: 1 });
    res.status(200).json({
      success: true,
      status: "ok",
      database: "connected",
      timestamp: new Date().toISOString(),
    });
  })
);

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api/favorites", favoritesRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/departments", departmentRoutes);
app.use("/api/clinics", clinicRoutes);
app.use("/api/doctors", doctorRoutes);
app.use("/api/admin/doctors", adminDoctorRoutes);
app.use("/api/availability", availabilityRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/prescriptions", prescriptionRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/support", supportRoutes);

app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to Medora API",
  });
});

app.use(notFoundHandler);
app.use(globalErrorHandler);

export default app;
