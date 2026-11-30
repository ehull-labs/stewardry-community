// @ts-nocheck
import {
  forgetInstallReturn,
  isInstallConsentPath,
  peekInstallReturn,
  rememberInstallReturn,
} from '../installReturn';

const store = new Map<string, string>();
beforeAll(() => {
  globalThis.window = {
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
  };
});
beforeEach(() => store.clear());

describe('the install page sign-in returns to', () => {
  it('recognises an install approval page', () => {
    expect(isInstallConsentPath('/marketplace/install/pine')).toBe(true);
    expect(isInstallConsentPath('/marketplace/install/cedar-filing')).toBe(
      true,
    );
  });

  it.each([
    [null],
    [''],
    ['/'],
    ['/marketplace'],
    ['/marketplace/installed'],
    ['/marketplace/install/'],
    ['/marketplace/install/Pine'],
    ['/marketplace/install/pine/../../settings'],
    ['/marketplace/install/pine?next=/elsewhere'],
    ['https://example.com/marketplace/install/pine'],
    ['//example.com/marketplace/install/pine'],
  ])('refuses %s', (path) => {
    expect(isInstallConsentPath(path)).toBe(false);
  });

  it('remembers an install path through sign-in, for a day', () => {
    rememberInstallReturn('/marketplace/install/pine', 1_000);
    expect(peekInstallReturn(1_000 + 60_000)).toBe('/marketplace/install/pine');
    expect(peekInstallReturn(1_000 + 25 * 60 * 60 * 1000)).toBeNull();
  });

  it('never remembers anything else', () => {
    rememberInstallReturn('/preferences', 1_000);
    expect(peekInstallReturn(2_000)).toBeNull();
  });

  it('forgets it once used', () => {
    rememberInstallReturn('/marketplace/install/pine', 1_000);
    forgetInstallReturn();
    expect(peekInstallReturn(2_000)).toBeNull();
  });
});
