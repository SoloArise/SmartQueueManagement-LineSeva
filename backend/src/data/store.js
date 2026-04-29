class PriorityMaxHeap {
  constructor() {
    this.items = [];
  }

  size() {
    return this.items.length;
  }

  push(value) {
    this.items.push(value);
    this.#heapifyUp(this.items.length - 1);
  }

  pop() {
    if (this.items.length === 0) {
      return null;
    }

    if (this.items.length === 1) {
      return this.items.pop();
    }

    const top = this.items[0];
    this.items[0] = this.items.pop();
    this.#heapifyDown(0);
    return top;
  }

  values() {
    return [...this.items];
  }

  #heapifyUp(index) {
    let current = index;

    while (current > 0) {
      const parent = Math.floor((current - 1) / 2);
      if (this.items[parent].priorityScore >= this.items[current].priorityScore) {
        break;
      }

      [this.items[parent], this.items[current]] = [this.items[current], this.items[parent]];
      current = parent;
    }
  }

  #heapifyDown(index) {
    let current = index;
    const length = this.items.length;

    while (true) {
      const left = 2 * current + 1;
      const right = 2 * current + 2;
      let largest = current;

      if (left < length && this.items[left].priorityScore > this.items[largest].priorityScore) {
        largest = left;
      }
      if (right < length && this.items[right].priorityScore > this.items[largest].priorityScore) {
        largest = right;
      }
      if (largest === current) {
        break;
      }

      [this.items[current], this.items[largest]] = [this.items[largest], this.items[current]];
      current = largest;
    }
  }
}

class NormalQueue {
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

    // Compact occasionally to avoid unbounded memory growth.
    if (this.head > 100 && this.head * 2 > this.items.length) {
      this.items = this.items.slice(this.head);
      this.head = 0;
    }

    return value;
  }

  values() {
    return this.items.slice(this.head);
  }
}

export const runtimeStore = {
  orgQueues: new Map(),
  users: new Map(),
  organizations: new Map(),
  tokens: new Map(),
  history: [],
};

export function getOrCreateOrgQueue(orgId) {
  if (!runtimeStore.orgQueues.has(orgId)) {
    runtimeStore.orgQueues.set(orgId, {
      normalQueue: new NormalQueue(),
      priorityQueue: new PriorityMaxHeap(),
    });
  }

  return runtimeStore.orgQueues.get(orgId);
}
