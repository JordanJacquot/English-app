import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

/**
 * Appelle `handler` à chaque appui sur le bouton retour du téléphone, à la place du comportement habituel.
 * Ne fait rien hors du téléphone (navigateur, essais).
 */
export function onBackButton(handler: () => void): void {
  if (!Capacitor.isNativePlatform()) return;
  App.addListener('backButton', () => handler()).catch(() => {
    // Pas de bouton retour géré : le téléphone garde son comportement habituel.
  });
}

/** Ferme l'appli. Ne fait rien hors du téléphone. */
export function exitApp(): void {
  if (!Capacitor.isNativePlatform()) return;
  App.exitApp().catch(() => {});
}
