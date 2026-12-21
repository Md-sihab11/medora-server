import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateBody } from "../../middleware/validate.js";
import { checkoutRateLimiter } from "../../middleware/rate-limit.js";
import {
  createCheckoutSession,
  getAdminPaymentHistory,
  getAppointmentPaymentStatus,
  getMyPaymentHistory,
  handleSslCommerzIpn,
  handleSslCommerzReturn,
  handleStripeWebhook,
} from "./payment.controller.js";
import { createCheckoutSchema } from "./payment.schemas.js";

const router = Router();

// Provider callbacks are public, but each provider response is verified server-to-server.
router.post("/webhook", handleStripeWebhook);
router.post("/sslcommerz/success", handleSslCommerzReturn);
router.post("/sslcommerz/fail", handleSslCommerzReturn);
router.post("/sslcommerz/cancel", handleSslCommerzReturn);
router.post("/sslcommerz/ipn", handleSslCommerzIpn);

router.use(authenticate);
router.post(
  "/checkout",
  authorize("PATIENT"),
  checkoutRateLimiter,
  validateBody(createCheckoutSchema),
  createCheckoutSession
);
router.get("/me", authorize("PATIENT"), getMyPaymentHistory);
router.get(
  "/appointment/:appointmentId",
  authorize("PATIENT"),
  getAppointmentPaymentStatus
);

export const paymentRoutes = router;

export const adminPaymentRoutes = Router();
adminPaymentRoutes.use(authenticate, authorize("ADMIN"));
adminPaymentRoutes.get("/", getAdminPaymentHistory);
