import { describe, expect, it } from 'vitest';
import { formatDate, formatDateTime, pluralize, titleCase } from '../utils/formatters';

describe('formatDate', () => {
  it('formats a plain date and a full timestamp the same way', () => {
    expect(formatDate('2026-12-10')).toBe('Dec 10, 2026');
    expect(formatDate('2026-12-10T08:15:30Z')).toBe('Dec 10, 2026');
    expect(formatDate('2026-12-10T08:15:30.123456Z')).toBe('Dec 10, 2026');
  });

  it('always shows the UTC day, whatever the visitor’s time zone is', () => {
    // 23:30 UTC on the 10th is already the 11th in India, and 18:30 on the 10th in New York; every visitor sees the 10th.
    expect(formatDate('2026-12-10T23:30:00Z')).toBe('Dec 10, 2026');
    expect(formatDate('2026-12-11T00:00:00Z')).toBe('Dec 11, 2026');
    expect(formatDate('2026-12-10T23:30:00-05:00')).toBe('Dec 11, 2026'); // an offset is converted to UTC first
  });

  it('shows nothing for a missing or unusable value instead of "Invalid Date"', () => {
    for (const value of [null, undefined, '', 'not a date', '2026-13-45', '2026-02-31T99:00:00Z']) {
      expect(formatDate(value)).toBe('');
    }
  });
});

describe('formatDateTime', () => {
  it('shows the UTC time on a 24-hour clock and says it is UTC', () => {
    expect(formatDateTime('2026-12-10T08:15:30Z')).toBe('Dec 10, 2026, 08:15 UTC');
    expect(formatDateTime('2026-12-10T00:05:00Z')).toBe('Dec 10, 2026, 00:05 UTC');
    expect(formatDateTime('2026-12-10T23:59:59Z')).toBe('Dec 10, 2026, 23:59 UTC');
  });

  it('treats a plain date as midnight UTC', () => {
    expect(formatDateTime('2026-12-10')).toBe('Dec 10, 2026, 00:00 UTC');
  });

  it('shows nothing for a missing or unusable value', () => {
    for (const value of [null, undefined, '', 'yesterday']) expect(formatDateTime(value)).toBe('');
  });
});

describe('pluralize', () => {
  it('uses the singular only for exactly one', () => {
    expect(pluralize(1, 'component')).toBe('1 component');
    expect(pluralize(0, 'component')).toBe('0 components');
    expect(pluralize(2, 'component')).toBe('2 components');
  });

  it('groups thousands', () => {
    expect(pluralize(1234, 'user')).toBe('1,234 users');
    expect(pluralize(1000000, 'view')).toBe('1,000,000 views');
  });
});

describe('titleCase', () => {
  it('capitalises tags and turns hyphens into spaces', () => {
    expect(titleCase('react')).toBe('React');
    expect(titleCase('css-grid')).toBe('Css Grid');
    expect(titleCase('web-components-api')).toBe('Web Components Api');
  });

  it('leaves text that is already capitalised or not lowercase letters alone', () => {
    expect(titleCase('React')).toBe('React');
    expect(titleCase('3d')).toBe('3d');
    expect(titleCase('')).toBe('');
  });
});
