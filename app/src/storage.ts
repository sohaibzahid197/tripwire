import { kvs } from '@forge/kvs';
import type { RevisitStore, TargetStore } from './services/decisions';

/** Revisit item keys Tripwire created, kept in app storage (users can't edit it). */
export const revisitStore: RevisitStore = {
  get: async (pageId) => ((await kvs.get(`revisit:${pageId}`)) as string | undefined) ?? undefined,
  set: async (pageId, key) => kvs.set(`revisit:${pageId}`, key),
};

/** Data targets each decision may read, written only when someone adds an assumption in Tripwire. */
export const targetStore: TargetStore = {
  get: async (pageId) => ((await kvs.get(`targets:${pageId}`)) as string[] | undefined) ?? undefined,
  set: async (pageId, targets) => kvs.set(`targets:${pageId}`, targets),
};
