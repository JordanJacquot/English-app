import type { Orientation } from '../../src/platform/orientation';

export interface FakeOrientation extends Orientation {
  /** Chaque verrou demandé, dans l'ordre. */
  calls: ('landscape' | 'portrait')[];
  /** Le dernier verrou demandé, ou null s'il n'y en a eu aucun. */
  last(): 'landscape' | 'portrait' | null;
}

/** Faux sens de l'écran : ne tourne rien, note chaque verrou demandé. */
export function fakeOrientation(): FakeOrientation {
  const o: FakeOrientation = {
    calls: [],
    last: () => o.calls.at(-1) ?? null,
    async lockLandscape() {
      o.calls.push('landscape');
    },
    async lockPortrait() {
      o.calls.push('portrait');
    },
  };
  return o;
}
