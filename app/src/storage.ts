import { kvs } from '@forge/kvs';
import type { RevisitStore } from './services/decisions';

/** Revisit item keys Tripwire created, kept in app storage (users can't edit it). */
export const revisitStore: RevisitStore = {
  get: async (pageId) => ((await kvs.get(`revisit:${pageId}`)) as string | undefined) ?? undefined,
  set: async (pageId, key) => kvs.set(`revisit:${pageId}`, key),
};
