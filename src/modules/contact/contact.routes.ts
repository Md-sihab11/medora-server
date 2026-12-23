import { Router } from "express";
import { validateBody } from "../../middleware/validate.js";
import { createContactMessage } from "./contact.controller.js";
import { createContactMessageSchema } from "./contact.schemas.js";
const router = Router();
router.post("/messages", validateBody(createContactMessageSchema), createContactMessage);
export const contactRoutes = router;
