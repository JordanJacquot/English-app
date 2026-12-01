import './ui/styles.css';
import { createStore } from './platform/storage';
import { createVoice } from './platform/voice';
import { startApp } from './ui/app';

const root = document.getElementById('app');
if (root) {
  void startApp(root, { voice: createVoice(), store: createStore(), rng: Math.random, now: () => new Date() });
}
