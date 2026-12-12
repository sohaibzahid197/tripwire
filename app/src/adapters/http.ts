import type { Route } from '@forge/api';

/** Minimal response shape we rely on (matches Forge's fetch Response). */
export type ResponseLike = {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  text(): Promise<string>;
  headers?: { get(name: string): string | null };
};

export type RequestInit = { method?: string; headers?: Record<string, string>; body?: string };

/** Either api.asApp() or api.asUser(). Injected so adapters can be tested without Forge. */
export type ProductClient = {
  requestJira(route: Route, init?: RequestInit): Promise<ResponseLike>;
  requestConfluence(route: Route, init?: RequestInit): Promise<ResponseLike>;
};

export class AppError extends Error {
  constructor(
    public code: 'not_found' | 'no_access' | 'conflict' | 'rate_limited' | 'bad_request' | 'upstream' | 'validation',
    public userMessage: string,
    public status?: number,
    public retryable = false,
  ) {
    super(`${code}: ${userMessage}`);
  }
}

export const JSON_HEADERS = { Accept: 'application/json', 'Content-Type': 'application/json' };

export type Sleep = (ms: number) => Promise<void>;
const realSleep: Sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Run a request, retrying 429 and 5xx up to `attempts` times with back-off.
 * Honours Retry-After (seconds) when present, capped at 10 s to stay inside Forge time limits.
 */
export async function withRetry(
  call: () => Promise<ResponseLike>,
  { attempts = 3, sleep = realSleep, write = false }: { attempts?: number; sleep?: Sleep; write?: boolean } = {},
): Promise<ResponseLike> {
  let res = await call();
  // A write that got a 5xx may already have happened: only retry it on 429 (not done).
  const retryable = (s: number) => s === 429 || (!write && s >= 500);
  for (let i = 1; i < attempts && retryable(res.status); i++) {
    const header = Number(res.headers?.get('Retry-After'));
    const wait = Number.isFinite(header) && header > 0 ? Math.min(header * 1000, 10_000) : 500 * 2 ** (i - 1);
    await sleep(wait);
    res = await call();
  }
  return res;
}

/** Map a non-OK response to an AppError with a message safe to show users. */
export async function toAppError(res: ResponseLike, what: string): Promise<AppError> {
  if (res.status === 404) return new AppError('not_found', `${what} was not found`, 404);
  if (res.status === 401 || res.status === 403) return new AppError('no_access', `No access to ${what}`, res.status);
  if (res.status === 409) return new AppError('conflict', `${what} was changed by someone else`, 409, true);
  if (res.status === 429) return new AppError('rate_limited', 'Atlassian is busy; try again in a moment', 429, true);
  if (res.status === 400) {
    let detail = '';
    try {
      const body = (await res.json()) as { errorMessages?: string[]; message?: string };
      detail = body.errorMessages?.join('; ') || body.message || '';
    } catch {
      /* ignore */
    }
    return new AppError('bad_request', detail ? `${what}: ${detail}`.slice(0, 300) : `${what} was rejected`, 400);
  }
  return new AppError('upstream', `Couldn't reach Atlassian for ${what}`, res.status, true);
}
