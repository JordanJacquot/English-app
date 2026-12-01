/** Un morceau qu'on peut mettre dans une phrase modèle, avec sa traduction. */
export interface PatternFiller {
  en: string;
  fr: string;
}

/**
 * Une phrase modèle : `en` et `fr` contiennent chacun une fois « {x} », l'emplacement du morceau.
 * Tous les mots sont appris à la fin de la leçon `lessonId`.
 */
export interface Pattern {
  id: string;
  lessonId: string;
  en: string;
  fr: string;
  fillers: PatternFiller[];
}
