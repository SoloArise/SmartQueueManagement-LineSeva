export class NormalQueue {
  constructor() {
    this.items = [];
    this.head = 0;
  }

  size() {
    return this.items.length - this.head;
  }

  enqueue(value) {
    this.items.push(value);
  }

  dequeue() {
    if (this.size() === 0) {
      return null;
    }
    const value = this.items[this.head];
    this.head += 1;

    if (this.head > 100 && this.head * 2 > this.items.length) {
      this.items = this.items.slice(this.head);
      this.head = 0;
    }

    return value;
  }

  values() {
    return this.items.slice(this.head);
  }

  /** Remove first occurrence from active slice (cancelled tokens leaving the lane). */
  removeByTokenId(tokenId) {
    for (let i = this.head; i < this.items.length; i++) {
      if (this.items[i]?.tokenId === tokenId) {
        this.items.splice(i, 1);
        return true;
      }
    }
    return false;
  }
}

export const runtimeStore = {
  orgQueues: new Map(),
  users: new Map(),
  organizations: new Map(),
  tokens: new Map(),
  history: [],
  queueSequence: 0,
};

export function getOrCreateOrgQueue(orgId) {
  if (!runtimeStore.orgQueues.has(orgId)) {
    runtimeStore.orgQueues.set(orgId, {
      emergencyQueue: new NormalQueue(),
      urgentQueue: new NormalQueue(),
      normalQueue: new NormalQueue(),
    });
  }

  return runtimeStore.orgQueues.get(orgId);
}

export function removeQueueItemByTokenId(orgQueue, tokenId) {
  if (!orgQueue) return null;
  const keys = ["emergencyQueue", "urgentQueue", "normalQueue"];
  for (const key of keys) {
    if (orgQueue[key]?.removeByTokenId(tokenId)) {
      return key;
    }
  }
  return null;
}
