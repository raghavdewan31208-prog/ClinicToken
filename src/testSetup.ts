import '@testing-library/jest-dom/vitest';

// Node 25/26 defines a global `localStorage` getter that returns `undefined`
// unless `--localstorage-file` is passed, which shadows jsdom's Storage in Vitest.
function ensureWorkingStorage(prop: 'localStorage' | 'sessionStorage') {
  try {
    const existing = window[prop];
    if (existing && typeof existing.getItem === 'function') return;
  } catch {
    // Fall through to define memory storage
  }

  const store = new Map<string, string>();
  const memoryStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };

  Object.defineProperty(globalThis, prop, {
    value: memoryStorage,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(window, prop, {
    value: memoryStorage,
    configurable: true,
    writable: true,
  });
}

ensureWorkingStorage('localStorage');
ensureWorkingStorage('sessionStorage');
