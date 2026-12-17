import { Router } from "express";
import { validateBody } from "../../middleware/validate.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { triage } from "./triage.controller.js";
import { triageSchema } from "./triage.schemas.js";
const router = Router();
router.post("/triage", authenticate, authorize("PATIENT"), validateBody(triageSchema), triage);
export const aiRoutes = router;
