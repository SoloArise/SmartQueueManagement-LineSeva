import {
  getOrCreateOrgQueue,
  runtimeStore,
  removeQueueItemByTokenId,
} from "../data/store.js";
import { buildTokenNumber } from "../utils/token-number.js";
import { getDb, invalidateMongoConnection } from "../utils/mongo.js";
import { nanoid } from "nanoid";
import { createKeyedLock } from "../utils/async-lock.js";
import {
  resolvePriorityTier,
  tierToPersistedQueueType,
  iterateTierQueuesInServeOrder,
  TIER_RANK,
} from "../utils/priority-tier.js";
import { normalizeBankServiceType, bankAvgMinutes } from "../constants/bank-services.js";
import * as doctorService from "./doctor.service.js";

const MOVING_AVERAGE_WINDOW = 10;
const joinLock = createKeyedLock();

function assertOrgAccess(user, orgId) {
  if (!user) {
    throw new Error("Unauthorized");
  }
  if (user.role === "ADMIN") {
    if (user.orgId !== orgId) {
      throw new Error("Forbidden for this organization");
    }
    return;
  }
  if (user.role === "USER") {
    return;
  }
  throw new Error("Forbidden for this organization");
}

/** Customers may only read their own tokens; admins may read org tokens. */
function assertTokenReadable(user, token) {
  assertOrgAccess(user, token.orgId);
  if (user.role === "USER" && token.userId !== user.userId) {
    throw new Error("Forbidden for this organization");
  }
}

function orgMatchesType(organization, kind) {
  return (organization?.type || "").toLowerCase() === kind;
}

function startOfUtcDay(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function isStaleWaitingToken(token) {
  if (token.status !== "WAITING") return false;
  const tokenDay = startOfUtcDay(token.createdAt instanceof Date ? token.createdAt : new Date(token.createdAt));
  const today = startOfUtcDay(new Date());
  return tokenDay.getTime() < today.getTime();
}

async function purgeStaleWaitingTokens(orgId) {
  const orgQueue = getOrCreateOrgQueue(orgId);
  const stale = Array.from(runtimeStore.tokens.values()).filter(
    (t) => t.orgId === orgId && isStaleWaitingToken(t),
  );
  for (const token of stale) {
    token.status = "CANCELLED";
    token.cancelledAt = new Date();
    token.notification =
      "This waiting token expired after the business day and was closed automatically.";
    removeQueueItemByTokenId(orgQueue, token.id);
    if (token.doctorId) {
      await doctorService.releaseDoctorSlot(orgId, token.doctorId);
    }
    runtimeStore.history.push({
      id: nanoid(),
      orgId,
      tokenId: token.id,
      tokenNumber: token.tokenNumber,
      action: "TOKEN_CANCELLED",
      note: "Stale waiting token purged (daily boundary)",
      createdAt: new Date(),
    });
    await persistTokenServiceTracking(token);
  }
}

function findExistingWaitingInMemory(userId, orgId) {
  return Array.from(runtimeStore.tokens.values()).find(
    (t) => t.orgId === orgId && t.userId === userId && t.status === "WAITING",
  );
}

async function findExistingWaitingMongo(userId, orgId) {
  try {
    const db = await getDb();
    const row = await db.collection("tokens").findOne({
      org_id: orgId,
      user_id: userId,
      status: "WAITING",
    });
    const tid = row?.token_id || row?.tokenId;
    if (!tid) return null;
    return runtimeStore.tokens.get(tid) || null;
  } catch {
    return null;
  }
}

function tierKeyForQueue(queueKey) {
  if (queueKey === "emergencyQueue") return "emergency";
  if (queueKey === "urgentQueue") return "urgent";
  return "normal";
}

function enqueueIntoTier(orgQueue, tier, queueItem) {
  if (tier === "emergency") orgQueue.emergencyQueue.enqueue(queueItem);
  else if (tier === "urgent") orgQueue.urgentQueue.enqueue(queueItem);
  else orgQueue.normalQueue.enqueue(queueItem);
}

/** Builds cross-tier order: emergency → urgent → normal, FIFO inside each tier. */
function buildMergedQueueSequence(orgQueue) {
  const merged = [];
  for (const { key, q } of iterateTierQueuesInServeOrder(orgQueue)) {
    const tier = tierKeyForQueue(key);
    for (const item of q.values()) {
      merged.push({ tier, item });
    }
  }
  return merged;
}

function getMergedPosition(orgQueue, tokenId) {
  const merged = buildMergedQueueSequence(orgQueue);
  const idx = merged.findIndex((entry) => entry.item.tokenId === tokenId);
  if (idx === -1) return -1;
  return idx + 1;
}

/** Position if a virtual token joined at end of `tier` (used for ETA boards). */
function getProjectedJoinPosition(orgQueue, tier) {
  let position = 1;
  const tiersOrder = ["emergency", "urgent", "normal"];
  const lengths = {
    emergency: orgQueue.emergencyQueue.size(),
    urgent: orgQueue.urgentQueue.size(),
    normal: orgQueue.normalQueue.size(),
  };
  for (const t of tiersOrder) {
    const extra = t === tier ? 1 : 0;
    const len = lengths[t] + extra;
    if (tier === t) {
      return position + len - 1;
    }
    position += lengths[t];
  }
  return position;
}

function notificationForJoin(token, organization, extras = {}) {
  const tier = token.priorityTier || resolvePriorityTier(token);
  if (tier === "emergency") {
    return "Emergency queue: you will be seen before standard patients with the same arrival window.";
  }
  if (tier === "urgent") {
    return "Priority lane: ahead of general queue patients who arrived after you.";
  }
  if (extras.doctorName) {
    return `Booked with Dr. ${extras.doctorName}. Estimated wait uses recent service times for this clinic.`;
  }
  if (organization && orgMatchesType(organization, "bank") && token.serviceType) {
    return `Service ${token.serviceType}: estimated wait uses averages for this desk type.`;
  }
  return "Joined the general queue — position updates live as counters advance.";
}

export async function createOrganization({ name, type, avgServiceMinutes, bankServiceMinutes }) {
  const organization = {
    id: nanoid(),
    name,
    type,
    avgServiceMinutes,
    ...(bankServiceMinutes && typeof bankServiceMinutes === "object" ? { bankServiceMinutes } : {}),
    createdAt: new Date(),
  };
  runtimeStore.organizations.set(organization.id, organization);
  getOrCreateOrgQueue(organization.id);
  return organization;
}

export async function listOrganizations() {
  return Array.from(runtimeStore.organizations.values()).sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  );
}

function estimateWaitMinutes({ orgQueue, avgMinutes, tokenId, joinTier }) {
  let position;
  if (tokenId) {
    position = getMergedPosition(orgQueue, tokenId);
  } else if (joinTier) {
    position = getProjectedJoinPosition(orgQueue, joinTier);
  } else {
    position = 0;
  }
  if (position <= 0) return 0;
  return Math.max(position - 1, 0) * avgMinutes;
}

function getRuntimeAvgServiceStats(orgId, serviceType) {
  const completedTokens = Array.from(runtimeStore.tokens.values()).filter(
    (token) =>
      token.orgId === orgId &&
      token.status === "COMPLETED" &&
      typeof token.serviceDurationMinutes === "number" &&
      (!serviceType || token.serviceType === serviceType),
  );
  const totalCompletedTokens = completedTokens.length;
  const totalServiceTime = completedTokens.reduce(
    (sum, token) => sum + token.serviceDurationMinutes,
    0,
  );
  const organization = runtimeStore.organizations.get(orgId);
  let fallbackAvg = organization?.avgServiceMinutes || 5;
  if (organization && serviceType) {
    fallbackAvg = bankAvgMinutes(organization, serviceType);
  }

  if (!totalCompletedTokens || totalServiceTime <= 0) {
    return {
      avgServiceMinutes: fallbackAvg,
      totalServiceTime: 0,
      totalCompletedTokens: 0,
    };
  }

  return {
    avgServiceMinutes: totalServiceTime / totalCompletedTokens,
    totalServiceTime,
    totalCompletedTokens,
  };
}

async function getDynamicAvgServiceMinutes(orgId, serviceType) {
  try {
    const db = await getDb();
    const match = {
      org_id: orgId,
      service_duration_minutes: { $type: "number" },
      ...(serviceType ? { service_type: serviceType } : {}),
    };
    const [metrics] = await db
      .collection("queue_metrics")
      .aggregate([
        { $match: match },
        { $sort: { timestamp: -1 } },
        {
          $facet: {
            recent: [
              { $limit: MOVING_AVERAGE_WINDOW },
              {
                $group: {
                  _id: null,
                  recentAvgServiceMinutes: { $avg: "$service_duration_minutes" },
                  recentCount: { $sum: 1 },
                },
              },
            ],
            overall: [
              {
                $group: {
                  _id: null,
                  totalServiceTime: { $sum: "$service_duration_minutes" },
                  totalCompletedTokens: { $sum: 1 },
                },
              },
            ],
          },
        },
      ])
      .toArray();

    const recent = metrics?.recent?.[0];
    const overall = metrics?.overall?.[0];

    if (!recent?.recentCount || !overall?.totalCompletedTokens) {
      return getRuntimeAvgServiceStats(orgId, serviceType);
    }

    return {
      avgServiceMinutes: recent.recentAvgServiceMinutes,
      totalServiceTime: overall.totalServiceTime,
      totalCompletedTokens: overall.totalCompletedTokens,
    };
  } catch {
    return getRuntimeAvgServiceStats(orgId, serviceType);
  }
}

async function persistTokenServiceTracking(token) {
  try {
    const db = await getDb();
    await db.collection("tokens").updateOne(
      { $or: [{ tokenId: token.id }, { token_id: token.id }] },
      {
        $set: {
          tokenId: token.id,
          token_id: token.id,
          token_number: token.tokenNumber,
          org_id: token.orgId,
          user_id: token.userId ?? null,
          status: token.status,
          priority_tier: token.priorityTier || resolvePriorityTier(token),
          queue_type: token.queueType,
          doctor_id: token.doctorId ?? null,
          service_type: token.serviceType ?? null,
          counter_id: token.counterId ?? null,
          priority: token.priorityTier || token.priority || "normal",
          start_time: token.serviceStartedAt || token.startTime || null,
          end_time: token.serviceEndedAt || token.endTime || null,
          service_duration_minutes:
            typeof token.serviceDurationMinutes === "number" ? token.serviceDurationMinutes : null,
          updated_at: new Date(),
        },
        $setOnInsert: {
          created_at: token.createdAt || new Date(),
        },
      },
      { upsert: true },
    );
  } catch (error) {
    console.error("Failed to persist token service tracking", error);
  }
}

async function persistQueueMetric(token) {
  if (typeof token.serviceDurationMinutes !== "number") {
    return;
  }
  try {
    const db = await getDb();
    await db.collection("queue_metrics").updateOne(
      { org_id: token.orgId, token_id: token.id },
      {
        $set: {
          org_id: token.orgId,
          token_id: token.id,
          service_duration_minutes: token.serviceDurationMinutes,
          service_type: token.serviceType ?? null,
          doctor_id: token.doctorId ?? null,
          timestamp: token.completedAt || token.serviceEndedAt || new Date(),
        },
      },
      { upsert: true },
    );
  } catch (error) {
    console.error("Failed to persist queue metrics", error);
  }
}

async function recalculateWaitingEstimates(orgId) {
  const queue = getOrCreateOrgQueue(orgId);
  const waitingTokens = Array.from(runtimeStore.tokens.values()).filter(
    (token) => token.orgId === orgId && token.status === "WAITING",
  );

  for (const token of waitingTokens) {
    const { avgServiceMinutes } = await getDynamicAvgServiceMinutes(orgId, token.serviceType || undefined);
    const raw = estimateWaitMinutes({
      orgQueue: queue,
      avgMinutes: avgServiceMinutes,
      tokenId: token.id,
    });
    token.estimatedWait = Math.round(raw * 10) / 10;
    token.waitTime = token.estimatedWait;
  }
}

export async function enqueueToken({
  orgId,
  user,
  customerName,
  issue,
  queueType = "NORMAL",
  priority = "normal",
  priorityScore = 0,
  doctorId = null,
  serviceType: rawServiceType = null,
}) {
  assertOrgAccess(user, orgId);
  const organization = runtimeStore.organizations.get(orgId);
  if (!organization) {
    throw new Error("Organization not found");
  }

  const lockKey = `${orgId}:${user.userId}`;
  return joinLock(lockKey, async () => {
    await purgeStaleWaitingTokens(orgId);

    let existing = findExistingWaitingInMemory(user.userId, orgId);
    if (!existing) {
      existing = await findExistingWaitingMongo(user.userId, orgId);
    }
    if (existing) {
      const queue = getOrCreateOrgQueue(orgId);
      const { avgServiceMinutes } = await getDynamicAvgServiceMinutes(orgId, existing.serviceType);
      existing.estimatedWait = Math.round(
        estimateWaitMinutes({
          orgQueue: queue,
          avgMinutes: avgServiceMinutes,
          tokenId: existing.id,
        }) * 10,
      ) / 10;
      existing.waitTime = existing.estimatedWait;
      existing.notification =
        existing.notification ||
        "You already have an active waiting token — returning that ticket instead of creating a duplicate.";
      await persistTokenServiceTracking(existing);
      return existing;
    }

    const priorityTier = resolvePriorityTier({ priority, queueType, priorityScore });
    const persistedQueueType = tierToPersistedQueueType(priorityTier);

    let serviceType = null;
    if (orgMatchesType(organization, "bank")) {
      serviceType = normalizeBankServiceType(rawServiceType);
      if (!serviceType) {
        throw new Error(`Bank queue requires a valid serviceType (one of: deposit, withdrawal, account_opening)`);
      }
    } else if (rawServiceType) {
      serviceType = normalizeBankServiceType(rawServiceType);
    }

    let resolvedDoctorId = doctorId || null;
    let doctorNameExtra = null;

    if (orgMatchesType(organization, "healthcare")) {
      if (priorityTier !== "emergency") {
        if (!resolvedDoctorId) {
          throw new Error("Healthcare visits require a doctorId unless joining as emergency");
        }
        await doctorService.validateDoctorSelectable(orgId, resolvedDoctorId);
        const docs = await doctorService.listDoctors(orgId);
        doctorNameExtra = docs.find((d) => d.id === resolvedDoctorId)?.name || null;
      } else if (resolvedDoctorId) {
        await doctorService.validateDoctorSelectable(orgId, resolvedDoctorId);
        const docs = await doctorService.listDoctors(orgId);
        doctorNameExtra = docs.find((d) => d.id === resolvedDoctorId)?.name || null;
      }
    } else {
      resolvedDoctorId = null;
    }

    const queue = getOrCreateOrgQueue(orgId);
    const avgSvc = await getDynamicAvgServiceMinutes(orgId, serviceType || undefined);
    const estimatedWait = Math.round(
      estimateWaitMinutes({
        orgQueue: queue,
        avgMinutes: avgSvc.avgServiceMinutes,
        joinTier: priorityTier,
      }) * 10,
    ) / 10;

    const resolvedQueueType = persistedQueueType;
    const tokenNumber = buildTokenNumber(orgId, resolvedQueueType);
    const now = new Date();

    const token = {
      id: nanoid(),
      tokenNumber,
      orgId,
      userId: user.userId,
      customerName,
      issue,
      queueType: resolvedQueueType,
      priority,
      priorityTier,
      priorityScore: priorityTier === "urgent" ? Math.max(priorityScore, 1) : 0,
      doctorId: resolvedDoctorId,
      serviceType,
      status: "WAITING",
      estimatedWait,
      waitTime: estimatedWait,
      createdAt: now,
      startTime: null,
      endTime: null,
      servedAt: null,
      completedAt: null,
      serviceStartedAt: null,
      serviceEndedAt: null,
      serviceDurationMinutes: null,
      serviceDuration: null,
      counterId: null,
      notification: "",
    };

    token.notification = notificationForJoin(token, organization, { doctorName: doctorNameExtra });

    if (resolvedDoctorId && orgMatchesType(organization, "healthcare")) {
      try {
        await doctorService.incrementDoctorAppointment(orgId, resolvedDoctorId);
      } catch (err) {
        throw err;
      }
    }

    runtimeStore.tokens.set(token.id, token);

    const queueItem = {
      tokenId: token.id,
      createdAt: token.createdAt,
      sequence: ++runtimeStore.queueSequence,
      tier: priorityTier,
    };
    enqueueIntoTier(queue, priorityTier, queueItem);

    runtimeStore.history.push({
      id: nanoid(),
      orgId,
      tokenId: token.id,
      tokenNumber: token.tokenNumber,
      action: "TOKEN_JOINED",
      note: `Joined ${priorityTier} tier`,
      createdAt: new Date(),
    });

    await persistTokenServiceTracking(token);
    await recalculateWaitingEstimates(orgId);

    return token;
  });
}

export async function dequeueNext({ orgId, user, counterId = null }) {
  assertOrgAccess(user, orgId);
  if (user.role !== "ADMIN") {
    throw new Error("Only admin can serve next token");
  }

  await purgeStaleWaitingTokens(orgId);
  const queue = getOrCreateOrgQueue(orgId);

  let next = null;
  for (const { q } of iterateTierQueuesInServeOrder(queue)) {
    next = q.dequeue();
    if (next) break;
  }

  if (!next) {
    return null;
  }

  const token = runtimeStore.tokens.get(next.tokenId);
  if (!token) {
    throw new Error("Token not found");
  }
  token.status = "SERVING";
  token.servedAt = new Date();
  token.serviceStartedAt = token.servedAt;
  token.startTime = token.serviceStartedAt;
  token.estimatedWait = 0;
  token.waitTime = 0;
  if (counterId && typeof counterId === "string") {
    token.counterId = counterId.trim().slice(0, 64) || null;
  }

  runtimeStore.history.push({
    id: nanoid(),
    orgId,
    tokenId: token.id,
    tokenNumber: token.tokenNumber,
    action: "TOKEN_SERVED",
    note: counterId ? `Served at counter ${counterId}` : "Admin served next token",
    createdAt: new Date(),
  });

  await persistTokenServiceTracking(token);
  await recalculateWaitingEstimates(orgId);

  return token;
}

export async function completeToken({ orgId, tokenId, user }) {
  assertOrgAccess(user, orgId);
  if (user.role !== "ADMIN") {
    throw new Error("Only admin can complete token");
  }

  const token = runtimeStore.tokens.get(tokenId);
  if (!token || token.orgId !== orgId) {
    throw new Error("Token not found");
  }
  token.status = "COMPLETED";
  token.completedAt = new Date();
  token.serviceEndedAt = token.completedAt;
  token.endTime = token.serviceEndedAt;
  if (token.serviceStartedAt) {
    const ms = Math.max(token.serviceEndedAt.getTime() - token.serviceStartedAt.getTime(), 0);
    token.serviceDurationMinutes = ms / 60000;
    token.serviceDuration = ms;
  }
  runtimeStore.history.push({
    id: nanoid(),
    orgId,
    tokenId: token.id,
    tokenNumber: token.tokenNumber,
    action: "TOKEN_COMPLETED",
    createdAt: new Date(),
  });

  await persistTokenServiceTracking(token);
  await persistQueueMetric(token);
  await recalculateWaitingEstimates(orgId);

  return token;
}

export async function cancelToken({ orgId, tokenId, user }) {
  assertOrgAccess(user, orgId);
  const token = runtimeStore.tokens.get(tokenId);
  if (!token || token.orgId !== orgId) {
    throw new Error("Token not found");
  }
  assertTokenReadable(user, token);

  if (user.role === "USER" && token.status !== "WAITING") {
    throw new Error("Only waiting tokens can be cancelled by customers");
  }

  if (token.status !== "WAITING") {
    throw new Error("Only waiting tokens can be cancelled");
  }

  token.status = "CANCELLED";
  token.cancelledAt = new Date();
  token.notification = "Token cancelled successfully.";
  removeQueueItemByTokenId(getOrCreateOrgQueue(orgId), token.id);

  const organization = runtimeStore.organizations.get(orgId);
  if (token.doctorId && organization && orgMatchesType(organization, "healthcare")) {
    await doctorService.releaseDoctorSlot(orgId, token.doctorId);
  }

  runtimeStore.history.push({
    id: nanoid(),
    orgId,
    tokenId: token.id,
    tokenNumber: token.tokenNumber,
    action: "TOKEN_CANCELLED",
    note: user.role === "ADMIN" ? "Cancelled by admin" : "Cancelled by customer",
    createdAt: new Date(),
  });

  await persistTokenServiceTracking(token);
  await recalculateWaitingEstimates(orgId);

  return token;
}

export async function adminPurgeStaleTokens({ orgId, user }) {
  assertOrgAccess(user, orgId);
  if (user.role !== "ADMIN") {
    throw new Error("Only admin can purge stale tokens");
  }
  await purgeStaleWaitingTokens(orgId);
  return { ok: true };
}

export async function getTokenDetails({ orgId, tokenId, user }) {
  const token = runtimeStore.tokens.get(tokenId);
  if (!token || token.orgId !== orgId) {
    throw new Error("Token not found");
  }
  assertTokenReadable(user, token);

  if (token.status === "WAITING") {
    const queue = getOrCreateOrgQueue(orgId);
    token.queuePosition = getMergedPosition(queue, token.id);
  } else {
    token.queuePosition = 0;
  }

  return token;
}

export async function getTokenPosition({ orgId, tokenId, user }) {
  assertOrgAccess(user, orgId);
  const queue = getOrCreateOrgQueue(orgId);
  const token = runtimeStore.tokens.get(tokenId);
  if (!token || token.orgId !== orgId) {
    throw new Error("Token not found");
  }
  assertTokenReadable(user, token);

  if (token.status !== "WAITING") {
    return { position: 0, message: `Token is ${token.status.toLowerCase()}` };
  }

  return {
    position: getMergedPosition(queue, token.id),
    queueLength: buildMergedQueueSequence(queue).length,
    message: "Live position across emergency → urgent → normal tiers.",
  };
}

export async function getTokenWaitTime({ orgId, tokenId, user }) {
  assertOrgAccess(user, orgId);
  const token = runtimeStore.tokens.get(tokenId);
  if (!token || token.orgId !== orgId) {
    throw new Error("Token not found");
  }
  assertTokenReadable(user, token);

  if (token.status !== "WAITING") {
    return { estimatedWaitMinutes: 0, wait_time: 0, status: token.status };
  }

  const queue = getOrCreateOrgQueue(orgId);
  const position = getMergedPosition(queue, token.id);
  const { avgServiceMinutes, totalServiceTime, totalCompletedTokens } = await getDynamicAvgServiceMinutes(
    orgId,
    token.serviceType || undefined,
  );
  const rawMinutes = Math.max(position - 1, 0) * avgServiceMinutes;
  const rounded = Math.round(rawMinutes * 10) / 10;
  return {
    estimatedWaitMinutes: rounded,
    wait_time: rounded,
    avgServiceMinutes,
    totalServiceTime,
    totalCompletedTokens,
    queueLength: buildMergedQueueSequence(queue).length,
    position,
    notification:
      position <= 1
        ? "You are next in line for your tier — please stay nearby."
        : "Estimated wait uses your live position and recent average service times.",
  };
}

export async function getQueueStatus({ orgId, user }) {
  assertOrgAccess(user, orgId);
  const queue = getOrCreateOrgQueue(orgId);
  const org = runtimeStore.organizations.get(orgId);
  const avgSvc = await getDynamicAvgServiceMinutes(orgId);
  const waitingTokens = Array.from(runtimeStore.tokens.values()).filter(
    (token) => token.orgId === orgId && token.status === "WAITING",
  );

  const etaJoinNormalMinutes = Math.round(
    estimateWaitMinutes({
      orgQueue: queue,
      avgMinutes: avgSvc.avgServiceMinutes,
      joinTier: "normal",
    }),
  );
  const etaJoinPriorityMinutes = Math.round(
    estimateWaitMinutes({
      orgQueue: queue,
      avgMinutes: avgSvc.avgServiceMinutes,
      joinTier: "urgent",
    }),
  );
  const etaJoinEmergencyMinutes = Math.round(
    estimateWaitMinutes({
      orgQueue: queue,
      avgMinutes: avgSvc.avgServiceMinutes,
      joinTier: "emergency",
    }),
  );

  const mergedLen = buildMergedQueueSequence(queue).length;
  const totalEstimatedWaitMinutes = mergedLen * avgSvc.avgServiceMinutes;

  return {
    normalCount: queue.normalQueue.size(),
    priorityCount: queue.urgentQueue.size(),
    emergencyCount: queue.emergencyQueue.size(),
    queueLength: mergedLen,
    avgServiceMinutes: avgSvc.avgServiceMinutes,
    totalServiceTime: avgSvc.totalServiceTime,
    totalCompletedTokens: avgSvc.totalCompletedTokens,
    totalEstimatedWaitMinutes,
    etaJoinNormalMinutes,
    etaJoinPriorityMinutes,
    etaJoinEmergencyMinutes,
    notification:
      mergedLen === 0
        ? "Queue is clear — new visitors will be served immediately."
        : `Live queue length ${mergedLen}; ETAs assume recent average service of ${Math.round(avgSvc.avgServiceMinutes * 10) / 10} min.`,
    ...(org?.type ? { orgType: org.type } : {}),
  };
}

function buildAnalyticsFromRuntime(orgId) {
  const queue = getOrCreateOrgQueue(orgId);
  const mergedLen = buildMergedQueueSequence(queue).length;
  const orgTokens = Array.from(runtimeStore.tokens.values()).filter((t) => t.orgId === orgId);
  const completed = orgTokens.filter((t) => t.status === "COMPLETED");
  const totalTokensServed = completed.length;
  const withDuration = completed.filter((t) => typeof t.serviceDurationMinutes === "number");
  const averageServiceTimeMinutes =
    withDuration.length > 0
      ? Number(
          (withDuration.reduce((s, t) => s + (t.serviceDurationMinutes || 0), 0) / withDuration.length).toFixed(2),
        )
      : 0;
  const waitingSamples = orgTokens.filter(
    (t) =>
      (t.status === "SERVING" || t.status === "COMPLETED") && t.createdAt && t.serviceStartedAt,
  );
  let averageWaitingTimeMinutes = 0;
  if (waitingSamples.length > 0) {
    const sum = waitingSamples.reduce((s, t) => {
      const w = Math.max(t.serviceStartedAt.getTime() - t.createdAt.getTime(), 0) / 60000;
      return s + w;
    }, 0);
    averageWaitingTimeMinutes = Number((sum / waitingSamples.length).toFixed(2));
  }

  const doctorWiseMap = {};
  for (const t of completed) {
    if (!t.doctorId) continue;
    if (!doctorWiseMap[t.doctorId]) doctorWiseMap[t.doctorId] = { served: 0, avgServiceSum: 0, n: 0 };
    doctorWiseMap[t.doctorId].served += 1;
    if (typeof t.serviceDurationMinutes === "number") {
      doctorWiseMap[t.doctorId].avgServiceSum += t.serviceDurationMinutes;
      doctorWiseMap[t.doctorId].n += 1;
    }
  }
  const doctorWise = Object.entries(doctorWiseMap).map(([doctorId, v]) => ({
    doctorId,
    tokensServed: v.served,
    avgServiceMinutes: v.n ? Number((v.avgServiceSum / v.n).toFixed(2)) : 0,
  }));

  const serviceWiseMap = {};
  for (const t of completed) {
    const key = t.serviceType || "_general";
    if (!serviceWiseMap[key]) serviceWiseMap[key] = { served: 0, avgServiceSum: 0, n: 0 };
    serviceWiseMap[key].served += 1;
    if (typeof t.serviceDurationMinutes === "number") {
      serviceWiseMap[key].avgServiceSum += t.serviceDurationMinutes;
      serviceWiseMap[key].n += 1;
    }
  }
  const serviceWise = Object.entries(serviceWiseMap).map(([serviceType, v]) => ({
    serviceType,
    tokensServed: v.served,
    avgServiceMinutes: v.n ? Number((v.avgServiceSum / v.n).toFixed(2)) : 0,
  }));

  return {
    totalTokensServed,
    averageServiceTimeMinutes,
    averageWaitingTimeMinutes,
    currentQueueLength: mergedLen,
    doctorWise,
    serviceWise,
  };
}

export async function getQueueAnalytics({ orgId, user }) {
  assertOrgAccess(user, orgId);
  if (user.role !== "ADMIN") {
    throw new Error("Only admin can view analytics");
  }

  const queue = getOrCreateOrgQueue(orgId);
  const mergedLen = buildMergedQueueSequence(queue).length;

  try {
    const db = await getDb();
    const matchOrg = { org_id: orgId };

    const [servedAgg = { totalTokensServed: 0 }] = await db
      .collection("tokens")
      .aggregate([{ $match: { ...matchOrg, status: "COMPLETED" } }, { $count: "totalTokensServed" }])
      .toArray();

    const [serviceAgg = { averageServiceTimeMinutes: 0 }] = await db
      .collection("tokens")
      .aggregate([
        {
          $match: {
            ...matchOrg,
            status: "COMPLETED",
            service_duration_minutes: { $type: "number" },
          },
        },
        {
          $group: {
            _id: null,
            averageServiceTimeMinutes: { $avg: "$service_duration_minutes" },
          },
        },
      ])
      .toArray();

    const [waitingAgg = { averageWaitingTimeMinutes: 0 }] = await db
      .collection("tokens")
      .aggregate([
        {
          $match: {
            ...matchOrg,
            status: { $in: ["SERVING", "COMPLETED"] },
            created_at: { $type: "date" },
            start_time: { $type: "date" },
          },
        },
        {
          $project: {
            waitingMinutes: {
              $divide: [{ $subtract: ["$start_time", "$created_at"] }, 60000],
            },
          },
        },
        {
          $group: {
            _id: null,
            averageWaitingTimeMinutes: { $avg: "$waitingMinutes" },
          },
        },
      ])
      .toArray();

    const doctorWise = await db
      .collection("tokens")
      .aggregate([
        {
          $match: {
            ...matchOrg,
            status: "COMPLETED",
            doctor_id: { $exists: true, $ne: null },
          },
        },
        {
          $group: {
            _id: "$doctor_id",
            tokensServed: { $sum: 1 },
            avgServiceMinutes: { $avg: "$service_duration_minutes" },
          },
        },
      ])
      .toArray();

    const serviceWise = await db
      .collection("tokens")
      .aggregate([
        {
          $match: {
            ...matchOrg,
            status: "COMPLETED",
          },
        },
        {
          $group: {
            _id: { $ifNull: ["$service_type", "_general"] },
            tokensServed: { $sum: 1 },
            avgServiceMinutes: { $avg: "$service_duration_minutes" },
          },
        },
      ])
      .toArray();

    return {
      totalTokensServed: servedAgg.totalTokensServed || 0,
      averageServiceTimeMinutes: Number((serviceAgg.averageServiceTimeMinutes || 0).toFixed(2)),
      averageWaitingTimeMinutes: Number((waitingAgg.averageWaitingTimeMinutes || 0).toFixed(2)),
      currentQueueLength: mergedLen,
      doctorWise: doctorWise.map((d) => ({
        doctorId: d._id,
        tokensServed: d.tokensServed,
        avgServiceMinutes: Number((d.avgServiceMinutes || 0).toFixed(2)),
      })),
      serviceWise: serviceWise.map((s) => ({
        serviceType: s._id,
        tokensServed: s.tokensServed,
        avgServiceMinutes: Number((s.avgServiceMinutes || 0).toFixed(2)),
      })),
      notification: "Analytics blend MongoDB history with the live counter snapshot.",
    };
  } catch (err) {
    console.error("getQueueAnalytics: Mongo unavailable, using in-memory stats.", err?.message || err);
    await invalidateMongoConnection();
    const base = buildAnalyticsFromRuntime(orgId);
    return { ...base, notification: "Serving analytics from live memory — MongoDB unreachable." };
  }
}

export async function getHistory({ orgId, user }) {
  assertOrgAccess(user, orgId);
  if (user.role !== "ADMIN") {
    throw new Error("Only admin can view history");
  }

  return runtimeStore.history
    .filter((item) => item.orgId === orgId)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 200);
}

export async function listOrgTokens({ orgId, user }) {
  assertOrgAccess(user, orgId);
  const queue = getOrCreateOrgQueue(orgId);
  let tokens = Array.from(runtimeStore.tokens.values()).filter((token) => token.orgId === orgId);

  if (user.role === "USER") {
    tokens = tokens.filter((t) => t.userId === user.userId);
  }

  return tokens.sort((a, b) => {
    const aWaiting = a.status === "WAITING";
    const bWaiting = b.status === "WAITING";

    if (aWaiting && bWaiting) {
      const ra = TIER_RANK[a.priorityTier || resolvePriorityTier(a)] || 1;
      const rb = TIER_RANK[b.priorityTier || resolvePriorityTier(b)] || 1;
      if (rb !== ra) return rb - ra;
      return a.createdAt.getTime() - b.createdAt.getTime();
    }
    if (aWaiting) return -1;
    if (bWaiting) return 1;
    return b.createdAt.getTime() - a.createdAt.getTime();
  });
}
