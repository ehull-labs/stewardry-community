// @ts-nocheck
import { isCompactShellViewport } from '../useMediaQuery';

describe('isCompactShellViewport', () => {
  it('keeps the compact shell when the visual viewport is phone-sized', () => {
    expect(isCompactShellViewport(false, 390, 1440)).toBe(true);
    expect(isCompactShellViewport(false, 1023, 1440)).toBe(true);
  });

  it('uses a matching media query even if visualViewport has not settled', () => {
    expect(isCompactShellViewport(true, 1100, 1440)).toBe(true);
  });

  it('keeps the compact shell on a handheld when Safari temporarily reports desktop layout dimensions', () => {
    expect(isCompactShellViewport(false, 1024, 390)).toBe(true);
    expect(isCompactShellViewport(false, null, 390)).toBe(true);
  });

  it('keeps the desktop shell only when every available signal is desktop-sized', () => {
    expect(isCompactShellViewport(false, 1024, 1440)).toBe(false);
    expect(isCompactShellViewport(false, null, null)).toBe(false);
  });
});
