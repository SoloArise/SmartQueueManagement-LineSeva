import { getOrCreateOrgQueue } from "../data/store.js";
import { runtimeStore } from "../data/store.js";
import { buildTokenNumber } from "../utils/token-number.js";
import { nanoid } from "nanoid";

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
  priorityScore = 0,
}) {
  assertOrgAccess(user, orgId);
  const organization = runtimeStore.organizations.get(orgId);
  if (!organization) {
    throw new Error("Organization not found");
  }

  const queue = getOrCreateOrgQueue(orgId);
  const tokenNumber = buildTokenNumber(orgId, queueType);
  const estimatedWait = estimateWaitMinutes({
    queue,
    queueType,
    priorityScore,
    avgServiceMinutes: organization.avgServiceMinutes,
  });

  const token = {
    id: nanoid(),
    tokenNumber,
    orgId,
    userId: user.userId,
    customerName,
    issue,
    queueType,
    priorityScore,
    status: "WAITING",
    estimatedWait,
    createdAt: new Date(),
    servedAt: null,
    completedAt: null,
  };
  runtimeStore.tokens.set(token.id, token);

  const queueItem = { tokenId: token.id, priorityScore, createdAt: token.createdAt };
  if (queueType === "PRIORITY") {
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
    note: `Joined ${queueType.toLowerCase()} queue`,
    createdAt: new Date(),
  });

  return token;
}

function estimateWaitMinutes({ queue, queueType, priorityScore, avgServiceMinutes }) {
  if (queueType === "PRIORITY") {
    const higherPriorityAhead = queue
      .priorityQueue.values()
      .filter((item) => item.priorityScore > priorityScore).length;
    return higherPriorityAhead * avgServiceMinutes;
  }

  const normalAhead = queue.normalQueue.size();
  const priorityAhead = queue.priorityQueue.size();
  return (normalAhead + priorityAhead) * avgServiceMinutes;
}

export async function dequeueNext({ orgId, user }) {
  assertOrgAccess(user, orgId);
  if (user.role !== "ADMIN") {
    throw new Error("Only admin can serve next token");
  }

  const queue = getOrCreateOrgQueue(orgId);
  const next = queue.priorityQueue.pop() || queue.normalQueue.dequeue();

  if (!next) {
    return null;
  }

  const token = runtimeStore.tokens.get(next.tokenId);
  if (!token) {
    throw new Error("Token not found");
  }
  token.status = "SERVING";
  token.servedAt = new Date();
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
  runtimeStore.history.push({
    id: nanoid(),
    orgId,
    tokenId: token.id,
    tokenNumber: token.tokenNumber,
    action: "TOKEN_COMPLETED",
    createdAt: new Date(),
  });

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

  if (token.queueType === "NORMAL") {
    const normalItems = queue.normalQueue.values();
    const index = normalItems.findIndex((item) => item.tokenId === tokenId);
    const position = index >= 0 ? queue.priorityQueue.size() + index + 1 : -1;
    return { position };
  }

  const priorityItems = queue.priorityQueue.values();
  const higherOrEqual = priorityItems.filter((item) => item.priorityScore >= token.priorityScore);
  const contains = higherOrEqual.some((item) => item.tokenId === tokenId);
  return { position: contains ? higherOrEqual.length : -1 };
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
  const org = runtimeStore.organizations.get(orgId);
  const avgServiceMinutes = org?.avgServiceMinutes || 5;
  return {
    estimatedWaitMinutes: Math.max(position - 1, 0) * avgServiceMinutes,
    avgServiceMinutes,
  };
}

export async function getQueueStatus({ orgId, user }) {
  assertOrgAccess(user, orgId);
  const queue = getOrCreateOrgQueue(orgId);
  const organization = runtimeStore.organizations.get(orgId);
  const waitingTokens = Array.from(runtimeStore.tokens.values()).filter(
    (token) => token.orgId === orgId && token.status === "WAITING"
  );
  const totalEstimatedWaitMinutes =
    waitingTokens.length * (organization?.avgServiceMinutes || 5);
  return {
    normalCount: queue.normalQueue.size(),
    priorityCount: queue.priorityQueue.size(),
    avgServiceMinutes: organization?.avgServiceMinutes || 5,
    totalEstimatedWaitMinutes,
  };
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
  return Array.from(runtimeStore.tokens.values())
    .filter((token) => token.orgId === orgId)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}
