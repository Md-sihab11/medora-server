import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { getOperatorAnalytics } from "./analytics.controller.js";
const router = Router();
router.get("/operator", authenticate, authorize("ADMIN"), getOperatorAnalytics);
export const analyticsRoutes = router;
