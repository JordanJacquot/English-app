import type { Settings } from '../core/progress';

export type Theme = Settings['theme'];

/** Fond de chaque thème, le même que `--fond` dans styles.css : la barre du haut du téléphone prend cette couleur. */
export const THEME_COLORS: Record<Theme, string> = {
  jour: '#FFFFFF',
  nuit: '#0E1320',
};

const THEME_CLASSES: Record<Theme, string> = {
  jour: 'theme-jour',
  nuit: 'theme-nuit',
};

/** Pose la classe du thème sur <html>, retire l'autre, et règle la couleur de la barre du téléphone. */
export function applyTheme(theme: Theme): void {
  const html = document.documentElement;
  html.classList.remove(...Object.values(THEME_CLASSES));
  html.classList.add(THEME_CLASSES[theme]);

  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.append(meta);
  }
  meta.content = THEME_COLORS[theme];
}
