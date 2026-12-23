import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { listMyFavorites, removeFavorite, saveFavorite } from "./favorites.controller.js";

const router = Router();
router.use(authenticate, authorize("PATIENT"));
router.get("/", listMyFavorites);
router.post("/:doctorId", saveFavorite);
router.delete("/:doctorId", removeFavorite);
export const favoritesRoutes = router;
