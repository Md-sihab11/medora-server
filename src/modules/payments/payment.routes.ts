
import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateBody } from "../../middleware/validate.js";

import {
  createCheckoutSession,
  handleStripeWebhook,
  getAppointmentPaymentStatus,
  cancelAppointmentPaymentCheckout,
  getAppointmentPaymentReceipt
} from "./payment.controller.js";

import { createCheckoutSchema } from "./payment.schemas.js";

const router = Router();

// Stripe webhook: Public route (must be before authentication)
router.post("/webhook", handleStripeWebhook);

// All routes below require authentication
router.use(authenticate);

// Patient checkout
router.post(
  "/checkout",
  authorize("PATIENT"),
  validateBody(createCheckoutSchema),
  createCheckoutSession
);
// Patient payment status and downloadable receipt data
router.post(
  "/appointment/:appointmentId/cancel",
  authorize("PATIENT"),
  cancelAppointmentPaymentCheckout
);
router.get(
  "/appointment/:appointmentId/receipt",
  authorize("PATIENT"),
  getAppointmentPaymentReceipt
);
router.get(
  "/appointment/:appointmentId",
  authorize("PATIENT"),
  getAppointmentPaymentStatus
);

export const paymentRoutes = router;
