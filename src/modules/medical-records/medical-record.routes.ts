import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import {
  getMySymptomLogs,
  getPatientSymptomLogs,
} from "./medical-record.controller.js";

const router = Router();
router.get("/me/symptoms", authenticate, authorize("PATIENT"), getMySymptomLogs);
router.get("/patients/:patientId/symptoms", authenticate, authorize("DOCTOR"), getPatientSymptomLogs);

export const medicalRecordRoutes = router;
