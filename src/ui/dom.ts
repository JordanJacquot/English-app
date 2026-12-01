// Petites aides pour construire l'affichage sans cadre d'interface.

export interface ElOptions {
  /** Classes CSS, séparées par des espaces. */
  class?: string;
  text?: string;
  attrs?: Record<string, string>;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  opts: ElOptions = {},
  children: (Node | null | false)[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (opts.class) node.className = opts.class;
  if (opts.text !== undefined) node.textContent = opts.text;
  for (const [k, v] of Object.entries(opts.attrs ?? {})) node.setAttribute(k, v);
  for (const child of children) if (child) node.append(child);
  return node;
}

/**
 * Français venu du contenu des leçons : l'espace devant « ? », « ! », « : » et « ; » devient insécable (U+00A0),
 * pour que le signe ne passe jamais seul à la ligne.
 */
export function fr(text: string): string {
  return text.replace(/ ([?!:;])/g, ' $1');
}

/** Un bouton (type="button"). `onClick` part tout de suite ; s'il est asynchrone, son échec est seulement noté. */
export function button(
  opts: ElOptions,
  onClick: () => void | Promise<void>,
  children: (Node | null | false)[] = [],
): HTMLButtonElement {
  const b = el('button', opts, children);
  b.type = 'button';
  b.addEventListener('click', () => {
    const r = onClick();
    if (r instanceof Promise) r.catch((e: unknown) => console.error(e));
  });
  return b;
}
