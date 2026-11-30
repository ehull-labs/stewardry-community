// @ts-nocheck
import { isInviteAcceptPath } from '../inviteReturn';

describe('the invite page sign-in returns to', () => {
  it('recognises an invite page', () => {
    expect(isInviteAcceptPath('/auth/invite/abc123/accept')).toBe(true);
  });

  it.each([
    [null],
    [''],
    ['/'],
    ['/auth/login'],
    ['https://example.com/auth/invite/abc/accept'],
    ['//example.com/auth/invite/abc/accept'],
    ['/auth/invite/abc/accept/../../../settings'],
    ['/auth/invite/abc/accept?next=/elsewhere'],
  ])('refuses %s', (path) => {
    expect(isInviteAcceptPath(path)).toBe(false);
  });
});
