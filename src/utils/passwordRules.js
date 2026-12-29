/**
 * The password rules the server enforces that can be checked in the browser, so people see what is missing while
 * they type. The server repeats every check (and also rejects very common passwords): this is guidance, not security.
 */
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX_BYTES = 72;

const bytes = (text) => new TextEncoder().encode(text).length;

/** @returns {{ id: string, label: string, ok: boolean }[]} */
export function passwordChecks(password, { username = '', email = '' } = {}) {
  const value = String(password ?? '');
  const lower = value.toLowerCase();
  const name = String(username).trim().toLowerCase();
  const emailName = String(email).trim().toLowerCase().split('@')[0] ?? '';
  const checks = [
    { id: 'length', label: `At least ${PASSWORD_MIN} characters`, ok: value.length >= PASSWORD_MIN },
    { id: 'letter', label: 'At least one letter', ok: /\p{L}/u.test(value) },
    { id: 'digit', label: 'At least one digit', ok: /\d/.test(value) },
    { id: 'varied', label: 'Not just a few repeated characters', ok: new Set(value).size >= 4 },
    { id: 'size', label: `At most ${PASSWORD_MAX_BYTES} bytes`, ok: bytes(value) <= PASSWORD_MAX_BYTES },
  ];
  if (name.length >= 4) checks.push({ id: 'username', label: 'Does not contain your username', ok: !lower.includes(name) });
  if (emailName.length >= 4) checks.push({ id: 'email', label: 'Does not contain the first part of your email', ok: !lower.includes(emailName) });
  return checks;
}

export const isPasswordAcceptable = (password, who) => passwordChecks(password, who).every((check) => check.ok);
