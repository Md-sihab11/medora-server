import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateBody } from "../../middleware/validate.js";
import { checkoutRateLimiter } from "../../middleware/rate-limit.js";
import {
  createCheckoutSession,
  handleStripeWebhook,
  getAppointmentPaymentStatus
} from "./payment.controller.js";
import { createCheckoutSchema } from "./payment.schemas.js";

const router = Router();

// Stripe webhook: Public route authenticated by the Stripe signature.
router.post("/webhook", handleStripeWebhook);

router.use(authenticate);
router.post(
  "/checkout",
  authorize("PATIENT"),
  checkoutRateLimiter,
  validateBody(createCheckoutSchema),
  createCheckoutSession
);
router.get(
  "/appointment/:appointmentId",
  authorize("PATIENT"),
  getAppointmentPaymentStatus
);

export const paymentRoutes = router;
