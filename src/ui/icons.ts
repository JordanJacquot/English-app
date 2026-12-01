// Icônes dessinées en traits (pas d'émoji : leur dessin change d'un téléphone à l'autre). Elles prennent la couleur
// du texte (currentColor) et sont cachées au lecteur d'écran : le bouton qui les porte a toujours un texte ou une
// étiquette. Grille de 24 sur 24 ; la taille vient de la classe .icone.

export type IconName =
  | 'home'
  | 'path'
  | 'book'
  | 'sliders'
  | 'sun'
  | 'moon'
  | 'close'
  | 'sound'
  | 'turtle'
  | 'mic'
  | 'check'
  | 'arrow'
  | 'play'
  | 'again'
  | 'truefalse'
  | 'gap'
  | 'letters'
  | 'match'
  | 'memory'
  | 'rotate'
  | 'bubble'
  | 'tiles'
  | 'bubbles'
  | 'chart';

type Shape = ['path' | 'circle' | 'rect', Record<string, string>];

const SVG = 'http://www.w3.org/2000/svg';

const line = (d: string): Shape => ['path', { d }];
const solid = (d: string): Shape => ['path', { d, fill: 'currentColor' }];
const circle = (cx: number, cy: number, r: number): Shape => ['circle', { cx: `${cx}`, cy: `${cy}`, r: `${r}` }];

/** Chaque icône : ses formes, et l'épaisseur du trait (2,2 si rien n'est dit). */
const ICONS: Record<IconName, { stroke?: number; shapes: Shape[] }> = {
  home: { shapes: [line('M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z')] },
  path: {
    shapes: [circle(6, 18, 2.5), circle(18, 4.5, 2.5), line('M8.5 18H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h6.5')],
  },
  book: { shapes: [line('M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z'), line('M9 9h6M9 13h4')] },
  sliders: { shapes: [line('M4 7h10M18 7h2M4 17h2M10 17h10'), circle(16, 7, 2), circle(8, 17, 2)] },
  sun: {
    shapes: [
      circle(12, 12, 4),
      line('M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4'),
    ],
  },
  moon: { shapes: [line('M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z')] },
  close: { stroke: 2.6, shapes: [line('M6 6l12 12M18 6L6 18')] },
  sound: { shapes: [solid('M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z'), line('M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11')] },
  turtle: {
    shapes: [
      line('M4 15.5a7.5 7 0 0 1 15 0z'),
      line('M8.5 15.5l3-5 3 5'),
      circle(20.5, 13, 2),
      line('M7 15.5v3M16 15.5v3M4 15.5L2 17'),
    ],
  },
  mic: {
    shapes: [
      ['rect', { x: '9', y: '3', width: '6', height: '11', rx: '3' }],
      line('M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7'),
    ],
  },
  check: { stroke: 2.6, shapes: [line('M5 12.5l4.5 4.5L19 7.5')] },
  arrow: { stroke: 2.6, shapes: [line('M5 12h14M13 6l6 6-6 6')] },
  play: { shapes: [solid('M7 4.5v15l13-7.5z')] },
  again: { shapes: [line('M4 12a8 8 0 1 0 2.3-5.6L4 8.7'), line('M4 4v4.7h4.7')] },
  // Dessins des écrans « Nouveau jeu » : une coche et une croix séparées ; une phrase avec un trou ; des tuiles
  // de lettres au-dessus de leurs cases.
  truefalse: { shapes: [line('M2.5 12.5l2.8 2.8L10 9.5'), line('M12 4v16'), line('M15 9l5.5 5.5M20.5 9L15 14.5')] },
  gap: { shapes: [line('M3 9h4M17 9h4'), line('M9.5 10.5h5'), line('M3 16h11')] },
  letters: {
    shapes: [
      ['rect', { x: '2.5', y: '5', width: '5.5', height: '7', rx: '1.5' }],
      ['rect', { x: '9.25', y: '5', width: '5.5', height: '7', rx: '1.5' }],
      ['rect', { x: '16', y: '5', width: '5.5', height: '7', rx: '1.5' }],
      line('M3 18.5h4.5M9.75 18.5h4.5M16.5 18.5h4.5'),
    ],
  },
  // Relier : deux colonnes de points, deux traits qui les relient. Paires cachées : deux cartes, l'une retournée.
  match: {
    shapes: [
      circle(4.5, 5, 2),
      circle(4.5, 12, 2),
      circle(4.5, 19, 2),
      circle(19.5, 5, 2),
      circle(19.5, 12, 2),
      circle(19.5, 19, 2),
      line('M6.5 5.5l11 12.5M6.5 12.5l11-7'),
    ],
  },
  memory: {
    shapes: [
      ['rect', { x: '2.5', y: '4', width: '8.5', height: '12', rx: '1.8' }],
      ['rect', { x: '13', y: '8', width: '8.5', height: '12', rx: '1.8' }],
      circle(6.75, 10, 1.6),
      line('M15.5 12.5h3.5M15.5 15.5h2.5'),
    ],
  },
  // Un téléphone debout et une flèche courbe qui montre le sens où le tourner.
  rotate: {
    shapes: [
      ['rect', { x: '3.5', y: '7', width: '9', height: '14.5', rx: '2' }],
      line('M7 18.5h2'),
      line('M14 3.5a7.5 7.5 0 0 1 6.5 7'),
      line('M18 9l2.5 2 1.8-2.6'),
    ],
  },
  // Fabriquer la phrase : trois étiquettes de mots posées sur une ligne, une quatrième au-dessus.
  tiles: {
    shapes: [
      ['rect', { x: '2', y: '12', width: '6', height: '5', rx: '1.5' }],
      ['rect', { x: '9', y: '12', width: '6', height: '5', rx: '1.5' }],
      ['rect', { x: '16', y: '12', width: '6', height: '5', rx: '1.5' }],
      ['rect', { x: '9', y: '3.5', width: '6', height: '5', rx: '1.5' }],
      line('M2 20.5h20'),
    ],
  },
  // Répondre : une bulle à gauche, la réponse dans une bulle à droite, plus bas.
  bubbles: {
    shapes: [
      line('M3 3.5h10a1.5 1.5 0 0 1 1.5 1.5v4.5a1.5 1.5 0 0 1-1.5 1.5H7l-3.5 3v-3H3A1.5 1.5 0 0 1 1.5 9.5V5A1.5 1.5 0 0 1 3 3.5z'),
      line('M11 12.5h10a1.5 1.5 0 0 1 1.5 1.5v4.5a1.5 1.5 0 0 1-1.5 1.5h-.5v3l-3.5-3H11a1.5 1.5 0 0 1-1.5-1.5V14a1.5 1.5 0 0 1 1.5-1.5z'),
    ],
  },
  // Une bulle de conversation, avec sa petite pointe en bas à gauche et deux lignes de texte.
  bubble: { shapes: [line('M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'), line('M7.5 9h9M7.5 12.5h6')] },
  // Progrès : une courbe qui monte, posée sur un coin d'axes.
  chart: { shapes: [line('M4 4v16h16'), line('M7.5 15.5l3.5-4 3 2.5 5-6.5'), line('M15.5 7.5H19V11')] },
};

function setAll(node: Element, attrs: Record<string, string>): void {
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
}

/** Une nouvelle icône à chaque appel (un même nœud ne peut pas être à deux endroits). */
export function icon(name: IconName): SVGElement {
  const def = ICONS[name];
  const svg = document.createElementNS(SVG, 'svg');
  setAll(svg, {
    class: 'icone',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': `${def.stroke ?? 2.2}`,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    focusable: 'false',
    'data-icone': name,
  });
  for (const [tag, attrs] of def.shapes) {
    const shape = document.createElementNS(SVG, tag);
    setAll(shape, attrs);
    svg.append(shape);
  }
  return svg;
}
