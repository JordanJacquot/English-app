import { Capacitor } from '@capacitor/core';
import { createNativeVoice } from './voice-native';
import { createWebVoice } from './voice-web';

export interface Voice {
  /** Anglais en-US ; vitesse 1.0, ou 0.6 si slow. Ne rejette jamais. */
  speak(text: string, opts: { slow: boolean }): Promise<void>;
  stop(): Promise<void>;
  hasEnglishVoice(): Promise<boolean>;
  /** Reconnaissance disponible ET autorisation accordée (la demande si besoin). */
  canListen(): Promise<boolean>;
  /**
   * Propositions en-US, la plus probable d'abord ; [] si rien entendu ; null si la reconnaissance n'a pas pu se
   * faire (service en erreur, pas d'internet, autorisation perdue). Ne rejette jamais.
   */
  listen(): Promise<string[] | null>;
  /** Ouvre l'installation des voix du téléphone ; ne fait rien dans un navigateur. */
  openVoiceSetup(): Promise<void>;
  /** Nom de la première voix anglaise, si connu (information d'essai). */
  voiceName?(): Promise<string | null>;
}

export function createVoice(): Voice {
  return Capacitor.isNativePlatform() ? createNativeVoice() : createWebVoice();
}
