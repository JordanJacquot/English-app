import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createWebVoice } from '../../src/platform/voice-web';

type G = Record<string, unknown>;
const g = globalThis as unknown as G;

class FakeUtterance {
  lang = '';
  rate = 1;
  constructor(public text: string) {}
}

let spoken: FakeUtterance[];

function installSynthesis(opts: { throwOnSpeak?: boolean; voices?: { lang: string; name: string }[] } = {}) {
  g.SpeechSynthesisUtterance = FakeUtterance;
  g.speechSynthesis = {
    speak(u: FakeUtterance) {
      if (opts.throwOnSpeak) throw new Error('boom');
      spoken.push(u);
      (u as unknown as { onend?: () => void }).onend?.();
    },
    cancel() {},
    getVoices: () => opts.voices ?? [],
  };
}

beforeEach(() => {
  spoken = [];
});

afterEach(() => {
  delete g.speechSynthesis;
  delete g.SpeechSynthesisUtterance;
  delete g.webkitSpeechRecognition;
});

describe('voice-web', () => {
  it('speak lent : en-US, vitesse 0.6', async () => {
    installSynthesis();
    await createWebVoice().speak('Hello', { slow: true });
    expect(spoken).toHaveLength(1);
    expect(spoken[0].lang).toBe('en-US');
    expect(spoken[0].rate).toBe(0.6);
  });

  it('speak normal : vitesse 1', async () => {
    installSynthesis();
    await createWebVoice().speak('Hello', { slow: false });
    expect(spoken[0].rate).toBe(1);
  });

  it('speak se résout même si speechSynthesis.speak lève une exception', async () => {
    installSynthesis({ throwOnSpeak: true });
    await expect(createWebVoice().speak('Hello', { slow: false })).resolves.toBeUndefined();
  });

  it('hasEnglishVoice rend false sans voix anglaise', async () => {
    installSynthesis({ voices: [{ lang: 'fr-FR', name: 'Thomas' }] });
    expect(await createWebVoice().hasEnglishVoice()).toBe(false);
  });

  it('hasEnglishVoice rend true avec une voix en-GB', async () => {
    installSynthesis({ voices: [{ lang: 'en-GB', name: 'Daniel' }] });
    expect(await createWebVoice().hasEnglishVoice()).toBe(true);
  });

  it('canListen rend false sans webkitSpeechRecognition, et listen rend null (rien n’a pu écouter)', async () => {
    const v = createWebVoice();
    expect(await v.canListen()).toBe(false);
    expect(await v.listen()).toBeNull();
  });

  /** Une reconnaissance qui échoue avec `error`, puis se termine. */
  function failingRec(error: string) {
    return class {
      lang = '';
      maxAlternatives = 1;
      interimResults = false;
      onresult: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: ((e: { error: string }) => void) | null = null;
      start() {
        setTimeout(() => {
          this.onerror?.({ error });
          this.onend?.();
        }, 0);
      }
      stop() {}
    };
  }

  it.each(['network', 'not-allowed', 'service-not-allowed', 'audio-capture', 'aborted', 'language-not-supported'])(
    'listen rend null quand la reconnaissance échoue (%s)',
    async (error) => {
      g.webkitSpeechRecognition = failingRec(error);
      expect(await createWebVoice().listen()).toBeNull();
    },
  );

  it('listen rend [] quand rien n’a été entendu (no-speech)', async () => {
    g.webkitSpeechRecognition = failingRec('no-speech');
    expect(await createWebVoice().listen()).toEqual([]);
  });

  it('listen rend null quand start lève une exception', async () => {
    g.webkitSpeechRecognition = class {
      start() {
        throw new Error('occupé');
      }
    };
    expect(await createWebVoice().listen()).toBeNull();
  });

  it('listen rend les propositions, la plus probable d\'abord', async () => {
    class FakeRec {
      lang = '';
      maxAlternatives = 1;
      interimResults = false;
      onresult: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      start() {
        setTimeout(() => {
          this.onresult?.({ results: [[{ transcript: 'hello' }, { transcript: 'hallo' }]] });
          this.onend?.();
        }, 0);
      }
      stop() {}
    }
    g.webkitSpeechRecognition = FakeRec;
    expect(await createWebVoice().listen()).toEqual(['hello', 'hallo']);
  });
});
