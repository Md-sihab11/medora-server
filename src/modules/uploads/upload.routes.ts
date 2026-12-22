import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { validateBody } from "../../middleware/validate.js";
import { uploadImage } from "./upload.controller.js";
import { uploadImageSchema } from "./upload.schemas.js";

const router = Router();
router.post("/image", authenticate, validateBody(uploadImageSchema), uploadImage);

export const uploadRoutes = router;
