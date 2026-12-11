import { describe, expect, it } from 'vitest';
import { readNight, readNightWithDiagnostics } from '../src/digest/read-night.js';

describe('night reader', () => {
  it('aggregates the fixture and counts its malformed line', () => {
    const result = readNightWithDiagnostics('runs', '2026-10-28');

    expect(result.rows).toHaveLength(5);
    expect(result.malformedLines).toBe(1);
    expect(result.rows.find((row) => row.job === 'digest/render')).toMatchObject({
      owner: null,
      runs: 1,
      retries: 0,
      lastStatus: 'ok',
      lastError: null,
    });
    expect(result.rows.find((row) => row.job === 'lane/sync')).toMatchObject({
      runs: 8,
      retries: 1,
      lastStatus: 'ok',
      lastError: null,
      firstAt: '2026-10-28T23:00:06+01:00',
      lastAt: '2026-10-29T05:00:04+01:00',
    });
  });

  it('returns rows through the issue #1 readNight contract', () => {
    expect(readNight('runs', '2026-10-28')).toHaveLength(5);
  });
});
