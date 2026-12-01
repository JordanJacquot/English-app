const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/** Minuscules, une seule forme d'apostrophe, sans ponctuation, espaces réduits. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’‛ʼ′`´]/g, "'")
    .replace(/[^\p{L}\p{N}'\s]/gu, ' ')
    .replace(/(^|\s)'+/g, '$1')
    .replace(/'+(?=\s|$)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const CONTRACTIONS: Record<string, string> = {
  "i'm": 'i am', "you're": 'you are', "he's": 'he is', "she's": 'she is', "it's": 'it is',
  "that's": 'that is', "what's": 'what is', "where's": 'where is', "we're": 'we are',
  "they're": 'they are', "don't": 'do not', "doesn't": 'does not', "can't": 'cannot',
  "isn't": 'is not', "i'd": 'i would', "i'll": 'i will', "i've": 'i have', "let's": 'let us',
  ok: 'okay',
};

/** Mots normalisés, les chiffres de 0 à 12 devenant leur mot anglais. */
function words(text: string): string[] {
  const n = normalize(text.replace(/(?<!\d)(1[0-2]|[1-9]):00(?!\d)/g, "$1 o'clock"));
  if (n === '') return [];
  const out = n
    .split(' ')
    .flatMap((w) => (CONTRACTIONS[w] ?? w).split(' '))
    .map((w) => (/^\d+$/.test(w) && Number(w) <= 12 ? ONES[Number(w)] : w));
  return out.flatMap((w, i) => (w === 'can' && out[i + 1] === 'not' ? ['cannot'] : w === 'not' && out[i - 1] === 'can' ? [] : [w]));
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
