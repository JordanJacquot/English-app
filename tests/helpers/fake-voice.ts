import type { Voice } from '../../src/platform/voice';

export type VoiceCall =
  | { method: 'speak'; text: string; slow: boolean }
  | { method: 'stop' }
  | { method: 'hasEnglishVoice' }
  | { method: 'canListen' }
  | { method: 'listen' }
  | { method: 'openVoiceSetup' };

export interface FakeVoice extends Voice {
  /** Tous les appels, dans l'ordre. */
  calls: VoiceCall[];
  /** Réponse de hasEnglishVoice. */
  englishVoice: boolean;
  /** Réponse de canListen. */
  listening: boolean;
  /**
   * Réponses des prochains appels à listen, une par appel : une liste de propositions, ou null quand la
   * reconnaissance n'a pas pu se faire ; [] quand c'est vide.
   */
  heard: (string[] | null)[];
  /** Les textes passés à speak, dans l'ordre. */
  spoken(): string[];
}

/** Fausse voix : n'émet aucun son, note chaque appel. */
export function fakeVoice(opts: { englishVoice?: boolean; listening?: boolean } = {}): FakeVoice {
  const voice: FakeVoice = {
    calls: [],
    englishVoice: opts.englishVoice ?? true,
    listening: opts.listening ?? true,
    heard: [],
    spoken() {
      return voice.calls.flatMap((c) => (c.method === 'speak' ? [c.text] : []));
    },
    async speak(text, { slow }) {
      voice.calls.push({ method: 'speak', text, slow });
    },
    async stop() {
      voice.calls.push({ method: 'stop' });
    },
    async hasEnglishVoice() {
      voice.calls.push({ method: 'hasEnglishVoice' });
      return voice.englishVoice;
    },
    async canListen() {
      voice.calls.push({ method: 'canListen' });
      return voice.listening;
    },
    async listen() {
      voice.calls.push({ method: 'listen' });
      return voice.heard.length > 0 ? voice.heard.shift()! : [];
    },
    async openVoiceSetup() {
      voice.calls.push({ method: 'openVoiceSetup' });
    },
  };
  return voice;
}
