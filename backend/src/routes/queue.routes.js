import { Router } from "express";
import { requireAuth, requireOrgScope, requireRole } from "../middleware/auth.middleware.js";
import {
  cancelCustomerToken,
  history,
  joinQueue,
  markCompleted,
  purgeStale,
  queueAnalytics,
  queueStatus,
  serveNext,
  tokenDetails,
  tokenPosition,
  tokenWaitTime,
  tokens,
} from "../controllers/queue.controller.js";

const router = Router();

router.post("/:orgId/queue/join", requireAuth, requireOrgScope(), joinQueue);
router.post("/:orgId/queue/serve-next", requireAuth, requireOrgScope(), requireRole("ADMIN"), serveNext);
router.post("/:orgId/queue/purge-stale", requireAuth, requireOrgScope(), requireRole("ADMIN"), purgeStale);
router.get("/:orgId/queue/status", requireAuth, requireOrgScope(), queueStatus);
router.get("/:orgId/queue/analytics", requireAuth, requireOrgScope(), requireRole("ADMIN"), queueAnalytics);
router.patch("/:orgId/tokens/:tokenId/complete", requireAuth, requireOrgScope(), requireRole("ADMIN"), markCompleted);
router.patch("/:orgId/tokens/:tokenId/cancel", requireAuth, requireOrgScope(), cancelCustomerToken);
router.get("/:orgId/tokens/:tokenId", requireAuth, requireOrgScope(), tokenDetails);
router.get("/:orgId/tokens/:tokenId/position", requireAuth, requireOrgScope(), tokenPosition);
router.get("/:orgId/tokens/:tokenId/wait-time", requireAuth, requireOrgScope(), tokenWaitTime);
router.get("/:orgId/history", requireAuth, requireOrgScope(), requireRole("ADMIN"), history);
router.get("/:orgId/tokens", requireAuth, requireOrgScope(), tokens);

export default router;
