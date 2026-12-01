// Écran d'essai provisoire (remplacé plus tard par le vrai écran d'accueil).
import { createVoice } from './platform/voice';

const voice = createVoice();
const app = document.querySelector<HTMLDivElement>('#app');

function button(label: string, onClick: () => void | Promise<void>): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.style.cssText =
    'display:block;width:100%;min-height:56px;margin:12px 0;padding:12px;font-size:20px;border-radius:12px;border:2px solid #333;background:#f2f2f2;';
  b.addEventListener('click', () => {
    void onClick();
  });
  return b;
}

function line(): HTMLParagraphElement {
  const p = document.createElement('p');
  p.style.cssText = 'font-size:20px;margin:8px 0;';
  return p;
}

async function start(root: HTMLElement): Promise<void> {
  root.style.cssText = 'font-family:sans-serif;font-size:20px;padding:16px;max-width:480px;margin:0 auto;';

  const title = document.createElement('h1');
  title.textContent = 'Essai de la voix';
  title.style.fontSize = '28px';

  const voiceLine = line();
  const micLine = line();
  const engineLine = line();
  const heard = line();
  heard.style.fontWeight = 'bold';

  const install = button('Installer la voix anglaise', () => voice.openVoiceSetup());
  install.hidden = true;

  const oui = (b: boolean) => (b ? 'oui' : 'non');

  async function refresh(): Promise<void> {
    const hasVoice = await voice.hasEnglishVoice();
    voiceLine.textContent = `Voix anglaise trouvée : ${oui(hasVoice)}`;
    install.hidden = hasVoice;
    engineLine.textContent = `Moteur de voix : ${(await voice.voiceName?.()) ?? 'inconnu'}`;
  }

  root.append(
    title,
    button('Écouter une phrase', () => voice.speak('Hello, how are you today?', { slow: false })),
    button('Écouter lentement', () => voice.speak('Hello, how are you today?', { slow: true })),
    button('Parler', async () => {
      heard.textContent = 'Je t\'écoute...';
      const ok = await voice.canListen();
      micLine.textContent = `Micro disponible : ${oui(ok)}`;
      if (!ok) {
        heard.textContent = 'Le micro ne marche pas.';
        return;
      }
      const results = await voice.listen();
      heard.textContent = results.length > 0 ? `J'ai compris : ${results[0]}` : 'Je n\'ai rien entendu.';
    }),
    heard,
    voiceLine,
    micLine,
    engineLine,
    install,
  );

  micLine.textContent = `Micro disponible : ${oui(await voice.canListen())}`;
  await refresh();
}

if (app) {
  void start(app);
}
