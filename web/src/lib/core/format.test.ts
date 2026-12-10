import { describe, expect, it } from 'vitest';
import { expectedBytes, humanBytes, humanDuration } from './format.js';

describe('humanDuration', () => {
  it('formats as the genspec-tui status line does', () => {
    expect(humanDuration(0)).toBe('0ms');
    expect(humanDuration(947)).toBe('947ms');
    expect(humanDuration(3000)).toBe('3s');
    expect(humanDuration(63000)).toBe('1m 3s');
    expect(humanDuration(120000)).toBe('2m');
  });

  it('rounds in both units', () => {
    expect(humanDuration(946.6)).toBe('947ms');
    expect(humanDuration(3400)).toBe('3s');
    expect(humanDuration(3600)).toBe('4s');
  });

  // The boundary is worth pinning: 999.6 ms must not render as "1000ms".
  it('crosses into seconds without a four-digit millisecond', () => {
    expect(humanDuration(999)).toBe('999ms');
    expect(humanDuration(999.6)).toBe('1s');
    expect(humanDuration(1000)).toBe('1s');
  });

  it('returns a dash for a negative or non-finite input', () => {
    expect(humanDuration(NaN)).toBe('—');
    expect(humanDuration(-1)).toBe('—');
  });
});

describe('humanBytes', () => {
  it('changes the unit as the size grows', () => {
    expect(humanBytes(512)).toBe('512 B');
    expect(humanBytes(2048)).toBe('2 KB');
    expect(humanBytes(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(humanBytes(885 * 1024 * 1024)).toBe('885 MB');
  });

  it('keeps two places in gigabytes and none in large megabytes', () => {
    expect(humanBytes(1024 * 1024 * 1024)).toBe('1.00 GB');
    expect(humanBytes(2.2 * 1024 * 1024 * 1024)).toBe('2.20 GB');
    expect(humanBytes(462 * 1024 * 1024)).toBe('462 MB');
  });

  it('returns a dash for a negative or non-finite input', () => {
    expect(humanBytes(NaN)).toBe('—');
    expect(humanBytes(-1)).toBe('—');
  });
});

describe('expectedBytes', () => {
  const headers = (h: Record<string, string>) => new Headers(h);

  it('trusts a plain length', () => {
    expect(expectedBytes(headers({ 'content-length': '20415084' }))).toBe(20415084);
  });

  // Content-Length counts the compressed bytes; the stream delivers the decoded ones.
  it('ignores the length of a compressed body', () => {
    expect(expectedBytes(headers({ 'content-length': '3600000', 'content-encoding': 'gzip' })))
      .toBeUndefined();
    expect(expectedBytes(headers({ 'content-length': '3600000', 'content-encoding': 'br' })))
      .toBeUndefined();
  });

  it('returns undefined without a usable length', () => {
    expect(expectedBytes(headers({}))).toBeUndefined();
    expect(expectedBytes(headers({ 'content-length': '0' }))).toBeUndefined();
    expect(expectedBytes(headers({ 'content-length': 'lots' }))).toBeUndefined();
  });
});
