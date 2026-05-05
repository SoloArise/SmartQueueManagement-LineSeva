import { z } from "zod";
import {
  adminPurgeStaleTokens,
  cancelToken,
  completeToken,
  dequeueNext,
  enqueueToken,
  getHistory,
  getQueueAnalytics,
  getQueueStatus,
  getTokenDetails,
  getTokenPosition,
  getTokenWaitTime,
  listOrgTokens,
} from "../services/queue.service.js";

const joinSchema = z.object({
  customerName: z.string().min(2).max(200),
  issue: z.string().min(2).max(2000),
  queueType: z.enum(["NORMAL", "PRIORITY", "EMERGENCY"]).optional(),
  priority: z.enum(["normal", "urgent", "emergency"]).default("normal"),
  priorityScore: z.number().int().min(0).max(100).default(0),
  doctorId: z.string().min(1).optional(),
  serviceType: z.string().min(2).max(64).optional(),
});

const serveNextSchema = z.object({
  counterId: z.string().max(64).optional(),
});

export async function joinQueue(req, res, next) {
  try {
    const payload = joinSchema.parse(req.body);
    const token = await enqueueToken({
      orgId: req.params.orgId,
      user: req.user,
      ...payload,
    });
    res.status(201).json(token);
  } catch (error) {
    next(error);
  }
}

export async function serveNext(req, res, next) {
  try {
    const body = serveNextSchema.parse(req.body ?? {});
    const token = await dequeueNext({
      orgId: req.params.orgId,
      user: req.user,
      counterId: body.counterId,
    });
    if (!token) {
      return res.status(200).json({
        message: "Queue is empty",
        notification: "No waiting tokens — counters can stand by for the next arrival.",
      });
    }
    return res.json(token);
  } catch (error) {
    return next(error);
  }
}

export async function purgeStale(req, res, next) {
  try {
    const result = await adminPurgeStaleTokens({ orgId: req.params.orgId, user: req.user });
    res.json(result);
  } catch (error) {
    next(error);
  }
}

export async function markCompleted(req, res, next) {
  try {
    const token = await completeToken({
      orgId: req.params.orgId,
      tokenId: req.params.tokenId,
      user: req.user,
    });
    res.json(token);
  } catch (error) {
    next(error);
  }
}

export async function cancelCustomerToken(req, res, next) {
  try {
    const token = await cancelToken({
      orgId: req.params.orgId,
      tokenId: req.params.tokenId,
      user: req.user,
    });
    res.json(token);
  } catch (error) {
    next(error);
  }
}

export async function queueStatus(req, res, next) {
  try {
    const status = await getQueueStatus({ orgId: req.params.orgId, user: req.user });
    res.json(status);
  } catch (error) {
    next(error);
  }
}

export async function queueAnalytics(req, res, next) {
  try {
    const analytics = await getQueueAnalytics({ orgId: req.params.orgId, user: req.user });
    res.json(analytics);
  } catch (error) {
    next(error);
  }
}

export async function tokenDetails(req, res, next) {
  try {
    const token = await getTokenDetails({
      orgId: req.params.orgId,
      tokenId: req.params.tokenId,
      user: req.user,
    });
    res.json(token);
  } catch (error) {
    next(error);
  }
}

export async function tokenPosition(req, res, next) {
  try {
    const result = await getTokenPosition({
      orgId: req.params.orgId,
      tokenId: req.params.tokenId,
      user: req.user,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
}

export async function tokenWaitTime(req, res, next) {
  try {
    const result = await getTokenWaitTime({
      orgId: req.params.orgId,
      tokenId: req.params.tokenId,
      user: req.user,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
}

export async function history(req, res, next) {
  try {
    const result = await getHistory({ orgId: req.params.orgId, user: req.user });
    res.json(result);
  } catch (error) {
    next(error);
  }
}

export async function tokens(req, res, next) {
  try {
    const result = await listOrgTokens({ orgId: req.params.orgId, user: req.user });
    res.json(result);
  } catch (error) {
    next(error);
  }
}
