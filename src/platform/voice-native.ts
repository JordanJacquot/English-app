import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import type { Voice } from './voice';

export function createNativeVoice(): Voice {
  return {
    async speak(text, opts) {
      try {
        await TextToSpeech.speak({ text, lang: 'en-US', rate: opts.slow ? 0.6 : 1.0 });
      } catch {
        // ne rien dire
      }
    },

    async stop() {
      try {
        await TextToSpeech.stop();
      } catch {
        // ne rien dire
      }
    },

    async hasEnglishVoice() {
      try {
        const { supported } = await TextToSpeech.isLanguageSupported({ lang: 'en-US' });
        if (!supported) return false;
        const { voices } = await TextToSpeech.getSupportedVoices();
        return voices.some((v) => v.lang.toLowerCase().startsWith('en'));
      } catch {
        return false;
      }
    },

    async canListen() {
      try {
        const { available } = await SpeechRecognition.available();
        if (!available) return false;
        let status = await SpeechRecognition.checkPermissions();
        if (status.speechRecognition !== 'granted') {
          status = await SpeechRecognition.requestPermissions();
        }
        return status.speechRecognition === 'granted';
      } catch {
        return false;
      }
    },

    async listen() {
      try {
        const { matches } = await SpeechRecognition.start({
          language: 'en-US',
          maxResults: 5,
          popup: false,
          partialResults: false,
        });
        return (matches ?? []).filter((m) => m.length > 0);
      } catch {
        return [];
      }
    },

    async openVoiceSetup() {
      try {
        await TextToSpeech.openInstall();
      } catch {
        // ne rien dire
      }
    },

    async voiceName() {
      try {
        const { voices } = await TextToSpeech.getSupportedVoices();
        const en = voices.find((v) => v.lang.toLowerCase().startsWith('en'));
        return en ? en.name : null;
      } catch {
        return null;
      }
    },
  };
}
