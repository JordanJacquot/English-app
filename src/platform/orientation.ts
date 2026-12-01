import { Capacitor } from '@capacitor/core';
import { ScreenOrientation } from '@capacitor/screen-orientation';

// Le sens de l'écran. L'appli impose la verticale partout, sauf pendant le jeu « Relier » qui se joue à
// l'horizontale ; le verrou tient même si la rotation automatique du téléphone est coupée.
// Hors du téléphone (navigateur, essais), rien ne tourne : ces fonctions ne font rien.

export interface Orientation {
  /** Tourne l'écran à l'horizontale et l'y garde. Ne rejette jamais. */
  lockLandscape(): Promise<void>;
  /** Remet l'écran à la verticale et l'y garde. Ne rejette jamais. */
  lockPortrait(): Promise<void>;
}

async function lock(orientation: 'landscape' | 'portrait'): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await ScreenOrientation.lock({ orientation });
  } catch {
    // Le téléphone refuse (grand écran, module absent) : le jeu s'affiche dans le sens où il est, rien ne bloque.
  }
}

export function lockLandscape(): Promise<void> {
  return lock('landscape');
}

export function lockPortrait(): Promise<void> {
  return lock('portrait');
}

export function createOrientation(): Orientation {
  return { lockLandscape, lockPortrait };
}
