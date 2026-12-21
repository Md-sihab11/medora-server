
import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateBody } from "../../middleware/validate.js";

import {
  createSupportTicket,
  listMySupportTickets,
} from "./support.controller.js";

import { createSupportTicketSchema } from "./support.schemas.js";

const router = Router();

router.use(authenticate);

router.post(
  "/tickets",
  authorize("PATIENT", "DOCTOR"),
  validateBody(createSupportTicketSchema),
  createSupportTicket
);

router.get(
  "/tickets/me",
  authorize("PATIENT", "DOCTOR"),
  listMySupportTickets
);

export const supportRoutes = router;
