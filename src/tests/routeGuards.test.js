import { describe, expect, it } from 'vitest';
import { ROLES, accountLinks, canModerate, decideAccess, hasRole, isAdmin, safeInternalPath } from '../utils/routeGuards';

const as = (role) => ({ id: 1, role });

describe('role helpers', () => {
  it('knows who may moderate and who is an administrator', () => {
    expect(canModerate(as('USER'))).toBe(false);
    expect(canModerate(as('MODERATOR'))).toBe(true);
    expect(canModerate(as('ADMIN'))).toBe(true);
    expect(isAdmin(as('MODERATOR'))).toBe(false);
    expect(isAdmin(as('ADMIN'))).toBe(true);
    expect(hasRole(null, 'USER')).toBe(false);
    expect(hasRole(undefined, 'USER')).toBe(false);
    expect(hasRole(as('USER'), 'USER', 'ADMIN')).toBe(true);
    expect(Object.isFrozen(ROLES)).toBe(true);
  });
});

describe('decideAccess', () => {
  it('waits while the first sign-in check runs, so a reload never bounces a signed-in person to the login page', () => {
    expect(decideAccess({ status: 'unknown', user: null })).toBe('loading');
  });
  it('sends anonymous visitors to log in', () => {
    expect(decideAccess({ status: 'anonymous', user: null })).toBe('login');
    expect(decideAccess({ status: 'anonymous', user: null }, ['ADMIN'])).toBe('login');
  });
  it('allows any account when no role is required', () => {
    expect(decideAccess({ status: 'authenticated', user: as('USER') })).toBe('allowed');
    expect(decideAccess({ status: 'authenticated', user: as('USER') }, [])).toBe('allowed');
  });
  it('forbids an account whose role is not listed and allows one whose role is', () => {
    expect(decideAccess({ status: 'authenticated', user: as('USER') }, ['MODERATOR', 'ADMIN'])).toBe('forbidden');
    expect(decideAccess({ status: 'authenticated', user: as('MODERATOR') }, ['ADMIN'])).toBe('forbidden');
    expect(decideAccess({ status: 'authenticated', user: as('MODERATOR') }, ['MODERATOR', 'ADMIN'])).toBe('allowed');
    expect(decideAccess({ status: 'authenticated', user: as('ADMIN') }, ['ADMIN'])).toBe('allowed');
  });
});

describe('safeInternalPath', () => {
  it('accepts same-site paths and router locations', () => {
    expect(safeInternalPath('/contribute')).toBe('/contribute');
    expect(safeInternalPath('/dashboard/submissions?status=PENDING#top')).toBe('/dashboard/submissions?status=PENDING#top');
    expect(safeInternalPath({ pathname: '/moderation', search: '?status=PENDING', hash: '' })).toBe('/moderation?status=PENDING');
  });

  it.each([
    'https://evil.example/phish',
    '//evil.example',
    '/\\evil.example',
    'javascript:alert(1)',
    'dashboard',
    '/a\\b',
    '/a\u0000b',
    '/a\nb',
    '',
    undefined,
    null,
    42,
    {},
  ])('falls back for %j', (target) => {
    expect(safeInternalPath(target)).toBe('/dashboard');
    expect(safeInternalPath(target, '/')).toBe('/');
  });

  it('never returns to a sign-in page (that would loop)', () => {
    for (const page of ['/login', '/register', '/forgot-password', '/reset-password?token=x', '/verify-email']) {
      expect(safeInternalPath(page)).toBe('/dashboard');
    }
  });
});

describe('accountLinks', () => {
  it('shows only what the role may use', () => {
    expect(accountLinks(null)).toEqual([]);
    expect(accountLinks(as('USER')).map((link) => link.label)).toEqual(['Dashboard']);
    expect(accountLinks(as('MODERATOR')).map((link) => link.label)).toEqual(['Dashboard', 'Moderation']);
    expect(accountLinks(as('ADMIN')).map((link) => link.label)).toEqual(['Dashboard', 'Moderation', 'Administration']);
  });
});
