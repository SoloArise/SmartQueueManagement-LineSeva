import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.middleware.js";
import {
  history,
  joinQueue,
  markCompleted,
  queueAnalytics,
  queueStatus,
  serveNext,
  tokenDetails,
  tokenPosition,
  tokenWaitTime,
  tokens,
} from "../controllers/queue.controller.js";

const router = Router();

router.post("/:orgId/queue/join", requireAuth, joinQueue);
router.post("/:orgId/queue/serve-next", requireAuth, requireRole("ADMIN"), serveNext);
router.get("/:orgId/queue/status", requireAuth, queueStatus);
router.get("/:orgId/queue/analytics", requireAuth, requireRole("ADMIN"), queueAnalytics);
router.patch("/:orgId/tokens/:tokenId/complete", requireAuth, requireRole("ADMIN"), markCompleted);
router.get("/:orgId/tokens/:tokenId", requireAuth, tokenDetails);
router.get("/:orgId/tokens/:tokenId/position", requireAuth, tokenPosition);
router.get("/:orgId/tokens/:tokenId/wait-time", requireAuth, tokenWaitTime);
router.get("/:orgId/history", requireAuth, requireRole("ADMIN"), history);
router.get("/:orgId/tokens", requireAuth, tokens);

export default router;
