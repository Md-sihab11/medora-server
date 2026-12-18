import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateBody } from "../../middleware/validate.js";
import {
  bookAppointment,
  changeAppointmentStatus,
  getMyAppointments,
} from "./appointment.controller.js";
import {
  appointmentStatusSchema,
  bookAppointmentSchema,
} from "./appointment.schemas.js";

const router = Router();

router.use(authenticate);
router.post(
  "/",
  authorize("PATIENT"),
  validateBody(bookAppointmentSchema),
  bookAppointment
);
router.get("/me", authorize("PATIENT", "DOCTOR"), getMyAppointments);
router.patch(
  "/:id/status",
  authorize("DOCTOR", "PATIENT"),
  validateBody(appointmentStatusSchema),
  changeAppointmentStatus
);

export const appointmentRoutes = router;
