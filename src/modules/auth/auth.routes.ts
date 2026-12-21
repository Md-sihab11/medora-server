import { Router } from "express";
import { asyncHandler } from "../../lib/async-handler.js";
import { authRateLimiter } from "../../middleware/rate-limit.js";
import { authenticate } from "../../middleware/authenticate.js";
import { validateBody } from "../../middleware/validate.js";
import { login, logout, me, register } from "./auth.controller.js";
import { loginSchema, registerSchema } from "./auth.schemas.js";

const router = Router();
router.post("/register", authRateLimiter, validateBody(registerSchema), asyncHandler(register));
router.post("/login", authRateLimiter, validateBody(loginSchema), asyncHandler(login));
router.post("/logout", authenticate, asyncHandler(logout));
router.get("/me", authenticate, asyncHandler(me));
export default router;
