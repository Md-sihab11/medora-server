import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateBody } from "../../middleware/validate.js";
import { applyDoctor, getDoctorById, getMyDoctorProfile, getPendingDoctors, reviewDoctor, searchDoctors } from "./doctor.controller.js";
import { applyDoctorSchema, reviewDoctorSchema } from "./doctor.schemas.js";

const router = Router();
router.get("/", searchDoctors);
router.post("/apply", authenticate, authorize("PATIENT"), validateBody(applyDoctorSchema), applyDoctor);
router.get("/me", authenticate, authorize("DOCTOR"), getMyDoctorProfile);
router.get("/:id", getDoctorById);
export const doctorRoutes = router;

export const adminDoctorRoutes = Router();
adminDoctorRoutes.get("/pending", authenticate, authorize("ADMIN"), getPendingDoctors);
adminDoctorRoutes.patch("/:id/review", authenticate, authorize("ADMIN"), validateBody(reviewDoctorSchema), reviewDoctor);
