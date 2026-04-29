import { Router } from "express";
import { createOrg, getOrgs } from "../controllers/org.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";

const router = Router();

router.get("/", requireAuth, getOrgs);
router.post("/", createOrg);

export default router;
