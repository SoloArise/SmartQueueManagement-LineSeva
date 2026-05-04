import { getOrCreateOrgQueue } from "../data/store.js";
import { runtimeStore } from "../data/store.js";
import { buildTokenNumber } from "../utils/token-number.js";
import { getDb, invalidateMongoConnection } from "../utils/mongo.js";
import { nanoid } from "nanoid";

const MAX_URGENT_STREAK = 2;
const MOVING_AVERAGE_WINDOW = 10;

function assertOrgAccess(user, orgId) {
  if (!user) {
    throw new Error("Unauthorized");
  }
  if (user.role === "ADMIN" && user.orgId === orgId) {
    return;
  }
  if (user.role === "USER" && user.orgId === orgId) {
    return;
  }
  if (user.role === "USER") {
    return;
  }
  throw new Error("Forbidden for this organization");
}

export async function createOrganization({ name, type, avgServiceMinutes }) {
  const organization = {
    id: nanoid(),
    name,
    type,
    avgServiceMinutes,
    createdAt: new Date(),
  };
  runtimeStore.organizations.set(organization.id, organization);
  getOrCreateOrgQueue(organization.id);
  return organization;
}

export async function listOrganizations() {
  return Array.from(runtimeStore.organizations.values()).sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
  );
}

export async function enqueueToken({
  orgId,
  user,
  customerName,
  issue,
  queueType,
  priority = "normal",
  priorityScore = 0,
}) {
  assertOrgAccess(user, orgId);
  const organization = runtimeStore.organizations.get(orgId);
  if (!organization) {
    throw new Error("Organization not found");
  }

  const queue = getOrCreateOrgQueue(orgId);
  const normalizedPriority = normalizePriority({ priority, queueType, priorityScore });
  const resolvedQueueType = normalizedPriority === "urgent" ? "PRIORITY" : "NORMAL";
  const resolvedPriorityScore = normalizedPriority === "urgent" ? Math.max(priorityScore, 1) : 0;
  const tokenNumber = buildTokenNumber(orgId, resolvedQueueType);
  const { avgServiceMinutes } = await getDynamicAvgServiceMinutes(orgId);
  const estimatedWait = estimateWaitMinutes({
    queue,
    priority: normalizedPriority,
    avgServiceMinutes,
    simulatePriorityScore: resolvedPriorityScore,
  });

  const token = {
    id: nanoid(),
    tokenNumber,
    orgId,
    userId: user.userId,
    customerName,
    issue,
    queueType: resolvedQueueType,
    priority: normalizedPriority,
    priorityScore: resolvedPriorityScore,
    status: "WAITING",
    estimatedWait,
    createdAt: new Date(),
    servedAt: null,
    completedAt: null,
    serviceStartedAt: null,
    serviceEndedAt: null,
    serviceDurationMinutes: null,
  };
  runtimeStore.tokens.set(token.id, token);

  const queueItem = {
    tokenId: token.id,
    priorityScore: resolvedPriorityScore,
    createdAt: token.createdAt,
    sequence: ++runtimeStore.queueSequence,
  };
  if (resolvedQueueType === "PRIORITY") {
    queue.priorityQueue.push(queueItem);
  } else {
    queue.normalQueue.enqueue(queueItem);
  }

  runtimeStore.history.push({
    id: nanoid(),
    orgId,
    tokenId: token.id,
    tokenNumber: token.tokenNumber,
    action: "TOKEN_JOINED",
    note: `Joined ${resolvedQueueType.toLowerCase()} queue`,
    createdAt: new Date(),
  });

  await persistTokenServiceTracking(token);
  await recalculateWaitingEstimates(orgId);

  return token;
}

function normalizePriority({ priority, queueType, priorityScore }) {
  if (priority === "urgent") {
    return "urgent";
  }
  if (queueType === "PRIORITY") {
    return "urgent";
  }
  if (typeof priorityScore === "number" && priorityScore > 0) {
    return "urgent";
  }
  return "normal";
}

function getRuntimeAvgServiceStats(orgId) {
  const completedTokens = Array.from(runtimeStore.tokens.values()).filter(
    (token) =>
      token.orgId === orgId &&
      token.status === "COMPLETED" &&
      typeof token.serviceDurationMinutes === "number"
  );
  const totalCompletedTokens = completedTokens.length;
  const totalServiceTime = completedTokens.reduce(
    (sum, token) => sum + token.serviceDurationMinutes,
    0
  );
  const fallbackAvg = runtimeStore.organizations.get(orgId)?.avgServiceMinutes || 5;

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

function estimateWaitMinutes({ queue, priority, avgServiceMinutes, simulatePriorityScore }) {
  const simulatedPosition = getProjectedPosition(queue, { priority, simulatePriorityScore });
  if (simulatedPosition <= 0) {
    return 0;
  }
  return Math.max(simulatedPosition - 1, 0) * avgServiceMinutes;
}

async function getDynamicAvgServiceMinutes(orgId) {
  try {
    const db = await getDb();
    const [metrics] = await db
      .collection("queue_metrics")
      .aggregate([
        {
          $match: {
            org_id: orgId,
            service_duration_minutes: { $type: "number" },
          },
        },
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
      return getRuntimeAvgServiceStats(orgId);
    }

    return {
      // Smarter ETA baseline: moving average over latest N service durations.
      avgServiceMinutes: recent.recentAvgServiceMinutes,
      totalServiceTime: overall.totalServiceTime,
      totalCompletedTokens: overall.totalCompletedTokens,
    };
  } catch {
    // Fallback to in-memory stats if Mongo is unavailable.
    return getRuntimeAvgServiceStats(orgId);
  }
}

function getTokenPriority(token) {
  if (token.priority === "urgent" || token.queueType === "PRIORITY") {
    return "urgent";
  }
  return "normal";
}

function getQueuePosition(queue, token) {
  return getProjectedPosition(queue, { tokenId: token.id, priority: getTokenPriority(token) });
}

function chooseNextQueueType(urgentCount, normalCount, urgentServedStreak) {
  if (urgentCount > 0 && normalCount > 0) {
    if (urgentServedStreak >= MAX_URGENT_STREAK) {
      return "normal";
    }
    return "urgent";
  }
  if (urgentCount > 0) {
    return "urgent";
  }
  if (normalCount > 0) {
    return "normal";
  }
  return null;
}

function sortUrgentProjection(items) {
  return items.sort((a, b) => {
    if (b.priorityScore !== a.priorityScore) {
      return b.priorityScore - a.priorityScore;
    }
    return a.sequence - b.sequence;
  });
}

/** @param {object} opts @param {string} [opts.tokenId] @param {string} [opts.priority] @param {number} [opts.simulatePriorityScore] */
function getProjectedPosition(queue, { tokenId, priority, simulatePriorityScore } = {}) {
  const projectedUrgentItems = queue.priorityQueue.orderedValues();
  const projectedNormalItems = queue.normalQueue.values();
  let urgentIndex = 0;
  let normalIndex = 0;
  let urgentServedStreak = queue.urgentServedStreak || 0;
  let position = 1;

  if (tokenId) {
    const inUrgent = projectedUrgentItems.some((item) => item.tokenId === tokenId);
    const inNormal = projectedNormalItems.some((item) => item.tokenId === tokenId);
    if (!inUrgent && !inNormal) {
      return -1;
    }
  } else {
    if (priority === "urgent") {
      projectedUrgentItems.push({
        tokenId: "__projected__",
        priorityScore: typeof simulatePriorityScore === "number" ? simulatePriorityScore : 1,
        sequence: runtimeStore.queueSequence + 1,
      });
      sortUrgentProjection(projectedUrgentItems);
    } else {
      projectedNormalItems.push({
        tokenId: "__projected__",
        sequence: runtimeStore.queueSequence + 1,
      });
    }
    tokenId = "__projected__";
  }

  while (urgentIndex < projectedUrgentItems.length || normalIndex < projectedNormalItems.length) {
    const queueType = chooseNextQueueType(
      projectedUrgentItems.length - urgentIndex,
      projectedNormalItems.length - normalIndex,
      urgentServedStreak
    );
    if (!queueType) {
      return -1;
    }

    const current =
      queueType === "urgent" ? projectedUrgentItems[urgentIndex++] : projectedNormalItems[normalIndex++];
    if (current.tokenId === tokenId) {
      return position;
    }

    if (queueType === "urgent") {
      urgentServedStreak += 1;
    } else {
      urgentServedStreak = 0;
    }

    position += 1;
  }

  return -1;
}

async function recalculateWaitingEstimates(orgId) {
  const queue = getOrCreateOrgQueue(orgId);
  const { avgServiceMinutes } = await getDynamicAvgServiceMinutes(orgId);
  const waitingTokens = Array.from(runtimeStore.tokens.values()).filter(
    (token) => token.orgId === orgId && token.status === "WAITING"
  );

  for (const token of waitingTokens) {
    const position = getQueuePosition(queue, token);
    const raw = Math.max(position - 1, 0) * avgServiceMinutes;
    token.estimatedWait = Math.round(raw * 10) / 10;
  }
}

async function persistTokenServiceTracking(token) {
  try {
    const db = await getDb();
    await db.collection("tokens").updateOne(
      { tokenId: token.id },
      {
        $set: {
          tokenId: token.id,
          token_number: token.tokenNumber,
          org_id: token.orgId,
          status: token.status,
          priority: token.priority || "normal",
          start_time: token.serviceStartedAt || null,
          end_time: token.serviceEndedAt || null,
          service_duration_minutes:
            typeof token.serviceDurationMinutes === "number" ? token.serviceDurationMinutes : null,
          updated_at: new Date(),
        },
        $setOnInsert: {
          created_at: token.createdAt || new Date(),
        },
      },
      { upsert: true }
    );
  } catch (error) {
    // Keep queue flow working even if Mongo persistence is temporarily unavailable.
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
          timestamp: token.completedAt || token.serviceEndedAt || new Date(),
        },
      },
      { upsert: true }
    );
  } catch (error) {
    console.error("Failed to persist queue metrics", error);
  }
}

export async function dequeueNext({ orgId, user }) {
  assertOrgAccess(user, orgId);
  if (user.role !== "ADMIN") {
    throw new Error("Only admin can serve next token");
  }

  const queue = getOrCreateOrgQueue(orgId);
  const queueType = chooseNextQueueType(
    queue.priorityQueue.size(),
    queue.normalQueue.size(),
    queue.urgentServedStreak || 0
  );
  const next = queueType === "urgent" ? queue.priorityQueue.pop() : queue.normalQueue.dequeue();

  if (!next) {
    return null;
  }

  if (queueType === "urgent") {
    queue.urgentServedStreak = (queue.urgentServedStreak || 0) + 1;
  } else {
    queue.urgentServedStreak = 0;
  }

  const token = runtimeStore.tokens.get(next.tokenId);
  if (!token) {
    throw new Error("Token not found");
  }
  token.status = "SERVING";
  token.servedAt = new Date();
  token.serviceStartedAt = token.servedAt;
  token.estimatedWait = 0;

  runtimeStore.history.push({
    id: nanoid(),
    orgId,
    tokenId: token.id,
    tokenNumber: token.tokenNumber,
    action: "TOKEN_SERVED",
    note: "Admin served next token",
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
  if (token.serviceStartedAt) {
    token.serviceDurationMinutes =
      Math.max(token.serviceEndedAt.getTime() - token.serviceStartedAt.getTime(), 0) / 60000;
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

export async function getTokenDetails({ orgId, tokenId, user }) {
  assertOrgAccess(user, orgId);
  const token = runtimeStore.tokens.get(tokenId);
  if (!token || token.orgId !== orgId) {
    throw new Error("Token not found");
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

  if (token.status !== "WAITING") {
    return { position: 0, message: `Token is ${token.status.toLowerCase()}` };
  }

  return { position: getQueuePosition(queue, token) };
}

export async function getTokenWaitTime({ orgId, tokenId, user }) {
  assertOrgAccess(user, orgId);
  const token = runtimeStore.tokens.get(tokenId);
  if (!token || token.orgId !== orgId) {
    throw new Error("Token not found");
  }
  if (token.status !== "WAITING") {
    return { estimatedWaitMinutes: 0, status: token.status };
  }
  const { position } = await getTokenPosition({ orgId, tokenId, user });
  const { avgServiceMinutes, totalServiceTime, totalCompletedTokens } = await getDynamicAvgServiceMinutes(orgId);
  const rawMinutes = Math.max(position - 1, 0) * avgServiceMinutes;
  return {
    estimatedWaitMinutes: Math.round(rawMinutes * 10) / 10,
    avgServiceMinutes,
    totalServiceTime,
    totalCompletedTokens,
  };
}

/** Representative priority score for “if you join priority lane now” ETA on the public status board. */
const PUBLIC_PRIORITY_JOIN_SCORE = 55;

export async function getQueueStatus({ orgId, user }) {
  assertOrgAccess(user, orgId);
  const queue = getOrCreateOrgQueue(orgId);
  const { avgServiceMinutes, totalServiceTime, totalCompletedTokens } = await getDynamicAvgServiceMinutes(orgId);
  const waitingTokens = Array.from(runtimeStore.tokens.values()).filter(
    (token) => token.orgId === orgId && token.status === "WAITING"
  );
  const etaJoinNormalMinutes = Math.round(
    estimateWaitMinutes({ queue, priority: "normal", avgServiceMinutes })
  );
  const etaJoinPriorityMinutes = Math.round(
    estimateWaitMinutes({
      queue,
      priority: "urgent",
      avgServiceMinutes,
      simulatePriorityScore: PUBLIC_PRIORITY_JOIN_SCORE,
    })
  );
  const totalEstimatedWaitMinutes = waitingTokens.length * avgServiceMinutes;
  return {
    normalCount: queue.normalQueue.size(),
    priorityCount: queue.priorityQueue.size(),
    avgServiceMinutes,
    totalServiceTime,
    totalCompletedTokens,
    totalEstimatedWaitMinutes,
    etaJoinNormalMinutes,
    etaJoinPriorityMinutes,
  };
}

function buildAnalyticsFromRuntime(orgId) {
  const queue = getOrCreateOrgQueue(orgId);
  const currentQueueLength = queue.normalQueue.size() + queue.priorityQueue.size();
  const orgTokens = Array.from(runtimeStore.tokens.values()).filter((t) => t.orgId === orgId);
  const completed = orgTokens.filter((t) => t.status === "COMPLETED");
  const totalTokensServed = completed.length;
  const withDuration = completed.filter((t) => typeof t.serviceDurationMinutes === "number");
  const averageServiceTimeMinutes =
    withDuration.length > 0
      ? Number(
          (
            withDuration.reduce((s, t) => s + (t.serviceDurationMinutes || 0), 0) / withDuration.length
          ).toFixed(2),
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
  return {
    totalTokensServed,
    averageServiceTimeMinutes,
    averageWaitingTimeMinutes,
    currentQueueLength,
  };
}

export async function getQueueAnalytics({ orgId, user }) {
  assertOrgAccess(user, orgId);
  if (user.role !== "ADMIN") {
    throw new Error("Only admin can view analytics");
  }

  const queue = getOrCreateOrgQueue(orgId);
  const currentQueueLength = queue.normalQueue.size() + queue.priorityQueue.size();

  try {
    const db = await getDb();
    const matchOrg = { org_id: orgId };

    const [servedAgg = { totalTokensServed: 0 }] = await db
      .collection("tokens")
      .aggregate([
        { $match: { ...matchOrg, status: "COMPLETED" } },
        { $count: "totalTokensServed" },
      ])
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

    return {
      totalTokensServed: servedAgg.totalTokensServed || 0,
      averageServiceTimeMinutes: Number((serviceAgg.averageServiceTimeMinutes || 0).toFixed(2)),
      averageWaitingTimeMinutes: Number((waitingAgg.averageWaitingTimeMinutes || 0).toFixed(2)),
      currentQueueLength,
    };
  } catch (err) {
    console.error("getQueueAnalytics: Mongo unavailable, using in-memory stats.", err?.message || err);
    await invalidateMongoConnection();
    return buildAnalyticsFromRuntime(orgId);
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
  return Array.from(runtimeStore.tokens.values())
    .filter((token) => token.orgId === orgId)
    .sort((a, b) => {
      const aWaiting = a.status === "WAITING";
      const bWaiting = b.status === "WAITING";

      if (aWaiting && bWaiting) {
        return getQueuePosition(queue, a) - getQueuePosition(queue, b);
      }
      if (aWaiting) return -1;
      if (bWaiting) return 1;
      return b.createdAt.getTime() - a.createdAt.getTime();
    });
}
