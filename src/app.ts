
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

const app = express();

app.use(helmet());

app.use(
    cors({
        origin: env.CLIENT_URL,
        credentials: true,
    })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/departments", departmentRoutes);
app.use("/api/clinics", clinicRoutes);


app.get("/", (_req, res) => {
    res.status(200).json({
        success: true,
        message: "Welcome to Medora API",
    });
});


app.use(notFoundHandler);
app.use(globalErrorHandler);



export default app;
