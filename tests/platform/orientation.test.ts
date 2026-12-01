import { beforeEach, describe, expect, it, vi } from 'vitest';

const { lock, native } = vi.hoisted(() => ({ lock: vi.fn(), native: { value: true } }));

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => native.value } }));
vi.mock('@capacitor/screen-orientation', () => ({ ScreenOrientation: { lock } }));

import { lockLandscape, lockPortrait } from '../../src/platform/orientation';

beforeEach(() => {
  lock.mockReset();
  lock.mockResolvedValue(undefined);
  native.value = true;
});

describe('sens de l’écran', () => {
  it('sur le téléphone : verrou à l’horizontale, puis à la verticale', async () => {
    await lockLandscape();
    await lockPortrait();
    expect(lock.mock.calls).toEqual([[{ orientation: 'landscape' }], [{ orientation: 'portrait' }]]);
  });

  it('hors du téléphone : rien', async () => {
    native.value = false;
    await lockLandscape();
    await lockPortrait();
    expect(lock).not.toHaveBeenCalled();
  });

  it('un refus du téléphone ne fait jamais échouer', async () => {
    lock.mockRejectedValue(new Error('pas permis'));
    await expect(lockLandscape()).resolves.toBeUndefined();
    await expect(lockPortrait()).resolves.toBeUndefined();
  });
});
