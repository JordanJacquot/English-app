import type { Voice } from './voice';

interface RecognitionAlternative {
  transcript: string;
}
interface RecognitionEvent {
  results: ArrayLike<ArrayLike<RecognitionAlternative>>;
}
interface Recognition {
  lang: string;
  maxAlternatives: number;
  interimResults: boolean;
  onresult: ((e: RecognitionEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  start(): void;
  stop(): void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | undefined {
  const g = globalThis as unknown as {
    webkitSpeechRecognition?: RecognitionCtor;
    SpeechRecognition?: RecognitionCtor;
  };
  return g.webkitSpeechRecognition ?? g.SpeechRecognition;
}

export function createWebVoice(): Voice {
  return {
    async speak(text, opts) {
      try {
        const synth = globalThis.speechSynthesis;
        if (!synth) return;
        await new Promise<void>((resolve) => {
          try {
            const u = new SpeechSynthesisUtterance(text);
            u.lang = 'en-US';
            u.rate = opts.slow ? 0.6 : 1;
            u.onend = () => resolve();
            u.onerror = () => resolve();
            synth.speak(u);
          } catch {
            resolve();
          }
        });
      } catch {
        // ne rien dire
      }
    },

    async stop() {
      try {
        globalThis.speechSynthesis?.cancel();
      } catch {
        // ne rien dire
      }
    },

    async hasEnglishVoice() {
      try {
        const voices = globalThis.speechSynthesis?.getVoices() ?? [];
        return voices.some((v) => v.lang.toLowerCase().startsWith('en'));
      } catch {
        return false;
      }
    },

    async canListen() {
      return recognitionCtor() !== undefined;
    },

    async listen() {
      try {
        const Ctor = recognitionCtor();
        if (!Ctor) return null;
        return await new Promise<string[] | null>((resolve) => {
          let found: string[] = [];
          try {
            const rec = new Ctor();
            rec.lang = 'en-US';
            rec.maxAlternatives = 5;
            rec.interimResults = false;
            rec.onresult = (e) => {
              const first = e.results[0];
              if (first) {
                found = Array.from(first, (a) => a.transcript).filter((t) => t.length > 0);
              }
            };
            // « no-speech » : rien entendu ; toute autre erreur : la reconnaissance n'a pas pu se faire.
            rec.onerror = (e) => resolve(e?.error === 'no-speech' ? found : null);
            rec.onend = () => resolve(found);
            rec.start();
          } catch {
            resolve(null);
          }
        });
      } catch {
        return null;
      }
    },

    async openVoiceSetup() {
      // Rien à faire dans un navigateur.
    },

    async voiceName() {
      try {
        const v = (globalThis.speechSynthesis?.getVoices() ?? []).find((x) => x.lang.toLowerCase().startsWith('en'));
        return v ? v.name : null;
      } catch {
        return null;
      }
    },
  };
}
