import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateBody } from "../../middleware/validate.js";
import {
  applyDoctor,
  getFeaturedDoctors,
  getMyDoctorProfile,
  getPendingDoctors,
  reviewDoctor,
  searchDoctors,
} from "./doctor.controller.js";
import { applyDoctorSchema, reviewDoctorSchema } from "./doctor.schemas.js";

const router = Router();
router.get("/featured", getFeaturedDoctors);
router.get("/", searchDoctors);
router.post(
  "/apply",
  authenticate,
  authorize("PATIENT", "DOCTOR"),
  validateBody(applyDoctorSchema),
  applyDoctor
);
router.get("/me", authenticate, authorize("DOCTOR"), getMyDoctorProfile);

export const doctorRoutes = router;

export const adminDoctorRoutes = Router();
adminDoctorRoutes.get("/pending", authenticate, authorize("ADMIN"), getPendingDoctors);
adminDoctorRoutes.patch(
  "/:id/review",
  authenticate,
  authorize("ADMIN"),
  validateBody(reviewDoctorSchema),
  reviewDoctor
);
