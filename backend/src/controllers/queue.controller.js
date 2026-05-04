import { z } from "zod";
import {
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
  customerName: z.string().min(2),
  issue: z.string().min(2),
  queueType: z.enum(["NORMAL", "PRIORITY"]).optional(),
  priority: z.enum(["normal", "urgent"]).default("normal"),
  priorityScore: z.number().int().min(0).max(100).default(0),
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
    const token = await dequeueNext({ orgId: req.params.orgId, user: req.user });
    if (!token) {
      return res.status(200).json({ message: "Queue is empty" });
    }
    return res.json(token);
  } catch (error) {
    return next(error);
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
