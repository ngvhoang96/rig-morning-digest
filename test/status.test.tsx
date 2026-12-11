import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

const config = { adapter: 'shim', installed: '2026-10-29T14:06:00+01:00', beatEverySeconds: 60 };

describe('status board', () => {
  it('links nights on disk to digests and shows each night’s status counts', async () => {
    const runsDir = mkdtempSync(join(tmpdir(), 'rig-status-'));
    writeFileSync(
      join(runsDir, '2026-10-28.jsonl'),
      [
        { at: '2026-10-28T01:00:00+01:00', job: 'alpha', status: 'ok', owner: null },
        { at: '2026-10-28T02:00:00+01:00', job: 'alpha', status: 'retry', owner: null },
        { at: '2026-10-28T03:00:00+01:00', job: 'alpha', status: 'fail', owner: null },
      ].map((record) => JSON.stringify(record)).join('\n'),
    );
    writeFileSync(
      join(runsDir, '2026-10-27.jsonl'),
      JSON.stringify({ at: '2026-10-27T01:00:00+01:00', job: 'beta', status: 'ok', owner: null }),
    );

    process.env.LANE_MARKER = 'TEST-MARKER';
    try {
      const res = await createApp({ ...config, runsDir }).request('/');
      const html = await res.text();
      expect(res.status).toBe(200);
      expect(html).toContain('TEST-MARKER');
      expect(html).toContain('<a href="/digest/2026-10-28">2026-10-28</a>');
      expect(html).toContain('ok 1 · retry 1 · fail 1');
      expect(html).toContain('<a href="/digest/2026-10-27">2026-10-27</a>');
      expect(html).toContain('ok 1 · retry 0 · fail 0');
    } finally {
      rmSync(runsDir, { recursive: true, force: true });
    }
  });

  it('shows dashes when a discovered night cannot be read', async () => {
    const runsDir = mkdtempSync(join(tmpdir(), 'rig-status-'));
    mkdirSync(join(runsDir, '2026-10-28.jsonl'));

    try {
      const res = await createApp({ ...config, runsDir }).request('/');
      const html = await res.text();
      expect(html).toContain('<a href="/digest/2026-10-28">2026-10-28</a>');
      expect(html).toContain('ok — · retry — · fail —');
    } finally {
      rmSync(runsDir, { recursive: true, force: true });
    }
  });

  it('health answers with the lane id', async () => {
    const runsDir = mkdtempSync(join(tmpdir(), 'rig-status-'));
    try {
      const res = await createApp({ ...config, runsDir }).request('/health');
      expect(await res.json()).toEqual({ ok: true, lane: 'lane-07' });
    } finally {
      rmSync(runsDir, { recursive: true, force: true });
    }
  });
});
