import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateBody } from "../../middleware/validate.js";
import {
  bookAppointment,
  changeAppointmentStatus,
  getMyAppointments,
  markAppointmentAttendance,
  saveConsultationNotes,
} from "./appointment.controller.js";
import {
  appointmentStatusSchema,
  attendanceSchema,
  bookAppointmentSchema,
  consultationNotesSchema,
} from "./appointment.schemas.js";

const router = Router();
router.use(authenticate);
router.post("/", authorize("PATIENT"), validateBody(bookAppointmentSchema), bookAppointment);
router.get("/me", authorize("PATIENT", "DOCTOR"), getMyAppointments);
router.patch("/:id/status", authorize("DOCTOR", "PATIENT"), validateBody(appointmentStatusSchema), changeAppointmentStatus);
router.patch("/:id/attendance", authorize("DOCTOR"), validateBody(attendanceSchema), markAppointmentAttendance);
router.patch("/:id/notes", authorize("DOCTOR"), validateBody(consultationNotesSchema), saveConsultationNotes);

export const appointmentRoutes = router;
