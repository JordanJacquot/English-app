const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/** Minuscules, une seule forme d'apostrophe, sans ponctuation, espaces réduits. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’‛ʼ′`´]/g, "'")
    .replace(/[^\p{L}\p{N}'\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Mots normalisés, les chiffres de 0 à 12 devenant leur mot anglais. */
function words(text: string): string[] {
  const n = normalize(text);
  if (n === '') return [];
  return n.split(' ').map((w) => (/^\d+$/.test(w) && Number(w) <= 12 ? ONES[Number(w)] : w));
}

/** Vrai si une proposition est égale à l'attendu, le contient, ou en partage 80 % des mots (3 mots ou plus). */
export function matchesSpoken(expected: string, heard: string[]): boolean {
  const exp = words(expected);
  if (exp.length === 0) return false;
  const expText = exp.join(' ');
  return heard.some((h) => {
    const got = words(h);
    if (got.length === 0) return false;
    if ((' ' + got.join(' ') + ' ').includes(' ' + expText + ' ')) return true;
    if (exp.length < 3) return false;
    const gotSet = new Set(got);
    return exp.filter((w) => gotSet.has(w)).length / exp.length >= 0.8;
  });
}
