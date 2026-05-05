import { Router } from "express";
import { requireAuth, requireOrgScope, requireRole } from "../middleware/auth.middleware.js";
import { createDoctorHandler, listDoctorsHandler } from "../controllers/doctor.controller.js";

const router = Router();

router.get("/:orgId/doctors", requireAuth, requireOrgScope(), listDoctorsHandler);
router.post("/:orgId/doctors", requireAuth, requireOrgScope(), requireRole("ADMIN"), createDoctorHandler);

export default router;
