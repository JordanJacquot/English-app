import { beforeEach, describe, expect, it, vi } from 'vitest';

const { start } = vi.hoisted(() => ({ start: vi.fn() }));

vi.mock('@capacitor-community/speech-recognition', () => ({ SpeechRecognition: { start } }));
vi.mock('@capacitor-community/text-to-speech', () => ({ TextToSpeech: {} }));

import { createNativeVoice } from '../../src/platform/voice-native';

beforeEach(() => {
  start.mockReset();
});

describe('voice-native, écoute', () => {
  it('rend les propositions non vides, la plus probable d\'abord', async () => {
    start.mockResolvedValue({ matches: ['hello', '', 'hallo'] });
    expect(await createNativeVoice().listen()).toEqual(['hello', 'hallo']);
  });

  it('aucune proposition : []', async () => {
    start.mockResolvedValue({});
    expect(await createNativeVoice().listen()).toEqual([]);
  });

  it.each(['No match', 'No speech input'])('rien entendu (« %s ») : []', async (message) => {
    start.mockRejectedValue(new Error(message));
    expect(await createNativeVoice().listen()).toEqual([]);
  });

  it.each([
    'Network error',
    'Network timeout',
    'error from server',
    'RecognitionService busy',
    'Audio recording error',
    'Client side error',
    'Insufficient permissions',
    'Missing permission',
    'Speech recognition service is not available.',
    "Didn't understand, please try again.",
  ])('la reconnaissance n\'a pas pu se faire (« %s ») : null', async (message) => {
    start.mockRejectedValue(new Error(message));
    expect(await createNativeVoice().listen()).toBeNull();
  });

  it('un rejet sans message : null', async () => {
    start.mockRejectedValue(undefined);
    expect(await createNativeVoice().listen()).toBeNull();
  });

  it('une réponse marquée en erreur par le module : null', async () => {
    start.mockResolvedValue({ status: 'error', message: 'boom' });
    expect(await createNativeVoice().listen()).toBeNull();
  });
});
