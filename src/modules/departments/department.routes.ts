import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validateBody } from "../../middleware/validate.js";
import { createDepartment, getDepartments, patchDepartment } from "./department.controller.js";
import { createDepartmentSchema, updateDepartmentSchema } from "./department.schemas.js";

const router = Router();
router.get("/", getDepartments);
router.post("/", authenticate, authorize("ADMIN"), validateBody(createDepartmentSchema), createDepartment);
router.patch("/:id", authenticate, authorize("ADMIN"), validateBody(updateDepartmentSchema), patchDepartment);
export const departmentRoutes = router;
