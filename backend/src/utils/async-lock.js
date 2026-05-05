/**
 * Serialize async work per key (e.g. prevent duplicate token creation on double-submit).
 */
export function createKeyedLock() {
  const tails = new Map();

  return async function runExclusive(key, fn) {
    const prev = tails.get(key) || Promise.resolve();
    let release;
    const next = new Promise((resolve) => {
      release = resolve;
    });
    tails.set(
      key,
      prev.then(() => next),
    );
    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (tails.get(key) === next) {
        tails.delete(key);
      }
    }
  };
}
