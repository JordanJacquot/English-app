import { Preferences } from '@capacitor/preferences';
import type { KeyValueStore } from '../core/progress';

/** Magasin clé/valeur : stockage du téléphone, ou du navigateur hors téléphone. */
export function createStore(): KeyValueStore {
  return {
    async get(key) {
      const { value } = await Preferences.get({ key });
      return value;
    },
    async set(key, value) {
      await Preferences.set({ key, value });
    },
  };
}
