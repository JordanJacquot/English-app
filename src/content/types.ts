export type ItemKind = 'word' | 'phrase';

/** Un mot ou une petite phrase à apprendre. `say` = aide à la prononciation écrite à la française, par exemple « fènk you ». */
export interface Item {
  id: string;
  en: string;
  fr: string;
  say: string;
  kind: ItemKind;
}

export interface Lesson {
  id: string;
  themeId: string;
  title: string;
  items: Item[];
}

export interface Theme {
  id: string;
  title: string;
  lessons: Lesson[];
}
