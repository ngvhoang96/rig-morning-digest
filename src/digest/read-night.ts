import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DigestRow } from './types.js';

type RunRecord = {
  at: string;
  job: string;
  status: DigestRow['lastStatus'];
  owner: string | null;
  error: string | null;
};

export type NightReadResult = {
  rows: DigestRow[];
  malformedLines: number;
  statusCounts: Record<DigestRow['lastStatus'], number>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseRunRecord(line: string): RunRecord | null {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return null;
  }

  if (!isRecord(value)) return null;

  const { at, job, status, owner } = value;
  const error = value.error;
  if (
    typeof at !== 'string' ||
    typeof job !== 'string' ||
    (status !== 'ok' && status !== 'retry' && status !== 'fail') ||
    (typeof owner !== 'string' && owner !== null) ||
    (error !== undefined && typeof error !== 'string')
  ) {
    return null;
  }

  return { at, job, status, owner, error: error ?? null };
}

export function readNightWithDiagnostics(runsDir: string, night: string): NightReadResult {
  const contents = readFileSync(join(runsDir, `${night}.jsonl`), 'utf8');
  const rowsByJob = new Map<string, DigestRow>();
  let malformedLines = 0;
  const statusCounts: NightReadResult['statusCounts'] = { ok: 0, retry: 0, fail: 0 };

  const lines = contents.split(/\r?\n/);
  if (lines.at(-1) === '') lines.pop();

  for (const line of lines) {
    if (line.trim() === '') {
      malformedLines += 1;
      continue;
    }

    const run = parseRunRecord(line);
    if (!run) {
      malformedLines += 1;
      continue;
    }

    statusCounts[run.status] += 1;
    const row = rowsByJob.get(run.job);
    if (row) {
      row.runs += 1;
      if (run.status === 'retry') row.retries += 1;
      row.owner = run.owner;
      row.lastStatus = run.status;
      row.lastError = run.error;
      row.lastAt = run.at;
    } else {
      rowsByJob.set(run.job, {
        job: run.job,
        owner: run.owner,
        runs: 1,
        retries: run.status === 'retry' ? 1 : 0,
        lastStatus: run.status,
        lastError: run.error,
        firstAt: run.at,
        lastAt: run.at,
      });
    }
  }

  return { rows: [...rowsByJob.values()], malformedLines, statusCounts };
}

export function readNight(runsDir: string, night: string): DigestRow[] {
  return readNightWithDiagnostics(runsDir, night).rows;
}
