import type { KeyValueStore } from '../../src/core/progress';

export interface MemoryStore extends KeyValueStore {
  /** Contenu actuel, clé par clé. */
  data: Map<string, string>;
}

/** Magasin en mémoire, pour les essais. */
export function memoryStore(initial: Record<string, string> = {}): MemoryStore {
  const data = new Map(Object.entries(initial));
  return {
    data,
    async get(key) {
      return data.get(key) ?? null;
    },
    async set(key, value) {
      data.set(key, value);
    },
  };
}
