const EXPLICIT_MIGRATIONS: Array<[string, string]> = [
  ["manim-studio:projects:v1", "manim-stage:projects:v1"],
  ["manim-studio:onboarding-dismissed:v1", "manim-stage:onboarding-dismissed:v1"],
  ["manim-studio:onboarding-dismissed", "manim-stage:onboarding-dismissed:v1"],
];

let migrated = false;

/**
 * Losslessly migrates legacy `manim-studio:*` localStorage keys to `manim-stage:*`
 * when the new key does not yet exist. Safe to invoke multiple times.
 */
export function migrateLegacyStorage(): void {
  if (migrated) return;
  migrated = true;

  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    const storage = window.localStorage;

    // 1. Explicit known key mappings first
    for (const [oldKey, newKey] of EXPLICIT_MIGRATIONS) {
      if (storage.getItem(newKey) === null) {
        const legacy = storage.getItem(oldKey);
        if (legacy !== null) {
          storage.setItem(newKey, legacy);
        }
      }
    }

    // 2. Sweep any other legacy `manim-studio:*` keys cleanly
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k && k.startsWith("manim-studio:")) {
        keys.push(k);
      }
    }
    for (const oldKey of keys) {
      const suffix = oldKey.slice("manim-studio:".length);
      const newKey = `manim-stage:${suffix}`;
      if (storage.getItem(newKey) === null) {
        const val = storage.getItem(oldKey);
        if (val !== null) {
          storage.setItem(newKey, val);
        }
      }
    }
  } catch {
    // Restricted storage environment; fail silently
  }
}
