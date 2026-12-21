import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { createRateLimiter } from "../../middleware/rate-limit.js";
import { validateBody } from "../../middleware/validate.js";
import {
  changeSupportTicketStatus,
  createSupportTicket,
  getSupportTickets,
} from "./support.controller.js";
import { createSupportTicketSchema, updateSupportTicketSchema } from "./support.schemas.js";

const router = Router();
const supportSubmissionLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: "Too many support requests. Please try again later",
});

router.post("/", supportSubmissionLimiter, validateBody(createSupportTicketSchema), createSupportTicket);
router.get("/", authenticate, authorize("ADMIN"), getSupportTickets);
router.patch("/:id", authenticate, authorize("ADMIN"), validateBody(updateSupportTicketSchema), changeSupportTicketStatus);

export const supportRoutes = router;
