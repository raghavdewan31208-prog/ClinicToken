import type { DemoState } from '../types';
import { createDemoSeedState } from '../data/demoSeed';

export const DEMO_STORAGE_KEY = 'nowait-clinic-demo-v1';
const DEMO_CHANNEL_NAME = 'nowait-clinic-demo-v1';

function broadcastUpdate(): void {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(DEMO_CHANNEL_NAME);
    channel.postMessage({ type: 'state_updated', at: Date.now() });
    channel.close();
  } catch {
    // Ignore BroadcastChannel errors in restricted browser contexts
  }
}

export function loadDemoState(now: Date = new Date()): DemoState {
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DemoState>;
      if (
        parsed &&
        parsed.version === 1 &&
        parsed.clinic &&
        parsed.settings &&
        Array.isArray(parsed.entries)
      ) {
        return {
          version: 1,
          clinic: parsed.clinic,
          settings: parsed.settings,
          entries: parsed.entries,
          events: Array.isArray(parsed.events) ? parsed.events : [],
          daily_counters: parsed.daily_counters ?? {},
        };
      }
    }
  } catch {
    // Fall back to fresh seed when storage is empty or malformed
  }

  const seeded = createDemoSeedState(now);
  saveDemoState(seeded, false);
  return seeded;
}

export function saveDemoState(state: DemoState, notify = true): void {
  try {
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
  if (notify) {
    broadcastUpdate();
  }
}

export function resetDemoState(now: Date = new Date()): DemoState {
  const seeded = createDemoSeedState(now);
  saveDemoState(seeded, true);
  return seeded;
}

/**
 * Keeps Demo Mode tabs synchronized in real time via BroadcastChannel with a
 * window storage-event fallback.
 */
export function subscribeDemoSync(onExternalUpdate: (state: DemoState) => void): () => void {
  let channel: BroadcastChannel | null = null;

  const reloadAndNotify = () => {
    onExternalUpdate(loadDemoState());
  };

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(DEMO_CHANNEL_NAME);
      channel.onmessage = () => {
        reloadAndNotify();
      };
    } catch {
      channel = null;
    }
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === DEMO_STORAGE_KEY) {
      reloadAndNotify();
    }
  };

  window.addEventListener('storage', handleStorage);

  return () => {
    window.removeEventListener('storage', handleStorage);
    if (channel) {
      channel.close();
    }
  };
}
