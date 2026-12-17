import { Router } from "express";
import { validateBody } from "../../middleware/validate.js";
import { triage } from "./triage.controller.js";
import { triageSchema } from "./triage.schemas.js";
const router = Router();
router.post("/triage", validateBody(triageSchema), triage);
export const aiRoutes = router;
