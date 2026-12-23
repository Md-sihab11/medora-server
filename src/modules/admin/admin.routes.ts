
import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateBody } from "../../middleware/validate.js";

import {
  listAppointments,
  listUsers,
  updateUserStatus,
  updateUserRole,
  listContactMessages,
  updateContactMessage,
} from "./admin.controller.js";

import {
  listAdminPayments,
  getAdminPaymentById,
} from "./admin-payment.controller.js";

import {
  listAllSupportTickets,
  adminUpdateSupportTicket,
} from "../support/support.controller.js";

import { updateSupportTicketSchema } from "../support/support.schemas.js";
import { updateContactMessageSchema, updateUserRoleSchema, updateUserStatusSchema } from "./admin.schemas.js";

const router = Router();

router.use(authenticate, authorize("ADMIN"));

router.get("/users", listUsers);
router.get("/appointments", listAppointments);

router.get("/payments", listAdminPayments);
router.get("/payments/:id", getAdminPaymentById);

router.get("/support/tickets", listAllSupportTickets);
router.get("/contact-messages", listContactMessages);
router.patch("/contact-messages/:id", validateBody(updateContactMessageSchema), updateContactMessage);

router.patch(
  "/support/tickets/:id",
  validateBody(updateSupportTicketSchema),
  adminUpdateSupportTicket
);

router.patch(
  "/users/:id/status",
  validateBody(updateUserStatusSchema),
  updateUserStatus
);
router.patch(
  "/users/:id/role",
  validateBody(updateUserRoleSchema),
  updateUserRole
);

export const adminRoutes = router;
