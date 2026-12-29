import { describe, expect, it } from 'vitest';
import {
  RESERVED_USERNAMES, emailProblem, fullNameProblem, safeHttpsUrl, usernameProblem, validateNewPassword, validateProfile,
  validateRegistration, webAddressProblem,
} from '../utils/accountValidation';
import { PASSWORD_MAX_BYTES, isPasswordAcceptable, passwordChecks } from '../utils/passwordRules';

const good = { fullName: 'Ada Lovelace', username: 'ada_l', email: 'ada@example.test', password: 'Engine-1842-x', confirmPassword: 'Engine-1842-x', acceptTerms: true };

describe('passwordRules', () => {
  const failing = (password, who) => passwordChecks(password, who).filter((check) => !check.ok).map((check) => check.id);

  it('accepts a long enough password with a letter, a digit and some variety', () => {
    expect(isPasswordAcceptable('Engine-1842-x')).toBe(true);
    expect(failing('Engine-1842-x')).toEqual([]);
  });

  it('lists what is missing', () => {
    expect(failing('short1')).toEqual(['length']);
    expect(failing('allletterspassword')).toEqual(['digit']);
    expect(failing('1234567890123')).toEqual(['letter']);
    expect(failing('aaaaaaaaaa1')).toEqual(['varied']);
    expect(failing('a'.repeat(30) + '1' + 'é'.repeat(20) + 'bcd')).toContain('size');
  });

  it('measures the limit in bytes, as the server does (bcrypt reads 72 bytes)', () => {
    const emoji = '😀'.repeat(18); // 72 bytes
    expect(failing(`${emoji}a1bc`)).toContain('size');
    expect(PASSWORD_MAX_BYTES).toBe(72);
    expect(failing('é'.repeat(5) + 'a1bcdefg')).not.toContain('size');
  });

  it('rejects a password containing the username or the first part of the email, when those are long enough to matter', () => {
    expect(failing('my-ada_l-secret1', { username: 'ada_l' })).toEqual(['username']);
    expect(failing('lovelace-pass-1', { email: 'lovelace@example.test' })).toEqual(['email']);
    expect(failing('ada-is-here-1', { username: 'ada' })).toEqual([]); // shorter than 4 characters: ignored
  });
});

describe('field rules', () => {
  it('validates names', () => {
    expect(fullNameProblem('Ada Lovelace')).toBe('');
    expect(fullNameProblem('  Ada   Lovelace ')).toBe('');
    expect(fullNameProblem('')).toMatch(/enter your full name/i);
    expect(fullNameProblem('A')).toMatch(/2 to 80/);
    expect(fullNameProblem('x'.repeat(81))).toMatch(/2 to 80/);
    expect(fullNameProblem('12345')).toMatch(/at least one letter/i);
    expect(fullNameProblem('Ada\u0007Lovelace')).toMatch(/not allowed/i);
    expect(fullNameProblem('李小龍')).toBe('');
  });

  it('validates usernames and reserves the ones that look official', () => {
    expect(usernameProblem('ada_l')).toBe('');
    expect(usernameProblem(' ADA ')).toBe('');
    expect(usernameProblem('')).toMatch(/choose a username/i);
    expect(usernameProblem('ab')).toMatch(/3 to 30/);
    expect(usernameProblem('-ada')).toMatch(/3 to 30/);
    expect(usernameProblem('ada lovelace')).toMatch(/3 to 30/);
    expect(usernameProblem('x'.repeat(31))).toMatch(/3 to 30/);
    for (const name of ['admin', 'ROOT', 'Moderator', 'devlayers']) expect(usernameProblem(name)).toMatch(/reserved/i);
    expect(RESERVED_USERNAMES.has('admin')).toBe(true);
    // Every reserved name is refused: long ones as "reserved", "me" already fails the 3-character minimum.
    for (const name of RESERVED_USERNAMES) expect(usernameProblem(name), name).not.toBe('');
    expect(usernameProblem('me')).toMatch(/3 to 30/);
  });

  it('validates email addresses', () => {
    for (const ok of ['ada@example.test', ' Ada.L+tag@Sub.Example.org ', "o'neil@example.test"]) expect(emailProblem(ok)).toBe('');
    for (const bad of ['', 'ada', 'ada@', '@example.test', 'ada@example', 'ada@-.test', 'ada..l@example.test', '.ada@example.test', 'ada.@example.test', `${'a'.repeat(250)}@example.test`, 'ada l@example.test']) {
      expect(emailProblem(bad), bad).not.toBe('');
    }
  });

  it('validates web addresses: https only, public host, optional domain', () => {
    expect(webAddressProblem('')).toBe('');
    expect(webAddressProblem('https://example.com/me')).toBe('');
    expect(webAddressProblem('http://example.com')).toMatch(/https/);
    expect(webAddressProblem('javascript:alert(1)')).toMatch(/https/);
    expect(webAddressProblem('example.com')).toMatch(/full address/i);
    expect(webAddressProblem('https://user:pw@example.com')).toMatch(/username or password/i);
    expect(webAddressProblem('https://localhost/x')).toMatch(/public host/i);
    expect(webAddressProblem('https://127.0.0.1/x')).toMatch(/public host/i);
    expect(webAddressProblem('https://[::1]/x')).toMatch(/public host/i);
    expect(webAddressProblem('https://exa mple.com')).toMatch(/spaces/i);
    expect(webAddressProblem(`https://example.com/${'a'.repeat(300)}`)).toMatch(/at most/i);
    expect(webAddressProblem('https://github.com/ada', { domains: ['github.com'] })).toBe('');
    expect(webAddressProblem('https://gist.github.com/ada', { domains: ['github.com'] })).toBe('');
    expect(webAddressProblem('https://notgithub.com/ada', { domains: ['github.com'] })).toMatch(/github\.com address/);
  });

  it('safeHttpsUrl returns a normalized https URL or null', () => {
    expect(safeHttpsUrl('https://example.com/a b')).toBe('https://example.com/a%20b');
    expect(safeHttpsUrl('http://example.com')).toBeNull();
    expect(safeHttpsUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpsUrl('https://u:p@example.com')).toBeNull();
    expect(safeHttpsUrl(undefined)).toBeNull();
    expect(safeHttpsUrl('nonsense')).toBeNull();
  });
});

describe('forms', () => {
  it('accepts a complete registration', () => {
    expect(validateRegistration(good)).toEqual({ errors: {}, valid: true });
  });

  it('reports every problem at once', () => {
    const { errors, valid } = validateRegistration({ fullName: '', username: 'x', email: 'nope', password: 'short', confirmPassword: '', acceptTerms: false });
    expect(valid).toBe(false);
    expect(Object.keys(errors).sort()).toEqual(['acceptTerms', 'confirmPassword', 'email', 'fullName', 'password', 'username']);
  });

  it('checks the confirmation and the use of the username inside the password', () => {
    expect(validateRegistration({ ...good, confirmPassword: 'Different-1234' }).errors.confirmPassword).toMatch(/do not match/i);
    expect(validateRegistration({ ...good, password: 'xx-ada_l-xx-1', confirmPassword: 'xx-ada_l-xx-1' }).errors.password).toBeTruthy();
  });

  it('validates new passwords for reset and change', () => {
    expect(validateNewPassword({ password: 'Engine-1842-x', confirmPassword: 'Engine-1842-x' }, {}).valid).toBe(true);
    expect(validateNewPassword({ password: 'weak', confirmPassword: '' }, {}).errors).toMatchObject({ password: expect.any(String), confirmPassword: expect.stringMatching(/repeat/i) });
    expect(validateNewPassword({ password: 'Engine-1842-x', confirmPassword: 'Engine-1842-y' }, {}).errors.confirmPassword).toMatch(/do not match/i);
  });

  it('validates the profile form', () => {
    const ok = { fullName: 'Ada L', bio: 'Hi', avatarUrl: '', websiteUrl: 'https://ada.example', githubUrl: 'https://github.com/ada', linkedinUrl: 'https://www.linkedin.com/in/ada' };
    expect(validateProfile(ok).valid).toBe(true);
    const bad = validateProfile({ ...ok, fullName: '', bio: 'x'.repeat(501), avatarUrl: 'ftp://x', websiteUrl: 'http://x.test', githubUrl: 'https://example.com/ada', linkedinUrl: 'https://example.com/ada' });
    expect(Object.keys(bad.errors).sort()).toEqual(['avatarUrl', 'bio', 'fullName', 'githubUrl', 'linkedinUrl', 'websiteUrl']);
  });
});
