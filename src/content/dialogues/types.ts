/** Une réplique d'une petite conversation. Pour `who: 'you'`, `en` est la bonne réplique et `wrong` ses deux mauvaises. */
export interface DialogueTurn {
  who: 'other' | 'you';
  en: string;
  fr: string;
  wrong?: [string, string];
}

/** Une petite conversation, ouverte quand la leçon `afterLesson` est faite. */
export interface Dialogue {
  id: string;
  themeId: string;
  afterLesson: string;
  title: string;
  place: string;
  turns: DialogueTurn[];
}
