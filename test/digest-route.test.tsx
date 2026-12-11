import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

const config = {
  adapter: 'shim',
  installed: '2026-10-29T14:06:00+01:00',
  beatEverySeconds: 60,
};

let runsDir: string;

function createRunsDir() {
  runsDir = mkdtempSync(join(tmpdir(), 'rig-digest-'));
  return runsDir;
}

function appFor(runs: string) {
  return createApp({ ...config, runsDir: runs });
}

afterEach(() => {
  if (runsDir) rmSync(runsDir, { recursive: true, force: true });
});

describe('digest route', () => {
  it('renders sorted rows and marks rows with many retries or a failure', async () => {
    const runs = createRunsDir();
    writeFileSync(
      join(runs, '2026-10-28.jsonl'),
      [
        { at: '2026-10-28T01:00:00+01:00', job: 'zeta', status: 'ok', owner: null },
        { at: '2026-10-28T02:00:00+01:00', job: 'alpha', status: 'retry', owner: 'worker' },
        { at: '2026-10-28T03:00:00+01:00', job: 'alpha', status: 'retry', owner: 'worker' },
        { at: '2026-10-28T04:00:00+01:00', job: 'alpha', status: 'retry', owner: 'worker' },
        { at: '2026-10-28T05:00:00+01:00', job: 'beta', status: 'fail', owner: 'worker' },
        { at: '2026-10-28T06:00:00+01:00', job: 'gamma', status: 'ok', owner: 'worker' },
      ]
        .map((record) => JSON.stringify(record))
        .join('\n'),
    );

    const res = await appFor(runs).request('/digest/2026-10-28');
    const html = await res.text();

    expect(res.status).toBe(200);
    expect(html).toContain('rig · digest · 2026-10-28');
    expect(html.indexOf('<td>alpha</td>')).toBeLessThan(html.indexOf('<td>beta</td>'));
    expect(html.indexOf('<td>beta</td>')).toBeLessThan(html.indexOf('<td>gamma</td>'));
    expect(html.indexOf('<td>gamma</td>')).toBeLessThan(html.indexOf('<td>zeta</td>'));
    expect(html.match(/<tr class="warn">/g)).toHaveLength(2);
  });

  it('returns 404 when the night file is missing', async () => {
    const runs = createRunsDir();
    const res = await appFor(runs).request('/digest/2026-10-29');

    expect(res.status).toBe(404);
  });

  it('renders “nothing ran” for an empty night file', async () => {
    const runs = createRunsDir();
    writeFileSync(join(runs, '2026-10-29.jsonl'), '');

    const res = await appFor(runs).request('/digest/2026-10-29');
    const html = await res.text();

    expect(res.status).toBe(200);
    expect(html).toContain('nothing ran');
  });

  it('returns 404 from the JSON route when the night file is missing', async () => {
    const runs = createRunsDir();
    const res = await appFor(runs).request('/api/digest/2026-10-29');

    expect(res.status).toBe(404);
  });

  it('returns an empty array from the JSON route for an empty night file', async () => {
    const runs = createRunsDir();
    writeFileSync(join(runs, '2026-10-29.jsonl'), '');

    const res = await appFor(runs).request('/api/digest/2026-10-29');

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual([]);
  });

  it('renders valid rows through both routes when a night contains a malformed line', async () => {
    const runs = createRunsDir();
    writeFileSync(
      join(runs, '2026-10-29.jsonl'),
      [
        JSON.stringify({ at: '2026-10-29T01:00:00+01:00', job: 'alpha', status: 'ok', owner: null }),
        '{ malformed json',
      ].join('\n'),
    );
    const app = appFor(runs);
    const [jsonResponse, pageResponse] = await Promise.all([
      app.request('/api/digest/2026-10-29'),
      app.request('/digest/2026-10-29'),
    ]);
    const rows = (await jsonResponse.json()) as { job: string }[];
    const html = await pageResponse.text();

    expect(jsonResponse.status).toBe(200);
    expect(rows.map(({ job }) => job)).toEqual(['alpha']);
    expect(pageResponse.status).toBe(200);
    expect(html).toContain('<td>alpha</td>');
  });

  it('returns JSON rows in the same order as the page', async () => {
    const runs = createRunsDir();
    writeFileSync(
      join(runs, '2026-10-28.jsonl'),
      [
        { at: '2026-10-28T01:00:00+01:00', job: 'zeta', status: 'ok', owner: null },
        { at: '2026-10-28T02:00:00+01:00', job: 'alpha', status: 'ok', owner: 'worker' },
        { at: '2026-10-28T03:00:00+01:00', job: 'beta', status: 'fail', owner: 'worker' },
      ]
        .map((record) => JSON.stringify(record))
        .join('\n'),
    );
    const app = appFor(runs);
    const [jsonResponse, pageResponse] = await Promise.all([
      app.request('/api/digest/2026-10-28'),
      app.request('/digest/2026-10-28'),
    ]);
    const rows = (await jsonResponse.json()) as { job: string }[];
    const html = await pageResponse.text();
    const pageJobs = [...html.matchAll(/<tr(?: class="[^"]*")?><td>(.*?)<\/td>/g)].map(
      ([, job]) => job,
    );

    expect(jsonResponse.status).toBe(200);
    expect(pageResponse.status).toBe(200);
    expect(rows.map(({ job }) => job)).toEqual(pageJobs);
  });
});
