/** Jour au format AAAA-MM-JJ, en date locale du téléphone. */
export type Day = string;

const pad = (n: number, w = 2): string => String(n).padStart(w, '0');

function parse(day: Day): [number, number, number] {
  const [y, m, d] = day.split('-').map(Number);
  return [y, m, d];
}

function format(y: number, m: number, d: number): Day {
  return `${pad(y, 4)}-${pad(m)}-${pad(d)}`;
}

export function toDay(d: Date): Day {
  return format(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

// Calcul en UTC pur sur année/mois/jour : aucun effet de l'heure d'été.
function toSerial(day: Day): number {
  const [y, m, d] = parse(day);
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

export function addDays(day: Day, n: number): Day {
  const t = new Date((toSerial(day) + n) * 86_400_000);
  return format(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** Nombre de jours de a à b (b moins a). */
export function diffDays(a: Day, b: Day): number {
  return toSerial(b) - toSerial(a);
}
