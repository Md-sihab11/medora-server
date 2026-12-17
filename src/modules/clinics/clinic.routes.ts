import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateBody } from "../../middleware/validate.js";
import { createClinic, getClinics, patchClinic } from "./clinic.controller.js";
import { createClinicSchema, updateClinicSchema } from "./clinic.schemas.js";

const router = Router();
router.get("/", getClinics);
router.post("/", authenticate, authorize("ADMIN"), validateBody(createClinicSchema), createClinic);
router.patch("/:id", authenticate, authorize("ADMIN"), validateBody(updateClinicSchema), patchClinic);
export const clinicRoutes = router;
