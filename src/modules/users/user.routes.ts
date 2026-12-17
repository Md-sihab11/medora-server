
import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { validateBody } from "../../middleware/validate.js";

import {
  getMyProfile,
  updateMyProfile,
} from "./user.controller.js";

import { updateMyProfileSchema } from "./user.schemas.js";

const router = Router();

router.get("/me", authenticate, getMyProfile);

router.patch(
  "/me",
  authenticate,
  validateBody(updateMyProfileSchema),
  updateMyProfile
);

export const userRoutes = router;
