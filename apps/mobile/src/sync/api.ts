// HTTP client for sync-push and sync-pull (03_API_DESIGN.md section 4).
import { fetchWithin, SYNC_MS } from '@/lib/limits';

export interface PushChange {
  table: string;
  op: 'upsert' | 'delete';
  base_seq: number;
  /** The fields changed here, as they were before; null: take the whole row */
  base?: Record<string, unknown> | null;
  row: Record<string, unknown> & { id: string };
}

export interface PushResult {
  applied: {
    table: string;
    id: string;
    server_seq: number;
    /** With `base`: the row as it is now, with other people's changes */
    server_row?: Record<string, unknown>;
    /** Fields where someone else's later edit was kept */
    lost?: string[];
  }[];
  conflicts: {
    table: string;
    id: string;
    resolution: 'server_won';
    server_row: Record<string, unknown>;
  }[];
  rejected: {
    table: string;
    id: string;
    code: string;
    message?: string;
    details?: Record<string, unknown>;
    /** With `must_be_sealed`, when the server has the row: its copy, to merge into */
    server_row?: Record<string, unknown>;
  }[];
}

export interface PullResult {
  rows: Record<string, Record<string, unknown>[]>;
  next_since: number;
  has_more: boolean;
  removed_vaults: string[];
  /** Moved to a vault this user isn't in: drop the phone's copy */
  removed_rows?: { table: string; id: string }[];
  joined_vaults: string[];
  server_time: string;
}

export interface SyncApi {
  push(body: {
    device_id: string;
    schema_version: number;
    changes: PushChange[];
  }): Promise<PushResult>;
  pull(query: {
    since: number;
    limit: number;
    vault_id?: string;
    schema_version: number;
  }): Promise<PullResult>;
}

export class SyncHttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'SyncHttpError';
  }

  /** 426: this app is too old to sync; ask the user to update */
  get upgradeRequired(): boolean {
    return this.status === 426;
  }
}

export function createHttpSyncApi(options: {
  /** `https://<project>.supabase.co/functions/v1` */
  functionsUrl: string;
  /** The project's public (anon or publishable) key */
  apiKey: string;
  getAccessToken: () => Promise<string | null>;
  appVersion: string;
  language: () => 'en' | 'hi';
  fetchImpl?: typeof fetch;
}): SyncApi {
  const doFetch = options.fetchImpl ?? fetchWithin(SYNC_MS);

  async function call<T>(path: string, init: RequestInit): Promise<T> {
    const token = await options.getAccessToken();
    if (!token) throw new SyncHttpError(401, 'unauthenticated', 'Not signed in');
    const res = await doFetch(`${options.functionsUrl}/${path}`, {
      ...init,
      headers: {
        apikey: options.apiKey,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'X-App-Version': options.appVersion,
        'Accept-Language': options.language(),
      },
    });
    const body = (await res.json().catch(() => null)) as {
      error?: { code: string; message: string };
    } | null;
    if (!res.ok) {
      throw new SyncHttpError(
        res.status,
        body?.error?.code ?? 'internal',
        body?.error?.message ?? res.statusText,
      );
    }
    return body as T;
  }

  return {
    push: (body) => call<PushResult>('sync-push', { method: 'POST', body: JSON.stringify(body) }),
    pull: ({ since, limit, vault_id, schema_version }) => {
      const q = new URLSearchParams({
        since: String(since),
        limit: String(limit),
        schema_version: String(schema_version),
      });
      if (vault_id) q.set('vault_id', vault_id);
      return call<PullResult>(`sync-pull?${q}`, { method: 'GET' });
    },
  };
}
