
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { notFoundHandler } from "./middleware/not-found.js";
import { globalErrorHandler } from "./middleware/error-handler.js";

import { env } from "./config/env.js";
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

const app = express();

app.use(helmet());

app.use(
    cors({
        origin: env.CLIENT_URL,
        credentials: true,
    })
);


// Stripe webhook must receive raw body
app.use(
    "/api/payments/webhook",
    express.raw({ type: "application/json" })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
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


app.get("/", (_req, res) => {
    res.status(200).json({
        success: true,
        message: "Welcome to Medora API",
    });
});


app.use(notFoundHandler);
app.use(globalErrorHandler);



export default app;
