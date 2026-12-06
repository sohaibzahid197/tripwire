import { invoke } from '@forge/bridge';

export type Result<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

/** Call a resolver and unwrap the typed result. Throws an Error with a user-safe message. */
export async function call<T>(name: string, payload?: Record<string, unknown>): Promise<T> {
  let r: Result<T>;
  try {
    r = (await invoke(name, payload)) as Result<T>;
  } catch {
    throw new Error("Couldn't reach Tripwire. Check your connection and try again.");
  }
  if (!r || typeof r !== 'object' || !('ok' in r)) throw new Error('Unexpected response from Tripwire.');
  if (!r.ok) throw new Error(r.error.message);
  return r.data;
}
