/** @typedef {'emergency' | 'urgent' | 'normal'} PriorityTier */

/** Numeric rank for sorting (higher = served first). */
export const TIER_RANK = {
  emergency: 3,
  urgent: 2,
  normal: 1,
};

const QUEUE_KEYS = ["emergencyQueue", "urgentQueue", "normalQueue"];

/**
 * Maps API inputs + legacy queueType into a single scheduling tier.
 * FIFO within tier is enforced by queue insertion order.
 */
export function resolvePriorityTier({ priority = "normal", queueType = "NORMAL", priorityScore = 0 }) {
  if (priority === "emergency" || queueType === "EMERGENCY") {
    return /** @type {PriorityTier} */ ("emergency");
  }
  if (priority === "urgent" || queueType === "PRIORITY") {
    return "urgent";
  }
  if (typeof priorityScore === "number" && priorityScore > 0) {
    return "urgent";
  }
  return "normal";
}

export function tierToPersistedQueueType(tier) {
  if (tier === "emergency") return "EMERGENCY";
  if (tier === "urgent") return "PRIORITY";
  return "NORMAL";
}

export function iterateTierQueuesInServeOrder(orgQueue) {
  return QUEUE_KEYS.map((k) => ({ key: k, q: orgQueue[k] }));
}
